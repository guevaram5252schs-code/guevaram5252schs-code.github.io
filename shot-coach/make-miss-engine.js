// make-miss-engine.js — 100% on-device, live-frame-only Automatic Make/Miss & Shot-Arc engine.
// Pure ES module, zero dependencies, identical in Node and browser.
// Frames are processed in memory and never stored, recorded, or uploaded.
// Coordinates: ROI pixel space, y grows DOWNWARD (so vy > 0 means falling).

export const ENGINE_VERSION = "2026-12-27-makemiss-1";

export const DEFAULTS = Object.freeze({
  roiWidth: 240,
  roiHeight: 180,
  rimRect: { x: 150, y: 64, width: 36, height: 6 },
  diffThresh: 26,          // per-pixel mean |dR|+|dG|+|dB| / 3 to count as changed
  shakeFrac: 0.30,         // > 30% of ROI changed => camera shake, frame ignored
  shakeCooldownMs: 120,
  bgLearn: 0.04,           // background adaptation rate (non-foreground pixels)
  bgLearnFast: 0.5,
  orangeMinScore: 0.35,
  minBallRadiusRatio: 0.20, // × rimWidth
  maxBallRadiusRatio: 0.42, // × rimWidth
  minAspect: 0.55,
  maxAspect: 1.7,
  minFill: 0.42,
  maxFill: 1.0,
  gateBase: 10,
  maxCoastFrames: 4,
  flightSpeed: 45,         // px/s
  launchSpeed: 70,         // px/s upward to start a flight from IDLE
  rimTolRatio: 0.12,       // × rimWidth horizontal tolerance at rim plane
  approachAboveRatio: 0.45,// × rimWidth: must be seen this far above rim plane
  cooldownMs: 1200,
  interactionTimeoutMs: 1100,
  flightTimeoutMs: 2600,
  lostEndMs: 260,
  highConf: 0.7,
  mediumConf: 0.4,
});

export function deriveZones(rimRect, roiW = 240, roiH = 180) {
  const r = { ...rimRect };
  const rimPlaneY = r.y + r.height / 2;
  const rimLeft = r.x, rimRight = r.x + r.width;
  return {
    rimRect: r,
    rimPlaneY,
    rimLeft,
    rimRight,
    rimCx: (rimLeft + rimRight) / 2,
    aboveRimZone: { x: rimLeft - r.width * 0.6, y: 0, width: r.width * 2.2, height: rimPlaneY },
    netZone: { x: rimLeft + r.width * 0.08, y: rimPlaneY + r.height * 0.5, width: r.width * 0.84, height: Math.min(r.width * 0.95, roiH - rimPlaneY) },
    backboardZone: { x: rimRight - r.width * 0.05, y: Math.max(0, r.y - r.width * 1.35), width: Math.min(r.width * 0.45, roiW - rimRight + r.width * 0.05), height: r.width * 1.35 },
    rimVicinity: { x: rimLeft - r.width * 0.5, y: rimPlaneY - r.width * 0.9, width: r.width * 2.0, height: r.width * 1.6 },
  };
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class MakeMissEngine {
  constructor(opts = {}) {
    this.cfg = { ...DEFAULTS, ...opts };
    if (opts.rimRect) this.cfg.rimRect = { ...opts.rimRect };
    this.reset(true);
  }

  reset(full = true) {
    this.W = 0; this.H = 0;
    this.zones = deriveZones(this.cfg.rimRect, this.cfg.roiWidth, this.cfg.roiHeight);
    if (full) { this.bg = null; this.prev = null; }
    this.lum = null;
    this.mask = null;
    this.labels = null;
    this.track = null;
    this.state = "IDLE";
    this.flight = null;
    this.cooldownUntil = -Infinity;
    this.shakeUntil = -Infinity;
    this.lastT = null;
    this.events = [];
    this.frameCount = 0;
    this.shakeFrames = 0;
  }

  setRimRect(rimRect) {
    this.cfg.rimRect = { ...rimRect };
    this.zones = deriveZones(this.cfg.rimRect, this.W || this.cfg.roiWidth, this.H || this.cfg.roiHeight);
  }

  getZones() { return this.zones; }

  // ---------------------------------------------------------------- main entry
  processFrame(rgba, width, height, timestampMs, opts = {}) {
    const t0 = (typeof performance !== "undefined" ? performance.now() : Date.now());
    const cfg = this.cfg;
    if (opts.rimRect && (opts.rimRect.x !== cfg.rimRect.x || opts.rimRect.y !== cfg.rimRect.y || opts.rimRect.width !== cfg.rimRect.width)) this.setRimRect(opts.rimRect);
    const n = width * height;
    if (this.W !== width || this.H !== height || !this.lum) {
      this.W = width; this.H = height;
      this.zones = deriveZones(cfg.rimRect, width, height);
      this.lum = new Float32Array(n * 3);
      this.bg = new Float32Array(n * 3);
      this.prev = new Float32Array(n * 3);
      this.mask = new Uint8Array(n);
      this.labels = new Int32Array(n);
      this.stack = new Int32Array(n);
      this.hasPrev = false;
    }
    const lum = this.lum;
    for (let i = 0, j = 0; i < n; i++, j += 4) {
      lum[i * 3] = rgba[j]; lum[i * 3 + 1] = rgba[j + 1]; lum[i * 3 + 2] = rgba[j + 2];
    }
    this.frameCount++;
    const t = timestampMs;
    const dt = this.lastT == null ? 1 / 30 : clamp((t - this.lastT) / 1000, 1 / 240, 0.2);
    this.lastT = t;

    const out = { t, state: this.state, event: null, result: null, shake: false, ball: null, blobs: 0, mode: null, entryAngleDeg: null, confidence: 0, zones: this.zones };

    if (!this.hasPrev) {
      this.bg.set(lum); this.prev.set(lum); this.hasPrev = true;
      out.ms = this._elapsed(t0);
      return out;
    }

    // ---- global camera-shake guard (vs previous frame)
    let changed = 0;
    const prev = this.prev, thr = cfg.diffThresh;
    for (let i = 0; i < n; i++) {
      const k = i * 3;
      const d = (Math.abs(lum[k] - prev[k]) + Math.abs(lum[k + 1] - prev[k + 1]) + Math.abs(lum[k + 2] - prev[k + 2])) / 3;
      if (d > thr) changed++;
    }
    const frac = changed / n;
    out.changedFrac = frac;
    if (frac > cfg.shakeFrac) {
      this.shakeFrames++;
      this.shakeUntil = t + cfg.shakeCooldownMs;
      out.shake = true;
      // accept new view as background; keep flight state but mark instability
      this.bg.set(lum); this.prev.set(lum);
      if (this.flight) { this.flight.shaken = true; this.flight.shakeT = t; }
      if (this.track) this.track.shaken = true;
      out.state = this.state;
      out.ms = this._elapsed(t0);
      return out;
    }
    this.prev.set(lum);
    const inShakeSettle = t < this.shakeUntil;

    // ---- foreground mask vs background model
    const bg = this.bg, mask = this.mask;
    const fgThr = thr * 0.85;
    for (let i = 0; i < n; i++) {
      const k = i * 3;
      const d = (Math.abs(lum[k] - bg[k]) + Math.abs(lum[k + 1] - bg[k + 1]) + Math.abs(lum[k + 2] - bg[k + 2])) / 3;
      mask[i] = d > fgThr ? 1 : 0;
    }

    const blobs = inShakeSettle ? [] : this._findBlobs(lum, mask, width, height);
    out.blobs = blobs.length;

    // adapt background (skip foreground pixels so a slow/resting ball is not absorbed quickly)
    const learn = cfg.bgLearn;
    for (let i = 0; i < n; i++) {
      const k = i * 3;
      if (mask[i] && !inShakeSettle) { bg[k] += (lum[k] - bg[k]) * 0.004; bg[k + 1] += (lum[k + 1] - bg[k + 1]) * 0.004; bg[k + 2] += (lum[k + 2] - bg[k + 2]) * 0.004; continue; }
      bg[k] += (lum[k] - bg[k]) * learn; bg[k + 1] += (lum[k + 1] - bg[k + 1]) * learn; bg[k + 2] += (lum[k + 2] - bg[k + 2]) * learn;
    }

    // ---- pick ball candidate
    const cand = this._selectCandidate(blobs, dt);
    const det = this._updateTrack(cand, t, dt);
    if (this.track && this.track.hits > 0) {
      out.ball = { x: this.track.x, y: this.track.y, vx: this.track.vx, vy: this.track.vy, r: this.track.r, coast: this.track.coast, orange: this.track.orange };
      out.mode = this.track.orange ? "color" : "motion";
    }

    // ---- state machine
    const ev = this._step(t, dt, det, inShakeSettle);
    if (ev) {
      out.event = ev.event; out.result = ev.result; out.confidence = ev.confidence; out.entryAngleDeg = ev.entryAngleDeg;
      out.reason = ev.reason;
      this.events.push(ev);
    }
    out.state = this.state;
    out.ms = this._elapsed(t0);
    return out;
  }

  _elapsed(t0) { return (typeof performance !== "undefined" ? performance.now() : Date.now()) - t0; }

  // ---------------------------------------------------------------- blobs
  _findBlobs(lum, mask, W, H) {
    const labels = this.labels, stack = this.stack;
    labels.fill(0);
    const blobs = [];
    let lab = 0;
    for (let s = 0; s < W * H; s++) {
      if (!mask[s] || labels[s]) continue;
      lab++;
      let sp = 0; stack[sp++] = s; labels[s] = lab;
      let area = 0, sx = 0, sy = 0, minX = W, maxX = 0, minY = H, maxY = 0;
      let sr = 0, sg = 0, sb = 0;
      while (sp > 0) {
        const p = stack[--sp];
        const x = p % W, y = (p - x) / W;
        area++; sx += x; sy += y;
        if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
        const k = p * 3; sr += lum[k]; sg += lum[k + 1]; sb += lum[k + 2];
        // 8-connected
        for (let dy = -1; dy <= 1; dy++) {
          const yy = y + dy; if (yy < 0 || yy >= H) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx; if (xx < 0 || xx >= W || (dx === 0 && dy === 0)) continue;
            const q = yy * W + xx;
            if (mask[q] && !labels[q]) { labels[q] = lab; stack[sp++] = q; }
          }
        }
      }
      if (area < 6) continue;
      const bw = maxX - minX + 1, bh = maxY - minY + 1;
      blobs.push({ area, cx: sx / area, cy: sy / area, minX, maxX, minY, maxY, bw, bh, r: sr / area, g: sg / area, b: sb / area });
    }
    return blobs;
  }

  _orangeScore(b) {
    // basketball orange: R dominant, G mid, B low. Works for shaded/dim orange too.
    const { r, g, b: bl } = b;
    const mx = Math.max(r, g, bl), mn = Math.min(r, g, bl);
    if (mx < 35) return 0;
    const sat = (mx - mn) / mx;
    if (r < g || g < bl * 0.9) return 0;
    const hueOk = r > 1.15 * bl && g > 0.35 * r && g < 0.92 * r;
    return hueOk ? sat : 0;
  }

  _selectCandidate(blobs, dt) {
    const cfg = this.cfg, z = this.zones;
    const rimW = z.rimRect.width;
    const rMin = cfg.minBallRadiusRatio * rimW, rMax = cfg.maxBallRadiusRatio * rimW;
    const cands = [];
    for (const b of blobs) {
      const rad = Math.sqrt(b.area / Math.PI);
      const radBox = (b.bw + b.bh) / 4;
      const aspect = b.bh / b.bw;
      const fill = b.area / (b.bw * b.bh);
      b.rad = rad; b.aspect = aspect; b.fill = fill;
      b.orangeScore = this._orangeScore(b);
      b.orange = b.orangeScore >= cfg.orangeMinScore;
      // size / shape gate: rejects tall bystanders and tiny noise
      const sizeOk = rad >= rMin * 0.6 && rad <= rMax * 1.35 && radBox <= rMax * 1.5;
      const shapeOk = aspect >= cfg.minAspect && aspect <= cfg.maxAspect && fill >= cfg.minFill && fill <= cfg.maxFill;
      b.ballLike = sizeOk && shapeOk;
      if (b.ballLike) cands.push(b);
    }
    if (!cands.length) return null;
    const tr = this.track;
    if (tr && tr.alive) {
      const px = tr.x + tr.vx * dt, py = tr.y + tr.vy * dt + 0.5 * (tr.g || 0) * dt * dt;
      const gate = cfg.gateBase + Math.hypot(tr.vx, tr.vy) * dt * 0.9 + tr.coast * 6 + z.rimRect.width * 0.25;
      let best = null, bestD = Infinity;
      for (const c of cands) {
        const d = Math.hypot(c.cx - px, c.cy - py) - (c.orange ? 2 : 0);
        if (d < bestD) { bestD = d; best = c; }
      }
      if (best && bestD <= gate) return best;
      // fall through: allow a new strong candidate elsewhere only if track is coasting long
      if (tr.coast < 2) return null;
    }
    // no track: prefer orange ball-like blobs, then largest ball-like
    cands.sort((a, b) => (b.orange - a.orange) || (b.area - a.area));
    return cands[0];
  }

  _updateTrack(c, t, dt) {
    const cfg = this.cfg;
    let tr = this.track;
    if (c) {
      if (!tr || !tr.alive) {
        tr = this.track = { x: c.cx, y: c.cy, vx: 0, vy: 0, r: c.rad, alive: true, hits: 1, coast: 0, orange: c.orange, orangeHits: c.orange ? 1 : 0, t, trail: [], bornT: t, g: 0, fresh: true };
        tr.trail.push({ t, x: c.cx, y: c.cy, det: true });
        return true;
      }
      const dtp = Math.max(1 / 240, (t - tr.t) / 1000);
      const nvx = (c.cx - tr.x) / dtp, nvy = (c.cy - tr.y) / dtp;
      if (tr.hits >= 2) {
        // gravity estimate from vertical acceleration (smoothed, clamped to plausible range)
        const ay = (nvy - tr.vy) / dtp;
        if (ay > 0 && ay < 6000 && Math.abs(nvx - tr.vx) < 400) tr.g = tr.g ? tr.g * 0.8 + ay * 0.2 : ay;
      }
      const a = tr.hits < 2 ? 1 : 0.65;
      tr.vx = tr.hits < 2 ? nvx : tr.vx * (1 - a) + nvx * a;
      tr.vy = tr.hits < 2 ? nvy : tr.vy * (1 - a) + nvy * a;
      tr.x = c.cx; tr.y = c.cy; tr.r = tr.r * 0.7 + c.rad * 0.3;
      tr.t = t; tr.hits++; tr.coast = 0; tr.fresh = false;
      tr.orangeHits += c.orange ? 1 : 0;
      tr.orange = tr.orangeHits >= Math.max(1, tr.hits * 0.4);
      tr.trail.push({ t, x: c.cx, y: c.cy, det: true });
      if (tr.trail.length > 48) tr.trail.shift();
      return true;
    }
    if (tr && tr.alive) {
      tr.coast++;
      // coast with gravity
      tr.x += tr.vx * dt; tr.y += tr.vy * dt + 0.5 * (tr.g || 0) * dt * dt; tr.vy += (tr.g || 0) * dt;
      tr.trail.push({ t, x: tr.x, y: tr.y, det: false });
      if (tr.trail.length > 48) tr.trail.shift();
      if (tr.coast > cfg.maxCoastFrames) { tr.alive = false; }
    }
    return false;
  }

  // ---------------------------------------------------------------- state machine
  _step(t, dt, detected, settle) {
    const cfg = this.cfg, z = this.zones, tr = this.track;
    const rimW = z.rimRect.width;

    if (this.state === "COOLDOWN") {
      // keep watching during cooldown: a rebound that comes UP through the net is latched as bottom-up
      if (tr && tr.alive) {
        const cp = this.cdPrev;
        const nearRimX = tr.x > z.rimLeft - rimW * 0.6 && tr.x < z.rimRight + rimW * 0.6;
        if (cp && cp.y >= z.rimPlaneY && tr.y < z.rimPlaneY && tr.vy < 0 && nearRimX) this.cdUpCross = true;
        if (tr.y > z.rimPlaneY + rimW * 0.15 && nearRimX && tr.vy < 0) this.cdUpCross = true;
        this.cdPrev = { y: tr.y };
      } else this.cdPrev = null;
      if (t >= this.cooldownUntil) {
        this.state = "IDLE"; this.flight = null;
        if (this.cdUpCross && tr && tr.alive && tr.y <= z.rimPlaneY + rimW * 0.5) this.suppressTrackUntilBelow = true;
        this.cdUpCross = false; this.cdPrev = null;
      } else return null;
    }

    const speed = tr && tr.alive ? Math.hypot(tr.vx, tr.vy) : 0;

    if (this.suppressTrackUntilBelow) {
      if (!tr || !tr.alive || tr.y > z.rimPlaneY + rimW * 0.5) this.suppressTrackUntilBelow = false;
      else return null;
    }

    if (this.state === "IDLE") {
      if (!tr || !tr.alive || settle) return null;
      if (tr.hits < 3) return null;
      // flight begins on a moving ball; require real motion (a swaying bystander is slow & tall -> already rejected)
      const moving = speed > cfg.flightSpeed;
      if (!moving) return null;
      this.state = "IN_FLIGHT";
      this.flight = this._newFlight(t, tr);
    }

    const f = this.flight;
    if (!f) { this.state = "IDLE"; return null; }

    // record samples
    if (tr) {
      const s = { t, x: tr.x, y: tr.y, vx: tr.vx, vy: tr.vy, det: detected, alive: tr.alive };
      const last = f.samples[f.samples.length - 1];
      if (!last || last.t !== t) f.samples.push(s);
      if (detected) { f.detCount++; f.lastDetT = t; f.lastDet = s; }
      f.total++;
      if (tr.orange) f.orangeCount++;
      if (tr.vy < -cfg.launchSpeed * 0.5) f.sawUp = true;
      if (s.y < f.minY) { f.minY = s.y; f.apexT = t; f.apexX = s.x; }
      if (tr.hits >= 2 && s.y < z.rimPlaneY - cfg.approachAboveRatio * rimW) f.seenAbove = true;
      
    }
    if (tr && !tr.alive) f.lost = true;

    // upward crossing of rim plane (bottom-up) => from below
    const S = f.samples;
    for (let i = Math.max(1, f.checkedIdx); i < S.length; i++) {
      const a = S[i - 1], b = S[i];
      if (a.y >= z.rimPlaneY && b.y < z.rimPlaneY && b.vy < 0) {
        const xc = this._crossX(a, b, z.rimPlaneY);
        if (xc > z.rimLeft - rimW * 0.6 && xc < z.rimRight + rimW * 0.6) f.upCross = true;
      }
      // downward crossing
      if (a.y < z.rimPlaneY && b.y >= z.rimPlaneY) {
        const xc = this._crossX(a, b, z.rimPlaneY);
        const vy = b.vy;
        f.downCrossings.push({ t: b.t, x: xc, vy, idx: i });
      }
      // rim vicinity
      const rv = z.rimVicinity;
      if (b.x >= rv.x && b.x <= rv.x + rv.width && b.y >= rv.y && b.y <= rv.y + rv.height) {
        if (!f.rimNearT) f.rimNearT = b.t;
        f.rimNear = true;
      }
    }
    f.checkedIdx = S.length;

    const last = S[S.length - 1];
    const lostFor = f.lastDetT == null ? Infinity : t - f.lastDetT;
    const ended = (tr && !tr.alive) || lostFor > cfg.lostEndMs || !tr;
    const flightAge = t - f.startT;

    // ---- bottom-up rejection (toss / rebound from under the net)
    if (f.bornBelow) f.fromBelow = true;
    if (f.fromBelow || f.upCross) {
      const backBelow = last && last.y > z.rimPlaneY + rimW * 0.6 && last.vy > 0;
      if (backBelow || ended || flightAge > cfg.flightTimeoutMs) {
        this.suppressTrackUntilBelow = true;
        return this._decide(t, "NONE", 0.8, null, "bottom-up toss/rebound");
      }
      return null;
    }

    // ---- look for MAKE evidence: valid top-down crossing + net confirmation
    // Ball centre must pass through the rim opening, not over the rim edge / back iron.
    const innerL = z.rimLeft + rimW * 0.14, innerR = z.rimRight - rimW * 0.14;
    let edgeCross = false;
    for (const c of f.downCrossings) {
      if (c.vy <= 0) continue;
      if (!f.seenAbove) continue;
      const inOpening = c.x >= innerL && c.x <= innerR;
      if (!inOpening) {
        if (c.x >= z.rimLeft - rimW * 0.5 && c.x <= z.rimRight + rimW * 0.5) edgeCross = true;
        continue;
      }
      let netHits = 0, bouncedUp = false;
      for (let i = c.idx; i < S.length; i++) {
        const s = S[i];
        const inNetX = s.x >= z.netZone.x - rimW * 0.12 && s.x <= z.netZone.x + z.netZone.width + rimW * 0.12;
        if (s.y > z.rimPlaneY + rimW * 0.12 && inNetX) netHits++;
        if (s.y < z.rimPlaneY - rimW * 0.15 && s.t > c.t + 30) bouncedUp = true;
      }
      if (netHits >= 1 && !bouncedUp) {
        f.makeCross = c; f.netHits = netHits;
        return this._decide(t, "MAKE", this._confMake(f, netHits), this._entryAngle(f, c), "top-down rim crossing + net");
      }
      if (netHits >= 1 && bouncedUp) f.ambiguousNet = true;
    }

    // ---- MISS evidence
    if (last) {
      const dx = last.x - z.rimCx;
      const adx = Math.abs(dx);
      const inRimSpan = last.x >= z.rimLeft - rimW * 0.2 && last.x <= z.rimRight + rimW * 0.2;
      const shotLike = f.sawUp || f.seenAbove;

      if (f.rimNear) {
        const after = S.filter((s) => s.t >= f.rimNearT);
        let wentUp = false;
        for (const s of after) if (s.vy < -cfg.flightSpeed * 0.6 && s.y < z.rimPlaneY + rimW * 0.1) wentUp = true;
        if (wentUp && !inRimSpan && adx > rimW * 0.55) {
          return this._decide(t, "MISS", this._confMiss(f), this._entryAngle(f, null), "rim bounce away");
        }
        if (last.y > z.rimPlaneY + rimW * 0.25 && (last.x < innerL - rimW * 0.1 || last.x > innerR + rimW * 0.1) && last.vy > 0) {
          return this._decide(t, "MISS", this._confMiss(f), this._entryAngle(f, null), "dropped outside net");
        }
        if (edgeCross && last.y > z.rimPlaneY + rimW * 0.3 && last.vy > 0 && (last.x < innerL || last.x > innerR)) {
          return this._decide(t, "MISS", this._confMiss(f), this._entryAngle(f, null), "rim edge drop");
        }
        if (t - f.rimNearT > cfg.interactionTimeoutMs) {
          const inNet = last.y > z.rimPlaneY && last.x >= innerL && last.x <= innerR;
          if (inNet && f.seenAbove) return this._decide(t, "UNCERTAIN", 0.55, this._entryAngle(f, null), "rim timeout inside net");
          return this._decide(t, "MISS", this._confMiss(f) * 0.9, this._entryAngle(f, null), "rim interaction timeout");
        }
        if (this.state !== "RIM_INTERACTION") this.state = "RIM_INTERACTION";
      }

      // airball: descending past rim height clearly outside the rim, never touched it
      if (!f.rimNear && shotLike && last.vy > 0 && f.apexT != null && last.t > f.apexT &&
          last.y > z.rimPlaneY - rimW * 0.1 && (last.x < z.rimLeft - rimW * 0.35 || last.x > z.rimRight + rimW * 0.35)) {
        return this._decide(t, "MISS", this._confMiss(f), null, "airball");
      }
    }

    // ---- flight ended away from rim
    if (ended || flightAge > cfg.flightTimeoutMs) {
      const shotLike = f.sawUp || f.seenAbove;
      if (!shotLike) return this._decide(t, "NONE", 0.6, null, "not a shot");
      if (f.rimNear) {
        const inNet = last && last.y > z.rimPlaneY && last.x >= innerL && last.x <= innerR;
        if (inNet && f.seenAbove && !f.ambiguousNet) return this._decide(t, "MAKE", 0.72, this._entryAngle(f, null), "lost inside net");
        return this._decide(t, "MISS", this._confMiss(f) * 0.85, this._entryAngle(f, null), "ended near rim");
      }
      const descended = last && f.apexT != null && last.t > f.apexT && last.y > z.rimPlaneY - rimW * 0.3;
      if (descended || (last && last.y > z.rimPlaneY)) return this._decide(t, "MISS", this._confMiss(f), null, "airball");
      if (flightAge > cfg.flightTimeoutMs) return this._decide(t, "NONE", 0.5, null, "flight timeout");
      if (ended && f.detCount < 4) return this._decide(t, "NONE", 0.5, null, "too short");
    }
    return null;
  }

  _newFlight(t, tr) {
    return {
      startT: t, samples: [], checkedIdx: 0, detCount: 0, total: 0, orangeCount: 0, lastDetT: t, lastDet: null,
      minY: tr.y, apexT: t, apexX: tr.x, sawUp: tr.vy < 0, seenAbove: false, bornBelow: tr.y > this.zones.rimPlaneY + this.zones.rimRect.width * 0.15 && tr.x > this.zones.rimLeft - this.zones.rimRect.width * 0.6 && tr.x < this.zones.rimRight + this.zones.rimRect.width * 0.6,
      fromBelow: false, upCross: false, downCrossings: [], rimNear: false, rimNearT: null, shaken: false, lost: false,
      startY: tr.y,
    };
  }

  _crossX(a, b, y) {
    const dy = b.y - a.y;
    if (Math.abs(dy) < 1e-6) return b.x;
    const u = clamp((y - a.y) / dy, 0, 1);
    return a.x + (b.x - a.x) * u;
  }

  _entryAngle(f, c) {
    const S = f.samples;
    if (!S.length) return null;
    let idx = c ? c.idx : -1;
    if (idx < 0) {
      // use sample nearest rim plane
      let best = Infinity;
      S.forEach((s, i) => { const d = Math.abs(s.y - this.zones.rimPlaneY); if (d < best) { best = d; idx = i; } });
    }
    const i0 = Math.max(0, idx - 2), i1 = Math.min(S.length - 1, idx + 1);
    const a = S[i0], b = S[i1];
    let vx = b.x - a.x, vy = b.y - a.y;
    if (Math.abs(vx) < 1e-3 && Math.abs(vy) < 1e-3) { vx = b.vx; vy = b.vy; }
    if (vy <= 0) return null;
    return Math.round(Math.atan2(vy, Math.abs(vx)) * 1800 / Math.PI) / 10;
  }

  _trackQuality(f) {
    const cov = f.total ? f.detCount / f.total : 0;
    let q = 0.55 + 0.35 * clamp(cov, 0, 1) + (f.detCount >= 6 ? 0.1 : 0);
    if (f.shaken) q -= 0.25;
    if (f.detCount < 4) q -= 0.2;
    return clamp(q, 0, 1);
  }
  _confMake(f, netHits) {
    let c = this._trackQuality(f) + (netHits >= 2 ? 0.05 : 0) - 0.02;
    if (f.ambiguousNet) c -= 0.25;
    return clamp(c, 0, 1);
  }
  _confMiss(f) {
    let c = this._trackQuality(f) - 0.03;
    return clamp(c, 0, 1);
  }

  _decide(t, kind, conf, angle, reason) {
    const cfg = this.cfg;
    let event = kind, result = kind;
    if (kind === "MAKE" || kind === "MISS") {
      if (conf >= cfg.highConf) { event = kind; }
      else if (conf >= cfg.mediumConf) { event = "UNCERTAIN"; }
      else { event = "UNCERTAIN"; }
    } else {
      // NONE: no shot scored, no stats change
      this.state = "IDLE"; this.flight = null;
      if (this.track) this.track.alive = false;
      return { t, event: null, result: "NONE", confidence: conf, entryAngleDeg: null, reason, internal: "NONE" };
    }
    this.state = "COOLDOWN";
    this.cooldownUntil = t + cfg.cooldownMs;
    if (this.track) this.track.alive = false;
    return { t, event, result, confidence: Math.round(conf * 100) / 100, entryAngleDeg: angle, reason };
  }
}

export function createMakeMissEngine(opts) { return new MakeMissEngine(opts); }

// Convenience singleton matching the requested signature.
let _default = null;
export function processFrame(rgba, width, height, timestampMs, opts = {}) {
  if (!_default || opts.reset) _default = new MakeMissEngine(opts);
  return _default.processFrame(rgba, width, height, timestampMs, opts);
}
export function resetDefaultEngine() { _default = null; }

export default MakeMissEngine;
