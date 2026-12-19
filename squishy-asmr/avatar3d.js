/* Saige's World - 3D WebGL Kid-Safe Avatar Dress-Up (Three.js, same-origin) */
import * as THREE from "../vendor/three/three.module.min.js";

const host = document.getElementById("avatar3dHost");
const tabsEl = document.getElementById("avatarTabs");
const optsEl = document.getElementById("avatarOpts");

if (host && tabsEl && optsEl) {
  const SAVE_KEY = "saigesWorld.avatar.v1";

  const SKINS = [
    { id: "fair", name: "Peach", hex: 0xffe0c8, css: "#ffe0c8" },
    { id: "ivory", name: "Ivory", hex: 0xf7cfa8, css: "#f7cfa8" },
    { id: "honey", name: "Honey", hex: 0xe3b184, css: "#e3b184" },
    { id: "caramel", name: "Caramel", hex: 0xc98f60, css: "#c98f60" },
    { id: "warm", name: "Warm Brown", hex: 0x99633d, css: "#99633d" },
    { id: "deep", name: "Espresso", hex: 0x6b4028, css: "#6b4028" },
  ];

  const HAIR_STYLES = [
    { id: "pigtails", name: "Pigtails" },
    { id: "buns", name: "Space Buns" },
    { id: "bob", name: "Cute Bob" },
    { id: "long", name: "Long Wavy" },
    { id: "curly", name: "Curly Puff" },
    { id: "ponytail", name: "Ponytail" },
  ];

  const HAIR_COLORS = [
    { id: "chestnut", name: "Brown", hex: 0x6b442b, css: "#6b442b" },
    { id: "black", name: "Black", hex: 0x26212c, css: "#26212c" },
    { id: "blonde", name: "Blonde", hex: 0xf2cf74, css: "#f2cf74" },
    { id: "auburn", name: "Auburn", hex: 0xb04c2f, css: "#b04c2f" },
    { id: "pink", name: "Pink", hex: 0xff85c0, css: "#ff85c0" },
    { id: "lavender", name: "Lavender", hex: 0xb899ff, css: "#b899ff" },
    { id: "mint", name: "Mint", hex: 0x6fe3c1, css: "#6fe3c1" },
    { id: "sky", name: "Sky Blue", hex: 0x72c5ff, css: "#72c5ff" },
  ];

  const FACES = [
    { id: "happy", name: "😊 Happy" },
    { id: "starry", name: "🤩 Starry" },
    { id: "wink", name: "😉 Wink" },
    { id: "giggles", name: "😄 Giggles" },
  ];

  const OUTFITS = [
    { id: "hoodie", name: "Cozy Hoodie" },
    { id: "tee", name: "Graphic Tee" },
    { id: "sporty", name: "Sporty Gym" },
    { id: "sweater", name: "Knit Sweater" },
    { id: "dress", name: "Pastel Dress" },
    { id: "overalls", name: "Overalls" },
  ];

  const OUTFIT_COLORS = [
    { id: "pink", name: "Pink", hex: 0xff94c8, css: "#ff94c8" },
    { id: "lavender", name: "Lavender", hex: 0xbda0ff, css: "#bda0ff" },
    { id: "mint", name: "Mint", hex: 0x7de6c4, css: "#7de6c4" },
    { id: "sky", name: "Sky", hex: 0x7ecaff, css: "#7ecaff" },
    { id: "butter", name: "Yellow", hex: 0xffe07d, css: "#ffe07d" },
    { id: "coral", name: "Peach", hex: 0xffa68a, css: "#ffa68a" },
    { id: "berry", name: "Berry", hex: 0xd973b5, css: "#d973b5" },
    { id: "cream", name: "Cream", hex: 0xfff5e8, css: "#fff5e8" },
  ];

  const BOTTOMS = [
    { id: "joggers", name: "Joggers", hex: 0x5c6f91 },
    { id: "jeans", name: "Jeans", hex: 0x4d79b3 },
    { id: "skirtLeggings", name: "Skirt+Leggings", hex: 0x4c3f5e },
    { id: "shortsLeggings", name: "Shorts+Leggings", hex: 0x3f4c6b },
  ];

  const SHOES = [
    { id: "sneakers", name: "Sneakers" },
    { id: "boots", name: "Cozy Boots" },
    { id: "flats", name: "Sparkly Flats" },
  ];

  const EXTRAS = [
    { id: "none", name: "None" },
    { id: "bow", name: "🎀 Bow" },
    { id: "beanie", name: "🧶 Beanie" },
    { id: "sunhat", name: "👒 Sun Hat" },
    { id: "glasses", name: "👓 Glasses" },
    { id: "backpack", name: "🎒 Backpack" },
  ];

  const BUDDIES = [
    { id: "mochi", name: "🍡 Mochi" },
    { id: "kitty", name: "🐱 Kitty" },
    { id: "dumpling", name: "🥟 Dumpling" },
    { id: "noodle", name: "🍜 Noodle Cup" },
    { id: "none", name: "None" },
  ];

  const CATEGORIES = [
    { id: "skin", label: "Skin" },
    { id: "hair", label: "Hair" },
    { id: "hairColor", label: "Hair Color" },
    { id: "face", label: "Face" },
    { id: "outfit", label: "Outfit" },
    { id: "outfitColor", label: "Color" },
    { id: "bottoms", label: "Bottoms" },
    { id: "shoes", label: "Shoes" },
    { id: "extra", label: "Extras" },
    { id: "buddy", label: "Buddy" },
  ];

  const DEFAULT_STATE = {
    skin: "fair",
    hair: "pigtails",
    hairColor: "chestnut",
    face: "happy",
    outfit: "hoodie",
    outfitColor: "pink",
    bottoms: "joggers",
    shoes: "sneakers",
    extra: "bow",
    buddy: "mochi",
  };

  function loadState() {
    try {
      const parsed = JSON.parse(localStorage.getItem(SAVE_KEY) || "null");
      if (parsed && typeof parsed === "object") return { ...DEFAULT_STATE, ...parsed };
    } catch (_) {}
    return { ...DEFAULT_STATE };
  }
  function saveState() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (_) {}
  }

  let state = loadState();
  let activeCat = "outfit";

  let renderer = null;
  let scene = null;
  let view = null;
  let rootGroup = null;
  let charGroup = null;
  let buddyGroup = null;
  let active = false;
  let rafId = 0;
  let lastT = performance.now();
  let idleT = 0;
  let rotY = 0.25;
  let rotVel = 0;
  let bounceY = 0;
  let bounceVel = 0;
  let dragId = null;
  let dragLastX = 0;
  let dragDist = 0;

  function playTapSound(kind = "mochi", rate = 1.08) {
    const sq = window.__squishy;
    if (sq && sq.sound) {
      sq.sound.init();
      sq.sound.play(kind, { vol: 0.6, rate });
    }
  }

  function findBy(arr, id) { return arr.find((x) => x.id === id) || arr[0]; }

  function clearGroup(g) {
    while (g.children.length) {
      const c = g.children[0];
      g.remove(c);
    }
  }

  function mat(hex, roughness = 0.55, metalness = 0.04) {
    return new THREE.MeshStandardMaterial({ color: hex, roughness, metalness });
  }

  function rebuildCharacter() {
    if (!charGroup || !buddyGroup) return;
    clearGroup(charGroup);
    clearGroup(buddyGroup);

    const skinHex = findBy(SKINS, state.skin).hex;
    const hairHex = findBy(HAIR_COLORS, state.hairColor).hex;
    const outfitHex = findBy(OUTFIT_COLORS, state.outfitColor).hex;
    const bottomInfo = findBy(BOTTOMS, state.bottoms);

    const skinM = mat(skinHex, 0.62, 0.02);
    const hairM = mat(hairHex, 0.58, 0.04);
    const outfitM = mat(outfitHex, 0.66, 0.03);
    const trimM = mat(0xffffff, 0.6, 0.02);
    const darkM = mat(0x3a2442, 0.2, 0.05);
    const blushM = new THREE.MeshStandardMaterial({ color: 0xff8fbd, roughness: 0.85, transparent: true, opacity: 0.65 });
    const bottomM = mat(bottomInfo.hex, 0.72, 0.02);

    // --- HEAD (cute kawaii chibi proportions) ---
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.52, 32, 24), skinM);
    head.position.set(0, 1.32, 0);
    head.scale.set(1.04, 0.96, 0.98);
    head.castShadow = true;
    charGroup.add(head);

    // Little ears
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.095, 16, 12), skinM);
      ear.position.set(s * 0.51, 1.3, 0);
      charGroup.add(ear);
    }

    // --- FACE ---
    const eyeY = 1.33, eyeZ = 0.46;
    for (const s of [-1, 1]) {
      if (state.face === "wink" && s === 1) {
        const wink = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.015, 8, 16, Math.PI), darkM);
        wink.position.set(0.18, eyeY - 0.01, eyeZ + 0.02);
        charGroup.add(wink);
      } else {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.068, 18, 14), darkM);
        eye.position.set(s * 0.18, eyeY, eyeZ);
        eye.scale.set(1, 1.15, 0.65);
        charGroup.add(eye);

        const glint = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }));
        glint.position.set(s * 0.18 - 0.02, eyeY + 0.025, eyeZ + 0.042);
        charGroup.add(glint);

        if (state.face === "starry") {
          const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.024, 0), new THREE.MeshBasicMaterial({ color: 0xfff08a }));
          star.position.set(s * 0.18 + 0.02, eyeY - 0.018, eyeZ + 0.044);
          charGroup.add(star);
        }
      }

      // Rosy cheeks
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 10), blushM);
      cheek.position.set(s * 0.28, 1.22, 0.41);
      cheek.scale.set(1.25, 0.65, 0.35);
      charGroup.add(cheek);
    }

    // Smile
    if (state.face === "giggles") {
      const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.065, 14, 12, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5), mat(0xff6b9e, 0.4));
      mouth.position.set(0, 1.19, 0.475);
      mouth.scale.set(1.15, 1.0, 0.5);
      charGroup.add(mouth);
    } else {
      const smile = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.015, 8, 16, Math.PI * 0.85), darkM);
      smile.position.set(0, 1.21, 0.48);
      smile.rotation.z = Math.PI * 1.075;
      charGroup.add(smile);
    }

    // --- HAIR ---
    // Base hair cap (tilted cleanly back so the entire cute face is open and framed)
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.555, 28, 22, 0, Math.PI * 2, 0, Math.PI * 0.54), hairM);
    cap.position.set(0, 1.36, -0.06);
    cap.rotation.x = -0.52;
    cap.castShadow = true;
    charGroup.add(cap);

    // Soft side hair framing ears
    for (const s of [-1, 1]) {
      const sideLock = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.24, 8, 12), hairM);
      sideLock.position.set(s * 0.48, 1.36, 0.1);
      sideLock.rotation.z = s * 0.15;
      charGroup.add(sideLock);
    }

    // Cute bangs across the forehead
    for (let i = -2; i <= 2; i++) {
      const bang = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 12), hairM);
      bang.position.set(i * 0.13, 1.66 - Math.abs(i) * 0.025, 0.38 - Math.abs(i) * 0.045);
      bang.scale.set(1.0, 1.05, 0.62);
      charGroup.add(bang);
    }

    if (state.hair === "pigtails") {
      for (const s of [-1, 1]) {
        const tie = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.025, 8, 16), outfitM);
        tie.position.set(s * 0.54, 1.44, -0.06);
        tie.rotation.y = Math.PI / 2;
        charGroup.add(tie);
        const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.46, 10, 16), hairM);
        tail.position.set(s * 0.66, 1.16, -0.08);
        tail.rotation.z = s * 0.24;
        tail.castShadow = true;
        charGroup.add(tail);
      }
    } else if (state.hair === "buns") {
      for (const s of [-1, 1]) {
        const bun = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 16), hairM);
        bun.position.set(s * 0.46, 1.82, -0.02);
        bun.castShadow = true;
        charGroup.add(bun);
      }
    } else if (state.hair === "bob") {
      const back = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.58, 0.52, 24, 1, false, Math.PI * 0.32, Math.PI * 1.36), hairM);
      back.position.set(0, 1.16, -0.04);
      back.castShadow = true;
      charGroup.add(back);
    } else if (state.hair === "long") {
      const back = new THREE.Mesh(new THREE.CapsuleGeometry(0.46, 0.78, 12, 20), hairM);
      back.position.set(0, 0.94, -0.22);
      back.scale.set(1.12, 1.0, 0.58);
      back.castShadow = true;
      charGroup.add(back);
    } else if (state.hair === "curly") {
      const puffs = [[-0.45, 1.62, -0.05], [0.45, 1.62, -0.05], [-0.26, 1.85, -0.04], [0.26, 1.85, -0.04], [0, 1.9, -0.08], [-0.52, 1.32, -0.14], [0.52, 1.32, -0.14]];
      for (const [px, py, pz] of puffs) {
        const p = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 14), hairM);
        p.position.set(px, py, pz);
        p.castShadow = true;
        charGroup.add(p);
      }
    } else if (state.hair === "ponytail") {
      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.028, 8, 16), outfitM);
      tie.position.set(0, 1.56, -0.52);
      charGroup.add(tie);
      const pony = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.56, 10, 16), hairM);
      pony.position.set(0, 1.24, -0.66);
      pony.rotation.x = 0.28;
      pony.castShadow = true;
      charGroup.add(pony);
    }

    // --- NECK & TORSO (modest, full-coverage kid-safe outfits) ---
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.18, 16), skinM);
    neck.position.set(0, 0.85, 0);
    charGroup.add(neck);

    const isDress = state.outfit === "dress";
    const isOveralls = state.outfit === "overalls";
    const isHoodie = state.outfit === "hoodie";
    const isSweater = state.outfit === "sweater";
    const isSporty = state.outfit === "sporty";

    if (isDress) {
      const dress = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.54, 0.82, 24), outfitM);
      dress.position.set(0, 0.42, 0);
      dress.castShadow = true;
      charGroup.add(dress);
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.04, 10, 20), trimM);
      collar.position.set(0, 0.8, 0);
      collar.rotation.x = Math.PI / 2;
      charGroup.add(collar);
    } else {
      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.56, 24), isOveralls ? trimM : outfitM);
      torso.position.set(0, 0.54, 0);
      torso.castShadow = true;
      charGroup.add(torso);

      if (isHoodie) {
        const hood = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.075, 12, 22), outfitM);
        hood.position.set(0, 0.82, -0.05);
        hood.rotation.x = Math.PI / 2 + 0.2;
        charGroup.add(hood);
        const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.08), mat(outfitHex, 0.75));
        pocket.position.set(0, 0.42, 0.31);
        charGroup.add(pocket);
      } else if (isSweater) {
        const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.305, 0.32, 0.11, 24), trimM);
        stripe.position.set(0, 0.56, 0);
        charGroup.add(stripe);
      } else if (isSporty) {
        const vStripe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.5, 0.04), trimM);
        vStripe.position.set(0, 0.54, 0.31);
        charGroup.add(vStripe);
      } else if (isOveralls) {
        const denimM = mat(0x4d79b3, 0.72);
        const bib = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.34, 0.12), denimM);
        bib.position.set(0, 0.52, 0.25);
        charGroup.add(bib);
        for (const s of [-1, 1]) {
          const strap = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.3, 0.36), denimM);
          strap.position.set(s * 0.15, 0.68, 0);
          charGroup.add(strap);
        }
      } else {
        // Graphic Tee cute star emblem
        const emblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), mat(0xfff08a, 0.35));
        emblem.position.set(0, 0.57, 0.31);
        emblem.scale.set(1, 1, 0.3);
        charGroup.add(emblem);
      }
    }

    // --- ARMS & SLEEVES ---
    const longSleeve = isHoodie || isSweater;
    for (const s of [-1, 1]) {
      const armGroup = new THREE.Group();
      armGroup.position.set(s * 0.34, 0.74, 0);
      armGroup.rotation.z = s * 0.32;
      const sleeve = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.095, longSleeve ? 0.34 : 0.14, 8, 14),
        isOveralls ? trimM : outfitM
      );
      sleeve.position.y = longSleeve ? -0.18 : -0.09;
      sleeve.castShadow = true;
      armGroup.add(sleeve);

      if (!longSleeve) {
        const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.2, 8, 12), skinM);
        fore.position.y = -0.26;
        armGroup.add(fore);
      }
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 12), skinM);
      hand.position.y = -0.4;
      armGroup.add(hand);
      charGroup.add(armGroup);
    }

    // --- BOTTOMS & LEGS (always modest full coverage) ---
    const legMat = isOveralls ? mat(0x4d79b3, 0.72) : (isDress ? trimM : bottomM);
    if (!isDress && !isOveralls && state.bottoms === "skirtLeggings") {
      const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.48, 0.32, 24), outfitM);
      skirt.position.set(0, 0.22, 0);
      skirt.castShadow = true;
      charGroup.add(skirt);
    } else if (!isDress && !isOveralls && state.bottoms === "shortsLeggings") {
      const shorts = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.36, 0.24, 22), outfitM);
      shorts.position.set(0, 0.24, 0);
      charGroup.add(shorts);
    }

    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.38, 8, 16), legMat);
      leg.position.set(s * 0.16, 0.04, 0);
      leg.castShadow = true;
      charGroup.add(leg);
    }

    // --- SHOES ---
    const shoeColor = state.shoes === "boots" ? 0x9c6b4e : (state.shoes === "flats" ? outfitHex : 0xffffff);
    const shoeM = mat(shoeColor, state.shoes === "flats" ? 0.35 : 0.6);
    const soleM = mat(0xff94c8, 0.65);
    for (const s of [-1, 1]) {
      const shoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.14, 8, 14), shoeM);
      shoe.rotation.x = Math.PI / 2;
      shoe.position.set(s * 0.16, -0.22, 0.05);
      shoe.castShadow = true;
      charGroup.add(shoe);

      if (state.shoes === "boots") {
        const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.12, 16), trimM);
        cuff.position.set(s * 0.16, -0.1, 0);
        charGroup.add(cuff);
      } else if (state.shoes === "sneakers") {
        const sole = new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.14, 6, 12), soleM);
        sole.rotation.x = Math.PI / 2;
        sole.scale.set(1.02, 1.02, 0.36);
        sole.position.set(s * 0.16, -0.295, 0.05);
        charGroup.add(sole);
      }
    }

    // --- ACCESSORIES ---
    if (state.extra === "bow") {
      const bowM = mat(0xff6fb5, 0.45);
      for (const s of [-1, 1]) {
        const loop = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 12), bowM);
        loop.position.set(s * 0.14, 1.88, 0.14);
        loop.scale.set(1.2, 0.8, 0.55);
        charGroup.add(loop);
      }
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 10), bowM);
      knot.position.set(0, 1.88, 0.17);
      charGroup.add(knot);
    } else if (state.extra === "beanie") {
      const beanM = mat(outfitHex, 0.82);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.57, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.5), beanM);
      dome.position.set(0, 1.44, 0);
      charGroup.add(dome);
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.08, 12, 26), trimM);
      cuff.position.set(0, 1.48, 0);
      cuff.rotation.x = Math.PI / 2;
      charGroup.add(cuff);
      const pom = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), trimM);
      pom.position.set(0, 2.04, 0);
      charGroup.add(pom);
    } else if (state.extra === "sunhat") {
      const strawM = mat(0xf6d899, 0.78);
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.88, 0.05, 32), strawM);
      brim.position.set(0, 1.72, 0);
      charGroup.add(brim);
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 0.28, 24), strawM);
      crown.position.set(0, 1.86, 0);
      charGroup.add(crown);
      const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(0.525, 0.525, 0.07, 24), outfitM);
      ribbon.position.set(0, 1.77, 0);
      charGroup.add(ribbon);
    } else if (state.extra === "glasses") {
      const frameM = mat(0xff79b8, 0.3, 0.2);
      for (const s of [-1, 1]) {
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.018, 10, 22), frameM);
        rim.position.set(s * 0.18, 1.33, 0.51);
        charGroup.add(rim);
      }
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.025, 0.025), frameM);
      bridge.position.set(0, 1.34, 0.51);
      charGroup.add(bridge);
    } else if (state.extra === "backpack") {
      const packM = mat(0xffb84d, 0.65);
      const pack = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.46, 0.24), packM);
      pack.position.set(0, 0.55, -0.36);
      pack.castShadow = true;
      charGroup.add(pack);
      const flap = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.08), outfitM);
      flap.position.set(0, 0.46, -0.49);
      charGroup.add(flap);
    }

    // --- 3D SQUISHY BUDDY STANDING NEXT TO CHARACTER ---
    if (state.buddy !== "none") {
      buddyGroup.position.set(0.82, -0.1, 0.12);
      if (state.buddy === "mochi") {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.24, 22, 18), mat(0xffb5d8, 0.5));
        b.scale.set(1.12, 0.85, 1.0);
        b.castShadow = true;
        buddyGroup.add(b);
      } else if (state.buddy === "kitty") {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.23, 22, 18), mat(0xffe0c6, 0.65));
        b.scale.set(1.08, 0.9, 0.95);
        b.castShadow = true;
        buddyGroup.add(b);
        for (const s of [-1, 1]) {
          const ear = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.14, 12), mat(0xffcfb0, 0.65));
          ear.position.set(s * 0.14, 0.2, 0);
          ear.rotation.z = -s * 0.35;
          buddyGroup.add(ear);
        }
      } else if (state.buddy === "dumpling") {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.24, 22, 18), mat(0xfff6e5, 0.7));
        b.scale.set(1.15, 0.82, 1.05);
        b.castShadow = true;
        buddyGroup.add(b);
        const top = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 12), mat(0xfff6e5, 0.7));
        top.position.set(0, 0.2, 0);
        buddyGroup.add(top);
      } else if (state.buddy === "noodle") {
        const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.16, 0.32, 20), mat(0xff8cb8, 0.55));
        cup.castShadow = true;
        buddyGroup.add(cup);
        const broth = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.04, 20), mat(0xffd97d, 0.4));
        broth.position.y = 0.15;
        buddyGroup.add(broth);
      }
      // Cute buddy eyes
      for (const s of [-1, 1]) {
        const be = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), darkM);
        be.position.set(s * 0.07, 0.02, 0.21);
        buddyGroup.add(be);
      }
    }
  }

  function renderUI() {
    tabsEl.textContent = "";
    for (const c of CATEGORIES) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "stab" + (c.id === activeCat ? " active" : "");
      btn.textContent = c.label;
      btn.addEventListener("click", () => {
        activeCat = c.id;
        renderUI();
      });
      tabsEl.appendChild(btn);
    }
    const randBtn = document.createElement("button");
    randBtn.type = "button";
    randBtn.className = "stab rand";
    randBtn.textContent = "🎲 Random";
    randBtn.addEventListener("click", () => {
      const pick = (a) => a[Math.floor(Math.random() * a.length)].id;
      state = {
        skin: pick(SKINS),
        hair: pick(HAIR_STYLES),
        hairColor: pick(HAIR_COLORS),
        face: pick(FACES),
        outfit: pick(OUTFITS),
        outfitColor: pick(OUTFIT_COLORS),
        bottoms: pick(BOTTOMS),
        shoes: pick(SHOES),
        extra: pick(EXTRAS),
        buddy: pick(BUDDIES),
      };
      saveState();
      rebuildCharacter();
      bounceVel = 3.2;
      playTapSound("mochi", 1.15);
      renderUI();
    });
    tabsEl.appendChild(randBtn);

    optsEl.textContent = "";
    const addColorDots = (arr, key) => {
      for (const it of arr) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "opt-dot" + (state[key] === it.id ? " active" : "");
        b.style.background = it.css;
        b.setAttribute("aria-label", it.name);
        b.addEventListener("click", () => {
          state[key] = it.id;
          saveState();
          rebuildCharacter();
          bounceVel = 2.0;
          playTapSound("pop", 1.08);
          renderUI();
        });
        optsEl.appendChild(b);
      }
    };
    const addChips = (arr, key) => {
      for (const it of arr) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "opt-chip" + (state[key] === it.id ? " active" : "");
        b.textContent = it.name;
        b.addEventListener("click", () => {
          state[key] = it.id;
          saveState();
          rebuildCharacter();
          bounceVel = 2.4;
          playTapSound("pop", 1.05);
          renderUI();
        });
        optsEl.appendChild(b);
      }
    };

    if (activeCat === "skin") addColorDots(SKINS, "skin");
    else if (activeCat === "hair") addChips(HAIR_STYLES, "hair");
    else if (activeCat === "hairColor") addColorDots(HAIR_COLORS, "hairColor");
    else if (activeCat === "face") addChips(FACES, "face");
    else if (activeCat === "outfit") addChips(OUTFITS, "outfit");
    else if (activeCat === "outfitColor") addColorDots(OUTFIT_COLORS, "outfitColor");
    else if (activeCat === "bottoms") addChips(BOTTOMS, "bottoms");
    else if (activeCat === "shoes") addChips(SHOES, "shoes");
    else if (activeCat === "extra") addChips(EXTRAS, "extra");
    else if (activeCat === "buddy") addChips(BUDDIES, "buddy");
  }

  function initScene() {
    if (renderer) return;
    scene = new THREE.Scene();

    const w = Math.max(100, host.clientWidth || 360);
    const h = Math.max(100, host.clientHeight || 420);
    view = new THREE.PerspectiveCamera(34, w / h, 0.1, 30);
    view.position.set(0, 1.05, 5.1);
    view.lookAt(0, 0.72, 0);

    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    host.appendChild(renderer.domElement);

    const hemi = new THREE.HemisphereLight(0xfff9ff, 0xdec2e8, 0.95);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff5e8, 1.3);
    key.position.set(2.5, 4.5, 3.5);
    key.castShadow = true;
    key.shadow.mapSize.set(512, 512);
    scene.add(key);

    const rim = new THREE.DirectionalLight(0xbde2ff, 0.65);
    rim.position.set(-2.8, 2.4, -2.5);
    scene.add(rim);

    rootGroup = new THREE.Group();
    scene.add(rootGroup);

    const ped = new THREE.Mesh(
      new THREE.CylinderGeometry(1.22, 1.32, 0.22, 48),
      new THREE.MeshStandardMaterial({ color: 0xffe4f5, roughness: 0.65 })
    );
    ped.position.y = -0.44;
    ped.receiveShadow = true;
    rootGroup.add(ped);

    const pedRim = new THREE.Mesh(
      new THREE.TorusGeometry(1.22, 0.04, 12, 48),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 })
    );
    pedRim.rotation.x = Math.PI / 2;
    pedRim.position.y = -0.34;
    rootGroup.add(pedRim);

    charGroup = new THREE.Group();
    rootGroup.add(charGroup);

    buddyGroup = new THREE.Group();
    rootGroup.add(buddyGroup);

    rebuildCharacter();
    renderUI();

    const el = renderer.domElement;
    el.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      try { el.setPointerCapture(e.pointerId); } catch (_) {}
      dragId = e.pointerId;
      dragLastX = e.clientX;
      dragDist = 0;
      const hint = document.getElementById("hint");
      if (hint) hint.classList.add("hide");
    });
    el.addEventListener("pointermove", (e) => {
      if (dragId !== e.pointerId) return;
      e.preventDefault();
      const dx = e.clientX - dragLastX;
      dragLastX = e.clientX;
      dragDist += Math.abs(dx);
      rotY += dx * 0.012;
      rotVel = dx * 0.25;
    });
    const end = (e) => {
      if (dragId !== e.pointerId) return;
      dragId = null;
      if (dragDist < 10) {
        bounceVel = 3.4;
        playTapSound("mochi", 1.12);
      }
    };
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
    el.addEventListener("lostpointercapture", end);
  }

  function resize() {
    if (!renderer || !view) return;
    const w = Math.max(100, host.clientWidth || 360);
    const h = Math.max(100, host.clientHeight || 420);
    view.aspect = w / h;
    view.position.z = w < h ? 5.55 : 4.85;
    view.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }

  function tick(now) {
    if (!active) { rafId = 0; return; }
    rafId = requestAnimationFrame(tick);
    const dt = Math.min(0.034, Math.max(0.001, (now - lastT) / 1000));
    lastT = now;
    idleT += dt;

    if (dragId === null) {
      rotY += rotVel * dt;
      rotVel *= Math.pow(0.05, dt);
    }
    bounceVel += (-bounceY * 95 - bounceVel * 8.5) * dt;
    bounceY += bounceVel * dt;
    if (bounceY < 0) { bounceY = 0; bounceVel = Math.abs(bounceVel) * 0.35; }

    rootGroup.rotation.y = rotY;
    const idleBob = Math.sin(idleT * 2.2) * 0.03;
    charGroup.position.y = idleBob + bounceY * 0.18;
    const squash = 1 + bounceVel * 0.025;
    const sc = Math.max(0.85, Math.min(1.18, squash));
    charGroup.scale.set(1 / Math.sqrt(sc), sc, 1 / Math.sqrt(sc));

    if (buddyGroup) {
      buddyGroup.position.y = -0.1 + Math.sin(idleT * 3.1 + 1.0) * 0.04 + bounceY * 0.22;
    }

    renderer.render(scene, view);
  }

  window.__avatar3d = {
    enter() {
      initScene();
      active = true;
      resize();
      lastT = performance.now();
      if (!rafId) rafId = requestAnimationFrame(tick);
    },
    leave() {
      active = false;
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    },
    resize,
    get state() { return { ...state }; },
    setPart(key, val) {
      if (key in state) {
        state[key] = val;
        saveState();
        rebuildCharacter();
        renderUI();
      }
    },
  };
}
