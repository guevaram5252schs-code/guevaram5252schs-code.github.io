/* Melody's World - 3D Deformable Slow-Rise Plush Kitty (Three.js, same-origin) */
import * as THREE from "../vendor/three/three.module.min.js";

const host = document.getElementById("plush3dHost");
if (host) {
  let renderer = null;
  let scene = null;
  let view = null;
  let plushGroup = null;
  let bodyMesh = null;
  let basePos = null;
  let baseNorm = null;
  let curPos = null;
  let faceParts = [];
  let active = false;
  let rafId = 0;
  let lastT = performance.now();
  let squashY = 1;
  let squashVel = 0;
  let idleT = 0;
  let dirtyNormals = false;

  // Fingertip-sized physical dents (tight radius ~20% of plush radius)
  const dents = [];
  const activePointers = new Map();
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const tmpV = new THREE.Vector3();
  const tmpN = new THREE.Vector3();

  const PLUSH_R = 1.18;
  const DENT_RADIUS = 0.24;   // crisp fingertip-sized dimple (~20% of radius)
  const DENT_MAX_DEPTH = 0.24; // realistic physical push-in depth
  const HOLD_TIME = 0.35;      // brief memory-foam hold before rising
  const RISE_TIME = 2.5;       // ~2.5s smooth slow-rise recovery

  function playPlushSound(vol = 0.65, rate = 0.96) {
    const sq = window.__squishy;
    if (sq && sq.sound) {
      sq.sound.init();
      sq.sound.play("plush", { vol, rate });
    }
  }

  function initScene() {
    if (renderer) return;
    scene = new THREE.Scene();

    const w = Math.max(100, host.clientWidth || 360);
    const h = Math.max(100, host.clientHeight || 420);
    view = new THREE.PerspectiveCamera(36, w / h, 0.1, 30);
    // Slightly elevated and off-center so 3D roundness and pressed-in dimples read unmistakably
    view.position.set(0.32, 0.56, 3.55);
    view.lookAt(0, -0.04, 0);

    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    host.appendChild(renderer.domElement);

    // Sculptural 3D lighting so concave fingertip dimples cast crisp realistic shading
    const hemi = new THREE.HemisphereLight(0xfff9f5, 0xd8b2d8, 0.88);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff5ea, 1.45);
    key.position.set(-3.2, 3.4, 2.2);
    key.castShadow = true;
    key.shadow.mapSize.set(512, 512);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 12;
    key.shadow.bias = -0.001;
    scene.add(key);

    const rim = new THREE.DirectionalLight(0xcbe5ff, 0.62);
    rim.position.set(2.8, 1.9, -2.4);
    scene.add(rim);

    const fill = new THREE.DirectionalLight(0xffd0e8, 0.35);
    fill.position.set(1.8, -1.5, 2.0);
    scene.add(fill);

    // Soft pastel pedestal & ground shadow receiver
    const shadowGeo = new THREE.CircleGeometry(1.45, 48);
    const shadowMat = new THREE.ShadowMaterial({ opacity: 0.16 });
    const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = -1.04;
    shadowDisc.receiveShadow = true;
    scene.add(shadowDisc);

    const padGeo = new THREE.CylinderGeometry(1.38, 1.48, 0.14, 48);
    const padMat = new THREE.MeshStandardMaterial({ color: 0xffe4f3, roughness: 0.75, metalness: 0.02 });
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.y = -1.12;
    pad.receiveShadow = true;
    scene.add(pad);

    plushGroup = new THREE.Group();
    scene.add(plushGroup);

    // High-subdivision 64x48 sphere baked into a chunky plush kitty loaf
    const geo = new THREE.SphereGeometry(PLUSH_R, 64, 48);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);
      // Chunky plush kitty proportions: wider cheeks, slightly flattened bottom & gentle loaf depth
      x *= 1.08;
      y *= 0.90;
      z *= 0.92;
      if (y < -0.55) {
        y = -0.55 + (y + 0.55) * 0.55;
      }
      pos.setXYZ(i, x, y, z);
    }
    geo.computeVertexNormals();

    basePos = new Float32Array(pos.array.length);
    basePos.set(pos.array);
    baseNorm = new Float32Array(geo.attributes.normal.array.length);
    baseNorm.set(geo.attributes.normal.array);
    curPos = pos.array;

    const plushMat = new THREE.MeshStandardMaterial({
      color: 0xffe7d6,
      roughness: 0.78,
      metalness: 0.0,
    });
    bodyMesh = new THREE.Mesh(geo, plushMat);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    plushGroup.add(bodyMesh);

    // Cute 3D kitty ears
    const earMat = new THREE.MeshStandardMaterial({ color: 0xffd2b8, roughness: 0.76 });
    const innerEarMat = new THREE.MeshStandardMaterial({ color: 0xffa6c9, roughness: 0.7 });
    for (const side of [-1, 1]) {
      const earGroup = new THREE.Group();
      const outer = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.58, 24), earMat);
      outer.scale.set(1.0, 1.0, 0.68);
      outer.castShadow = true;
      earGroup.add(outer);

      const inner = new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.36, 18), innerEarMat);
      inner.position.set(0, -0.04, 0.09);
      inner.scale.set(1.0, 1.0, 0.55);
      earGroup.add(inner);

      const restPos = new THREE.Vector3(side * 0.74, 0.88, 0.04);
      earGroup.position.copy(restPos);
      earGroup.rotation.z = -side * 0.38;
      earGroup.rotation.x = 0.08;
      plushGroup.add(earGroup);
      faceParts.push({ obj: earGroup, rest: restPos.clone(), normal: restPos.clone().normalize() });
    }

    // Cute glossy 3D eyes + catchlights
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x3b233f, roughness: 0.18, metalness: 0.05 });
    const shineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (const side of [-1, 1]) {
      const eyeGroup = new THREE.Group();
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.095, 20, 16), eyeMat);
      eye.scale.set(1.0, 1.12, 0.72);
      eyeGroup.add(eye);

      const shine = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 10), shineMat);
      shine.position.set(-0.025, 0.032, 0.062);
      eyeGroup.add(shine);

      const restPos = new THREE.Vector3(side * 0.42, 0.14, 0.99);
      eyeGroup.position.copy(restPos);
      plushGroup.add(eyeGroup);
      faceParts.push({ obj: eyeGroup, rest: restPos.clone(), normal: new THREE.Vector3(side * 0.3, 0.1, 0.95).normalize() });
    }

    // Rosy 3D blush ovals
    const blushMat = new THREE.MeshStandardMaterial({ color: 0xff9ec5, roughness: 0.85, transparent: true, opacity: 0.72 });
    for (const side of [-1, 1]) {
      const blush = new THREE.Mesh(new THREE.SphereGeometry(0.14, 18, 14), blushMat);
      blush.scale.set(1.3, 0.72, 0.35);
      const restPos = new THREE.Vector3(side * 0.64, -0.05, 0.89);
      blush.position.copy(restPos);
      blush.rotation.y = side * 0.48;
      plushGroup.add(blush);
      faceParts.push({ obj: blush, rest: restPos.clone(), normal: restPos.clone().normalize() });
    }

    // Cute pink nose
    const noseMat = new THREE.MeshStandardMaterial({ color: 0xff7fb3, roughness: 0.4 });
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.068, 16, 14), noseMat);
    nose.scale.set(1.22, 0.85, 0.75);
    const noseRest = new THREE.Vector3(0, 0.02, 1.07);
    nose.position.copy(noseRest);
    plushGroup.add(nose);
    faceParts.push({ obj: nose, rest: noseRest.clone(), normal: new THREE.Vector3(0, 0, 1) });

    // Little "w" kitty smile
    const mouthMat = new THREE.MeshStandardMaterial({ color: 0x5d385e, roughness: 0.5 });
    for (const side of [-1, 1]) {
      const arc = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.017, 10, 18, Math.PI * 0.82), mouthMat);
      const restPos = new THREE.Vector3(side * 0.075, -0.05, 1.055);
      arc.position.copy(restPos);
      arc.rotation.z = Math.PI + side * 0.12;
      plushGroup.add(arc);
      faceParts.push({ obj: arc, rest: restPos.clone(), normal: new THREE.Vector3(0, -0.05, 1).normalize() });
    }

    // Cute little whiskers
    const whiskMat = new THREE.MeshStandardMaterial({ color: 0x7c577d, roughness: 0.6 });
    for (const side of [-1, 1]) {
      for (const row of [-1, 0, 1]) {
        const wMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.22, 4, 8), whiskMat);
        const restPos = new THREE.Vector3(side * 0.86, -0.02 + row * 0.085, 0.74);
        wMesh.position.copy(restPos);
        wMesh.rotation.z = Math.PI / 2 + side * (row * 0.14);
        wMesh.rotation.y = -side * 0.45;
        plushGroup.add(wMesh);
        faceParts.push({ obj: wMesh, rest: restPos.clone(), normal: restPos.clone().normalize() });
      }
    }

    bindEvents();
  }

  function hitTest(clientX, clientY) {
    if (!renderer || !view || !bodyMesh) return null;
    const rect = renderer.domElement.getBoundingClientRect();
    ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, view);
    const hits = raycaster.intersectObject(bodyMesh, false);
    if (!hits.length) return null;
    const hit = hits[0];
    const localPoint = bodyMesh.worldToLocal(hit.point.clone());
    // Use outward direction from plush center so indent always pushes cleanly inward
    const localNorm = localPoint.clone().normalize();
    return { point: localPoint, normal: localNorm };
  }

  function addOrMoveDent(pointerId, clientX, clientY, isNew) {
    const hit = hitTest(clientX, clientY);
    if (!hit) return false;
    let d = activePointers.get(pointerId);
    if (!d || isNew) {
      d = {
        point: hit.point,
        normal: hit.normal,
        depth: 0.06,
        targetDepth: DENT_MAX_DEPTH,
        radius: DENT_RADIUS,
        active: true,
        holdLeft: HOLD_TIME,
        riseElapsed: 0,
        releaseDepth: DENT_MAX_DEPTH,
      };
      dents.push(d);
      if (dents.length > 10) dents.shift();
      activePointers.set(pointerId, d);
      squashVel -= 1.35;
      playPlushSound(0.68, 0.94 + Math.random() * 0.14);
      const hint = document.getElementById("hint");
      if (hint) hint.classList.add("hide");
    } else {
      // If finger dragged far enough, drop a fresh dimple trail so the previous one slowly rises
      if (d.point.distanceTo(hit.point) > DENT_RADIUS * 0.72) {
        d.active = false;
        d.releaseDepth = d.depth;
        d.holdLeft = HOLD_TIME;
        d.riseElapsed = 0;
        const d2 = {
          point: hit.point,
          normal: hit.normal,
          depth: 0.08,
          targetDepth: DENT_MAX_DEPTH * 0.92,
          radius: DENT_RADIUS,
          active: true,
          holdLeft: HOLD_TIME,
          riseElapsed: 0,
          releaseDepth: DENT_MAX_DEPTH * 0.92,
        };
        dents.push(d2);
        if (dents.length > 10) dents.shift();
        activePointers.set(pointerId, d2);
        playPlushSound(0.45, 0.98 + Math.random() * 0.12);
      } else {
        d.point.lerp(hit.point, 0.35);
        d.normal.copy(d.point).normalize();
      }
    }
    return true;
  }

  function releaseDent(pointerId) {
    const d = activePointers.get(pointerId);
    if (!d) return;
    activePointers.delete(pointerId);
    d.active = false;
    d.releaseDepth = d.depth;
    d.holdLeft = HOLD_TIME;
    d.riseElapsed = 0;
  }

  function bindEvents() {
    const el = renderer.domElement;
    el.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      try { el.setPointerCapture(e.pointerId); } catch (_) {}
      addOrMoveDent(e.pointerId, e.clientX, e.clientY, true);
    });
    el.addEventListener("pointermove", (e) => {
      if (!activePointers.has(e.pointerId)) return;
      e.preventDefault();
      addOrMoveDent(e.pointerId, e.clientX, e.clientY, false);
    });
    const end = (e) => releaseDent(e.pointerId);
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
    el.addEventListener("lostpointercapture", end);
  }

  function applyDeformation() {
    const count = basePos.length / 3;
    const hasDents = dents.length > 0;
    if (!hasDents && !dirtyNormals) return;

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      let bx = basePos[i3], by = basePos[i3 + 1], bz = basePos[i3 + 2];
      let dxSum = 0, dySum = 0, dzSum = 0;

      for (let k = 0; k < dents.length; k++) {
        const d = dents[k];
        if (d.depth <= 0.0005) continue;
        const px = bx - d.point.x;
        const py = by - d.point.y;
        const pz = bz - d.point.z;
        const distSq = px * px + py * py + pz * pz;
        const r = d.radius;
        // Cutoff at 3.2 * r for performance
        if (distSq > r * r * 10.24) continue;
        const dist = Math.sqrt(distSq);
        const sigma = r * 0.62;
        const gauss = Math.exp(-distSq / (2 * sigma * sigma));
        // Tight subtle foam rim just outside the fingertip dimple
        const rimDist = dist - r * 1.15;
        const rimSigma = r * 0.34;
        const rim = 0.13 * Math.exp(-(rimDist * rimDist) / (2 * rimSigma * rimSigma));
        const disp = -d.depth * gauss + d.depth * rim;
        dxSum += d.normal.x * disp;
        dySum += d.normal.y * disp;
        dzSum += d.normal.z * disp;
      }

      curPos[i3] = bx + dxSum;
      curPos[i3 + 1] = by + dySum;
      curPos[i3 + 2] = bz + dzSum;
    }

    bodyMesh.geometry.attributes.position.needsUpdate = true;
    bodyMesh.geometry.computeVertexNormals();
    dirtyNormals = hasDents;

    // Move facial features subtly with nearby dents so ears/cheeks/eyes feel attached to the foam
    for (let f = 0; f < faceParts.length; f++) {
      const fp = faceParts[f];
      tmpV.copy(fp.rest);
      for (let k = 0; k < dents.length; k++) {
        const d = dents[k];
        if (d.depth <= 0.0005) continue;
        const dist = fp.rest.distanceTo(d.point);
        if (dist > d.radius * 2.5) continue;
        const sigma = d.radius * 0.68;
        const gauss = Math.exp(-(dist * dist) / (2 * sigma * sigma));
        tmpV.addScaledVector(d.normal, -d.depth * gauss * 0.85);
      }
      fp.obj.position.copy(tmpV);
    }
  }

  function resize() {
    if (!renderer || !view) return;
    const w = Math.max(100, host.clientWidth || 360);
    const h = Math.max(100, host.clientHeight || 420);
    view.aspect = w / h;
    // Regular kitty size (Sir 12/18: "make back to reg size"): frame the whole kitty + ears + pad
    // with generous margin, matching the original 2D Slow-Rise Kitty proportions on phone & iPad.
    // Fit by BOTH width and height so portrait phones and iPad mini get the same comfortable framing.
    const FIT_HALF_W = 1.60;  // world half-width to keep visible (kitty incl. ears ~1.45 + margin)
    const FIT_HALF_H = 1.50;  // world half-height to keep visible (ear tips to pad + margin)
    const tanV = Math.tan(THREE.MathUtils.degToRad(view.fov / 2));
    const distForH = FIT_HALF_H / tanV;
    const distForW = FIT_HALF_W / (tanV * Math.max(0.3, view.aspect));
    const dist = Math.max(distForH, distForW);
    const dir = new THREE.Vector3(0.32, 0.60, 3.55).normalize();
    view.position.copy(dir.multiplyScalar(dist));
    view.lookAt(0, -0.04, 0);
    view.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }

  function tick(now) {
    if (!active) { rafId = 0; return; }
    rafId = requestAnimationFrame(tick);
    const dt = Math.min(0.034, Math.max(0.001, (now - lastT) / 1000));
    lastT = now;
    idleT += dt;

    // Update dents: quick press-in while active, brief hold, then smooth ~2.5s slow-rise
    for (let i = dents.length - 1; i >= 0; i--) {
      const d = dents[i];
      if (d.active) {
        d.depth += (d.targetDepth - d.depth) * Math.min(1, dt * 16);
      } else {
        if (d.holdLeft > 0) {
          d.holdLeft -= dt;
        } else {
          d.riseElapsed += dt;
          const p = Math.min(1, d.riseElapsed / RISE_TIME);
          // Smooth memory-foam ease-in-out rise
          const ease = 1 - (p * p * (3 - 2 * p));
          d.depth = d.releaseDepth * ease;
          if (p >= 1 || d.depth < 0.001) {
            dents.splice(i, 1);
          }
        }
      }
    }

    // Subtle whole-body squash & gentle breathing bob
    const targetSq = activePointers.size > 0 ? 0.93 : 1.0;
    squashVel += ((targetSq - squashY) * 65 - squashVel * 8.5) * dt;
    squashY = Math.max(0.86, Math.min(1.06, squashY + squashVel * dt));
    const xzScale = 1 / Math.sqrt(squashY);
    plushGroup.scale.set(xzScale, squashY, xzScale);
    plushGroup.position.y = Math.sin(idleT * 1.9) * 0.025 - (1 - squashY) * 0.7;
    plushGroup.rotation.y = Math.sin(idleT * 0.75) * 0.08;

    applyDeformation();
    renderer.render(scene, view);
  }

  window.__plush3d = {
    enter() {
      initScene();
      active = true;
      resize();
      lastT = performance.now();
      if (!rafId) rafId = requestAnimationFrame(tick);
    },
    leave() {
      active = false;
      activePointers.clear();
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    },
    resize,
    // Snapshot helper for the Share button: re-render in this same task so the WebGL
    // drawing buffer (preserveDrawingBuffer=false) is fresh when it is copied into the PNG.
    snapshotCanvas() {
      if (!renderer || !scene || !view) return null;
      applyDeformation();
      renderer.render(scene, view);
      return renderer.domElement;
    },
    // Read-only / test helper for automated verification
    get dentCount() { return dents.length; },
    get maxDepth() { return dents.reduce((m, d) => Math.max(m, d.depth), 0); },
    get dentRadius() { return DENT_RADIUS; },
    testPress(nx = 0.05, ny = 0.08) {
      if (!renderer) return false;
      const r = renderer.domElement.getBoundingClientRect();
      const cx = r.left + r.width * (0.5 + nx);
      const cy = r.top + r.height * (0.5 - ny);
      const ok = addOrMoveDent(999, cx, cy, true);
      if (ok && dents.length) {
        dents[dents.length - 1].depth = DENT_MAX_DEPTH;
        applyDeformation();
        renderer.render(scene, view);
      }
      return ok;
    },
    testRelease() {
      releaseDent(999);
    },
  };
}
