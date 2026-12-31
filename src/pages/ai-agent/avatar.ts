// The talking character: loads the .glb, then animates face, eyes, head and hair in code, so the file needs no clips.
// Loaded on demand (import('./avatar')): three.js only downloads when this page opens.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { zoneOf, type Zone } from './touch';

export type Mood = 'neutral' | 'happy' | 'sad' | 'angry' | 'surprised' | 'shy' | 'wink' | 'smug';
export type Activity = 'idle' | 'listening' | 'thinking';

export interface Avatar {
  setMood: (mood: Mood) => void;
  /** A passing expression on top of the mood */
  react: (mood: Mood) => void;
  setActivity: (activity: Activity) => void;
  /** Queues text for the mouth; `rate` is characters per second */
  speak: (text: string, rate?: number) => void;
  hush: () => void;
  dispose: () => void;
}

type Shapes = Record<string, number>;
const both = (name: string, v: number): Shapes => ({ [`Fac_Eye_L_${name}`]: v, [`Fac_Eye_R_${name}`]: v });
const corners = (name: string, v: number): Shapes => ({ [`Fac_Mth_L_${name}`]: v, [`Fac_Mth_R_${name}`]: v });

const MOODS: Record<Mood, Shapes> = {
  neutral: { ...corners('Up', 0.25) },
  happy: { ...both('Wink', 1), ...corners('Up', 1), ...corners('Out', 0.5), Fac_Ebr_Relax: 1 },
  sad: { ...both('Sad', 1), ...corners('Down', 0.9), Fac_Ebr_Sad: 1 },
  angry: { ...both('Angry', 1), ...corners('Down', 0.6), Fac_Ebr_Angry: 1 },
  surprised: { ...both('Open', 1), Fac_Mth_Oo: 0.9, Fac_Ebr_Sad: 0.35, Fac_Ebr_Relax: 1 },
  shy: { ...both('HalfClose', 0.8), ...corners('Up', 0.6), Fac_Ebr_Sad: 0.5 },
  smug: { ...both('HalfClose', 0.55), Fac_Mth_L_Up: 1, Fac_Mth_L_Out: 0.6, Fac_Ebr_Angry: 0.5 },
  // Her right eye: the fringe covers the left one
  wink: { Fac_Eye_R_Wink: 1, ...corners('Up', 1), Fac_Ebr_Relax: 0.6 }
};
// A closed smile fits a short reaction, not a whole paragraph: the eyes open again after this long
const EYES_SHUT_MS = 1600;
const REACTION_MS = 2200;
/** How far a finger strokes the head before it counts as a pat */
const PAT_PX = 60;

const VISEMES: Record<string, Shapes> = {
  a: { Fac_Mth_AaTalk: 0.9 }, e: { Fac_Mth_Ee: 0.75 }, i: { Fac_Mth_Ii: 0.8 }, y: { Fac_Mth_Ii: 0.8 },
  o: { Fac_Mth_Oo: 0.85 }, u: { Fac_Mth_Uu: 0.85 }
};
const MOUTH_SHAPES = ['Fac_Mth_AaTalk', 'Fac_Mth_Ee', 'Fac_Mth_Ii', 'Fac_Mth_Oo', 'Fac_Mth_Uu'];
const CLOSED_LIPS = /[mbp]/;

const damp = (from: number, to: number, speed: number, dt: number) => to + (from - to) * Math.exp(-speed * dt);
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** All joints of one strand share a name; both earrings move together */
const chainOf = (bone: string) => (/Earring/.test(bone) ? 'earring' : bone.replace(/_\d+$/, ''));
const spring = (s: { to: number; at: number; v: number }, stiff: number, drag: number, dt: number) => {
  s.v += ((s.to - s.at) * stiff - s.v * drag) * dt;
  s.at += s.v * dt;
};

/** Cel shading in three steps, like the game the model was made for */
const toonRamp = () => {
  const ramp = new THREE.DataTexture(new Uint8Array([188, 226, 255]), 3, 1, THREE.LuminanceFormat);
  ramp.minFilter = THREE.NearestFilter;
  ramp.magFilter = THREE.NearestFilter;
  ramp.needsUpdate = true;
  return ramp;
};

/** Ena's eyes and mouth are pieces of their own: no shading, no ink line */
const EYES = ['eyes', 'white', 'lash'];
const FACE = ['face', 'mouth', ...EYES];

/** Ink line: the same mesh again, inside out and slightly fatter */
const outlineOf = (mesh: any) => {
  const material = new THREE.MeshBasicMaterial({ color: 0x3a2a2c, side: THREE.BackSide });
  material.onBeforeCompile = (shader: any) => {
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += normalize(normal) * 0.0009;');
  };
  const line = new THREE.SkinnedMesh(mesh.geometry, material);
  line.bind(mesh.skeleton, mesh.bindMatrix);
  line.morphTargetInfluences = mesh.morphTargetInfluences;
  line.frustumCulled = false;
  return line;
};

/** Turns a bone around the character's own axes (x: nod, y: turn, z: tilt), whatever way its local axes point */
class Joint {
  bone: any;
  private rest: any;
  private restPosition: any;
  private toWorld: any;
  private toLocal: any;
  constructor(bone: any) {
    this.bone = bone;
    this.rest = bone.quaternion.clone();
    this.restPosition = bone.position.clone();
    this.toWorld = bone.parent.getWorldQuaternion(new THREE.Quaternion());
    this.toLocal = this.toWorld.clone().invert();
  }
  turn(x: number, y: number, z: number) {
    turnEuler.set(x, y, z);
    this.bone.quaternion.copy(this.toLocal).multiply(turnQuat.setFromEuler(turnEuler)).multiply(this.toWorld).multiply(this.rest);
  }
  move(x: number, y: number, z: number) {
    this.bone.position.copy(moveVec.set(x, y, z).applyQuaternion(this.toLocal)).add(this.restPosition);
  }
}
const turnEuler = new THREE.Euler();
const turnQuat = new THREE.Quaternion();
const moveVec = new THREE.Vector3();

export const createAvatar = async (canvas: HTMLCanvasElement, data: ArrayBuffer, onTouch: (zone: Zone) => void): Promise<Avatar> => {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const gltf: any = await new Promise((resolve, reject) => loader.parse(data, '', resolve, reject));
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  const scene = new THREE.Scene();
  scene.add(new THREE.AmbientLight(0xffffff, 0.3));
  const sun = new THREE.DirectionalLight(0xffffff, 0.75);
  sun.position.set(0.5, 1.2, 2);
  scene.add(sun, gltf.scene);
  gltf.scene.updateMatrixWorld(true);

  const ramp = toonRamp();
  const meshes: any[] = [];
  const joints = new Map<string, Joint>();
  gltf.scene.traverse((o: any) => {
    if (o.isSkinnedMesh) meshes.push(o);
    if (o.isBone) joints.set(o.name, new Joint(o));
  });
  const faces: any[] = [];
  const parts = new Map<any, string>();
  for (const mesh of meshes) {
    const { map, name, color } = mesh.material;
    parts.set(mesh, name);
    // This three.js reads packed weights as whole numbers when it raycasts a skinned mesh
    const packed = mesh.geometry.attributes.skinWeight;
    if (packed.normalized) {
      const most = packed.array instanceof Uint8Array ? 255 : 65535;
      mesh.geometry.setAttribute('skinWeight', new THREE.BufferAttribute(Float32Array.from(packed.array as ArrayLike<number>, (w) => w / most), 4));
    }
    mesh.material.dispose();
    // compress.mjs turns a one-colour texture into a plain colour
    if (map) map.anisotropy = 4;
    // Flat colour on the face: stepped shadows across a nose this small look like dirt
    mesh.material = FACE.includes(name)
      ? new THREE.MeshBasicMaterial({ map, color, side: THREE.DoubleSide, alphaTest: name === 'lash' ? 0.4 : 0 })
      : new THREE.MeshToonMaterial({ map, color, gradientMap: ramp, side: THREE.DoubleSide });
    mesh.frustumCulled = false;
    if (mesh.morphTargetInfluences) faces.push(mesh);
    if (name !== 'mouth' && !EYES.includes(name)) mesh.parent.add(outlineOf(mesh));
  }

  const joint = (name: string) => joints.get(name);
  const head = joint('Bip001_Head');
  const neck = joint('Bip001_Neck');
  const chest = joint('Bip001_Spine2');
  const waist = joint('Bip001_Spine1');
  // Loose parts swing by how far down their chain they sit
  const loose = [...joints].flatMap(([name, j]) => {
    const hair = /^Ctr_[BLRT]_Hair[A-C]?_0?(\d)/.exec(name);
    if (hair) return [{ j, chain: chainOf(name), give: 0.12 + Number(hair[1]) * 0.05, phase: j.bone.position.x * 9 + Number(hair[1]) * 0.6 }];
    if (/^Earrings_01|^Ctr_R_Earrings[AB]_01/.test(name)) return [{ j, chain: 'earring', give: 0.9, phase: 0 }];
    return [];
  });

  const camera = new THREE.PerspectiveCamera(20, 1, 0.1, 10);
  const frame = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Close on the face, wide enough for the hair, with the eyes a third of the way down
    const span = Math.max(0.5, 0.36 / camera.aspect);
    const middle = 1.52 - span * 0.14;
    camera.position.set(0, middle, span / 2 / Math.tan((camera.fov * Math.PI) / 360));
    camera.lookAt(0, middle, 0);
    camera.updateProjectionMatrix();
  };
  const resizer = new ResizeObserver(frame);
  resizer.observe(canvas);

  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  let mood: Mood = 'neutral';
  let moodAt = -Infinity;
  let activity: Activity = 'idle';
  const shapes: Shapes = {};
  const mouth: Shapes = {};

  // ---- eyes: blinking, small darts, following the pointer ----
  let nextBlink = 1.5;
  let blinkAt = -1;
  let nextDart = 0;
  const dart = { x: 0, y: 0 };
  const pointer = { x: 0, y: 0, at: -Infinity };
  const look = { x: 0, y: 0 };
  const gaze = { x: 0, y: 0 };
  const onPointer = (e: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    pointer.x = clamp((e.clientX - box.left - box.width / 2) / 500, -1, 1);
    pointer.y = clamp((e.clientY - box.top - box.height * 0.42) / 400, -1, 1);
    pointer.at = performance.now();
  };
  window.addEventListener('pointermove', onPointer, { passive: true });

  // ---- touch: finds the bone under the finger; hair follows a drag, a stroke over the head is a pat ----
  let nod = 0;
  let reaction: { mood: Mood; until: number } | null = null;
  const ray = new THREE.Raycaster();
  const pick = (e: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    ray.setFromCamera({ x: ((e.clientX - box.left) / box.width) * 2 - 1, y: 1 - ((e.clientY - box.top) / box.height) * 2 }, camera);
    const hit = ray.intersectObjects(meshes, false)[0];
    if (!hit) return null;
    const { skinIndex, skinWeight } = hit.object.geometry.attributes;
    const at = hit.face.a * 4;
    let main = 0;
    for (let k = 1; k < 4; k++) if (skinWeight.array[at + k] > skinWeight.array[at + main]) main = k;
    const bone = hit.object.skeleton.bones[skinIndex.array[at + main]].name;
    const part = parts.get(hit.object) || '';
    return { bone, side: Math.sign(hit.point.x), zone: zoneOf(part === 'mouth' ? 'face' : EYES.includes(part) ? 'eyes' : part, bone, hit.point) };
  };
  const held = { on: false, zone: 'clothes' as Zone, fromX: 0, lastX: 0, lastY: 0, stroked: 0 };
  // Springs: `pull` is the grabbed strand, `twist` the body turning away, `lean` the head going into the hand
  const pull = { chain: '', to: 0, at: 0, v: 0 };
  const twist = { to: 0, at: 0, v: 0 };
  const lean = { to: 0, at: 0 };
  const onDown = (e: PointerEvent) => {
    const hit = pick(e);
    if (!hit) return;
    Object.assign(held, { on: true, zone: hit.zone, fromX: e.clientX, lastX: e.clientX, lastY: e.clientY, stroked: 0 });
    canvas.setPointerCapture(e.pointerId);
    pull.chain = chainOf(hit.bone);
    if (hit.zone === 'earring') pull.v = 9 * (hit.side || 1);
    else if (hit.zone === 'head') nod = 1;
    else if (hit.zone !== 'hair') twist.v = -1.6 * (hit.side || 1);
    onTouch(hit.zone);
  };
  const onDrag = (e: PointerEvent) => {
    if (!held.on) return;
    const width = canvas.clientWidth;
    if (held.zone === 'hair' || held.zone === 'earring') pull.to = clamp(((e.clientX - held.fromX) / width) * 3, -1, 1);
    if (held.zone === 'sleeve' || held.zone === 'clothes') twist.to = clamp(((e.clientX - held.fromX) / width) * 0.4, -0.12, 0.12);
    if (held.zone === 'head') {
      const box = canvas.getBoundingClientRect();
      lean.to = clamp(((e.clientX - box.left) / box.width - 0.5) * -0.6, -0.14, 0.14);
      const before = held.stroked;
      held.stroked += Math.hypot(e.clientX - held.lastX, e.clientY - held.lastY);
      if (before < PAT_PX && held.stroked >= PAT_PX) onTouch('pat');
      // Eyes stay shut for as long as the hand keeps moving
      if (held.stroked >= PAT_PX) { reaction = { mood: 'happy', until: performance.now() + REACTION_MS }; moodAt = performance.now(); }
    }
    held.lastX = e.clientX;
    held.lastY = e.clientY;
  };
  const onUp = () => { held.on = false; pull.to = 0; twist.to = 0; lean.to = 0; };
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onDrag);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);

  // ---- mouth ----
  let queue = '';
  let charsPerSecond = 15;
  let carry = 0;
  let viseme: Shapes = {};
  let talking = 0;
  const step = (dt: number) => {
    if (!queue) { viseme = {}; talking = damp(talking, 0, 4, dt); return; }
    talking = damp(talking, 1, 8, dt);
    // Text can arrive faster than anyone talks: hurry up instead of moving the mouth long after the reply is done
    carry += dt * charsPerSecond * clamp(queue.length / 120, 1, 6);
    const count = Math.floor(carry);
    if (!count) return;
    carry -= count;
    const said = queue.slice(0, count);
    queue = queue.slice(count);
    const vowel = [...said].reverse().find((c) => VISEMES[c]);
    if (vowel) viseme = VISEMES[vowel];
    else if (CLOSED_LIPS.test(said) || /[\s.,!?;:\n]/.test(said)) viseme = {};
  };

  const target: Shapes = {};
  const animate = (t: number, dt: number) => {
    const now = performance.now();
    const still = calm.matches ? 0.25 : 1;
    step(dt);
    if (reaction && now > reaction.until) reaction = null;
    const face = reaction?.mood ?? mood;
    spring(pull, 130, 7, dt);
    spring(twist, 90, 9, dt);
    lean.at = damp(lean.at, lean.to, 6, dt);

    // Face
    for (const k of Object.keys(target)) target[k] = 0;
    Object.assign(target, MOODS[face]);
    if ((face === 'happy' || face === 'wink') && now - moodAt > EYES_SHUT_MS) {
      target.Fac_Eye_L_Wink = 0;
      target.Fac_Eye_R_Wink = 0;
    }
    if (activity === 'thinking' && !queue) { target.Fac_Ebr_Relax = 0.8; target.Fac_Mth_R_Out = 0.4; }
    // Open vowels and a wide smile fight over the same lips
    if (talking > 0.3) for (const k in target) if (k.startsWith('Fac_Mth_')) target[k] *= 0.45;
    for (const k in target) shapes[k] = damp(shapes[k] || 0, target[k], 9, dt);
    for (const k of MOUTH_SHAPES) mouth[k] = damp(mouth[k] || 0, viseme[k] || 0, 22, dt);

    // Blink: down fast, up slower, now and then twice
    if (t > nextBlink) {
      const again = t - blinkAt > 1 && Math.random() < 0.18;
      blinkAt = t;
      nextBlink = t + (again ? 0.32 : 2 + Math.random() * 3.5);
    }
    const since = t - blinkAt;
    const blink = blinkAt < 0 ? 0 : since < 0.07 ? since / 0.07 : clamp(1 - (since - 0.1) / 0.13, 0, 1);

    for (const mesh of faces) {
      const index = mesh.morphTargetDictionary;
      const weights = mesh.morphTargetInfluences;
      for (const name in index) weights[index[name]] = clamp((shapes[name] || 0) + (mouth[name] || 0), 0, 1);
      for (const side of ['L', 'R']) {
        // Ena's mouth is a mesh of its own, without lids
        if (!(`Fac_Eye_${side}_Close` in index)) continue;
        const shut = Math.max(weights[index[`Fac_Eye_${side}_Wink`]], 0);
        const lid = blink * (1 - shut);
        // Lids already lowered by a mood must not travel twice the distance
        for (const other of ['Open', 'Angry', 'Sad', 'HalfClose']) weights[index[`Fac_Eye_${side}_${other}`]] *= 1 - Math.max(lid, shut);
        weights[index[`Fac_Eye_${side}_Close`]] = lid;
      }
    }

    // Where to look
    if (t > nextDart) {
      nextDart = t + 0.8 + Math.random() * 2.4;
      dart.x = (Math.random() - 0.5) * 0.35;
      dart.y = (Math.random() - 0.5) * 0.2;
    }
    let x = dart.x * 0.4;
    let y = dart.y * 0.4;
    if (activity === 'thinking' && !queue) { x = 0.45 + dart.x; y = -0.55 + dart.y; }
    else if (now - pointer.at < 4000) { x += pointer.x; y += pointer.y; }
    gaze.x = damp(gaze.x, x, 14, dt);
    gaze.y = damp(gaze.y, y, 14, dt);
    const lastX = look.x;
    const lastY = look.y;
    look.x = damp(look.x, x, 4, dt);
    look.y = damp(look.y, y, 4, dt);
    nod = damp(nod, 0, 3, dt);

    // Body
    const breath = Math.sin(t * 1.7) * still;
    const sway = Math.sin(t * 0.55) * still;
    const beat = talking * still;
    const tilt = (face === 'shy' ? 0.1 : 0) + lean.at + (activity === 'listening' ? 0.07 : 0) + sway * 0.015 + Math.sin(t * 2.3) * 0.025 * beat;
    shapes.tilt = damp(shapes.tilt || 0, tilt, 4, dt);
    const droop = damp(shapes.droop || 0, face === 'sad' ? 0.12 : 0, 3, dt);
    shapes.droop = droop;
    waist?.turn(0, sway * 0.02 + twist.at * 0.6, sway * 0.012);
    chest?.turn(breath * 0.012, look.x * 0.06 + twist.at, 0);
    const pitch = look.y * 0.16 + droop + Math.sin(t * 3.1) * 0.03 * beat + Math.sin(nod * Math.PI) * 0.1;
    neck?.turn(pitch * 0.4, look.x * 0.14, shapes.tilt * 0.4);
    head?.turn(pitch * 0.6, look.x * 0.24, shapes.tilt * 0.6);
    joint('UpperArm_L')?.turn(0, 0, -0.32 - breath * 0.008);
    joint('UpperArm_R')?.turn(0, 0, 0.32 + breath * 0.008);
    joint('Eye_Extra_L')?.move(gaze.x * 0.0035, -gaze.y * 0.0022, 0);
    joint('Eye_Extra_R')?.move(gaze.x * 0.0035, -gaze.y * 0.0022, 0);

    // Hair and earrings lag behind the head, then settle
    if (dt > 0) {
      swing.vz += ((look.x - lastX) / dt) * 0.5 * dt * 9 - swing.z * 60 * dt;
      swing.vx += (-(look.y - lastY) / dt) * 0.3 * dt * 9 - swing.x * 60 * dt;
      swing.vz *= Math.exp(-5 * dt);
      swing.vx *= Math.exp(-5 * dt);
      swing.z = clamp(swing.z + swing.vz * dt, -0.6, 0.6);
      swing.x = clamp(swing.x + swing.vx * dt, -0.6, 0.6);
    }
    for (const { j, chain, give, phase } of loose) {
      const wind = Math.sin(t * 1.2 + phase) * 0.05 * still;
      j.turn((swing.x + wind * 0.5) * give, 0, (-swing.z + wind + pull.at * (chain === pull.chain ? 1.6 : 0.2)) * give);
    }
  };
  const swing = { x: 0, z: 0, vx: 0, vz: 0 };

  let raf = 0;
  let last = performance.now();
  const start = last;
  const tick = (now: number) => {
    raf = requestAnimationFrame(tick);
    // A hidden tab resumes with one huge step, which would throw the hair around
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    animate((now - start) / 1000, dt);
    renderer.render(scene, camera);
  };
  frame();
  raf = requestAnimationFrame(tick);

  return {
    setMood: (next) => {
      reaction = null;
      if (next === mood) return;
      mood = next;
      moodAt = performance.now();
      nod = 1;
    },
    react: (next) => { moodAt = performance.now(); reaction = { mood: next, until: moodAt + REACTION_MS }; },
    setActivity: (next) => { activity = next; },
    speak: (text, rate = 15) => {
      charsPerSecond = rate;
      // Vietnamese vowels keep their mouth shape without the accents
      queue += text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    },
    hush: () => { queue = ''; },
    dispose: () => {
      cancelAnimationFrame(raf);
      resizer.disconnect();
      window.removeEventListener('pointermove', onPointer);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onDrag);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      scene.traverse((o: any) => {
        if (!o.isMesh) return;
        o.geometry.dispose();
        o.material.map?.dispose();
        o.material.dispose();
      });
      ramp.dispose();
      renderer.dispose();
    }
  };
};
