/**
 * Interior de uma estação: corredor com portas de correr, tapete ao centro e
 * equipamento próprio da fase. Cena independente, desenhada pelo mesmo renderer.
 * Sala: X ±4,5 · Y 0–4 · Z de 4 (portas) a -11 (fundo).
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { PALETTE } from './config.js?v=7';
import { FONT, canvasTexture } from './materials.js?v=7';
import { INTERIORS } from './data/interiors.js?v=7';

const LIME = 0xd6e97c;
const DARK = 0x13211d;
const PHOTO_URL = new URL('../../../assets/hero-equipa.jpg', import.meta.url).href;
const ROOM = { half: 4.5, height: 4, front: 4, back: -11 };
const SCREEN_RATIO = 1.58;
const { smoothstep } = THREE.MathUtils;

/** Números pseudo-aleatórios repetíveis. */
function seeded(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function floorTexture() {
  const random = seeded(7);
  const texture = canvasTexture(512, 512, (ctx, w) => {
    const cell = w / 4;
    for (let x = 0; x < 4; x++) {
      for (let y = 0; y < 4; y++) {
        const v = 150 + random() * 26;
        ctx.fillStyle = `rgb(${v * 0.94},${v},${v * 0.97})`;
        ctx.fillRect(x * cell, y * cell, cell, cell);
      }
    }
    for (let i = 0; i < 5000; i++) {
      ctx.fillStyle = `rgba(0,0,0,${random() * 0.08})`;
      ctx.fillRect(random() * w, random() * w, 2, 2);
    }
    ctx.strokeStyle = 'rgba(16,34,29,0.75)';
    ctx.lineWidth = 3;
    for (let i = 0; i <= 4; i++) {
      ctx.strokeRect(i * cell, -4, 0.1, w + 8);
      ctx.strokeRect(-4, i * cell, w + 8, 0.1);
    }
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2.5, 5);
  return texture;
}

/** Ecrã com gráfico simples: barras, linha ou lista. */
function dataScreen(kind, seed) {
  const random = seeded(seed * 97 + 11);
  return canvasTexture(384, 240, (ctx, w, h) => {
    ctx.fillStyle = '#0c1c18';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#d6e97c';
    ctx.fillRect(22, 22, 70, 8);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(22, 40, 130, 5);
    if (kind === 0) {
      for (let i = 0; i < 9; i++) {
        const v = 30 + random() * 110;
        ctx.fillStyle = i === 6 ? '#d6e97c' : '#1f7fe0';
        ctx.fillRect(24 + i * 38, h - 22 - v, 24, v);
      }
    } else if (kind === 1) {
      ctx.strokeStyle = '#3aa0ff';
      ctx.lineWidth = 5;
      ctx.beginPath();
      for (let i = 0; i <= 10; i++) ctx.lineTo(24 + i * 34, h - 40 - i * 10 - random() * 34);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 4; i++) ctx.strokeRect(24, 70 + i * 40, w - 48, 0.1);
    } else {
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = i < 3 ? '#d6e97c' : 'rgba(255,255,255,0.25)';
        ctx.beginPath();
        ctx.arc(34, 78 + i * 32, 7, 0, 7);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.fillRect(54, 74 + i * 32, 130 + random() * 150, 8);
      }
    }
  });
}

/** @param {{id:string, order:number, shortName:string}} stage */
export function createStationInterior(stage, { environment, textures, anisotropy, reducedMotion = false }) {
  const info = INTERIORS[stage.id];
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0d1a17);
  scene.fog = new THREE.Fog(0x0d1a17, 9, 26);
  scene.environment = environment;
  scene.environmentIntensity = 0.48;

  const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 60);
  const animated = [];
  const owned = new Set();
  const own = (resource) => {
    owned.add(resource);
    return resource;
  };
  const std = (color, roughness = 0.7, metalness = 0, extra = {}) => own(new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra }));
  const lit = (color, gain = 1) => {
    const material = own(new THREE.MeshBasicMaterial({ color }));
    material.color.multiplyScalar(gain);
    return material;
  };
  const floorMap = own(floorTexture());
  floorMap.anisotropy = anisotropy;
  const M = {
    wall: std(0x4b665e, 0.82),
    rib: std(0x344a43, 0.7),
    ceiling: std(0x2b3f39, 0.9),
    floor: std(0xb9c6c1, 0.42, 0.05, { map: floorMap }),
    white: std(0xe8ece9, 0.5),
    metal: std(0xa7b3b4, 0.34, 0.7),
    dark: std(DARK, 0.5, 0.3),
    slate: std(0x4f6180, 0.36, 0.3),
    wood: std(0xb98d5d, 0.6),
    glass: std(0xbfe0e6, 0.08, 0, { transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }),
    lamp: lit(0xfff3dc, 1.6),
    blue: lit(PALETTE.accent, 1.3),
    lime: lit(LIME, 1.05),
  };
  const cube = own(new THREE.BoxGeometry(1, 1, 1));

  const box = (w, h, d, material, x, y, z, parent = scene) => {
    const mesh = new THREE.Mesh(cube, material);
    mesh.scale.set(w, h, d);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  /** Repetição barata: cada item é [x, y, z, w, h, d]. */
  const many = (items, material, parent = scene) => {
    const mesh = new THREE.InstancedMesh(cube, material, items.length);
    const matrix = new THREE.Matrix4();
    items.forEach(([x, y, z, w, h, d], i) => {
      matrix.makeScale(w, h, d).setPosition(x, y, z);
      mesh.setMatrixAt(i, matrix);
    });
    own(mesh);
    parent.add(mesh);
    return mesh;
  };
  const flat = own(new THREE.PlaneGeometry(1, 1));
  const picture = (map, w, h, x, y, z, rotation = 0, parent = scene) => {
    const mesh = new THREE.Mesh(flat, own(new THREE.MeshBasicMaterial({ map: own(map) })));
    mesh.scale.set(w, h, 1);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotation;
    parent.add(mesh);
    return mesh;
  };
  const glow = (color, opacity, size, x, y, z) => {
    const mesh = new THREE.Mesh(flat, own(new THREE.MeshBasicMaterial({
      map: textures.glow, color, opacity, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    })));
    mesh.scale.set(size[0], size[1], 1);
    mesh.position.set(x, y, z);
    mesh.rotation.x = -Math.PI / 2;
    scene.add(mesh);
    return mesh;
  };
  const shade = (w, d, x, z) => {
    const mesh = new THREE.Mesh(flat, own(new THREE.MeshBasicMaterial({
      map: textures.shadow, transparent: true, opacity: 0.55, depthWrite: false,
    })));
    mesh.scale.set(w, d, 1);
    mesh.position.set(x, 0.006, z);
    mesh.rotation.x = -Math.PI / 2;
    scene.add(mesh);
  };

  /* ---------------- Sala ---------------- */

  const { half, height, front, back } = ROOM;
  const length = front - back;
  const middle = (front + back) / 2;
  const floor = new THREE.Mesh(flat, M.floor);
  floor.rotation.x = -Math.PI / 2;
  floor.scale.set(half * 2, length + 8, 1);
  floor.position.set(0, 0, middle + 4);
  scene.add(floor);
  box(half * 2, 0.1, length, M.ceiling, 0, height + 0.05, middle);
  box(0.1, height, length, M.wall, -half - 0.05, height / 2, middle);
  box(0.1, height, length, M.wall, half + 0.05, height / 2, middle);
  box(half * 2, height, 0.1, M.wall, 0, height / 2, back - 0.05);

  const bays = [];
  for (let z = front - 1; z > back; z -= 2) bays.push(z);
  many(bays.flatMap((z) => [
    [-half + 0.08, height / 2, z, 0.16, height, 0.22],
    [half - 0.08, height / 2, z, 0.16, height, 0.22],
    [0, height - 0.14, z, half * 2, 0.28, 0.16],
  ]), M.rib);
  many(bays.flatMap((z) => [-1.5, 1.5].map((x) => [x, height - 0.34, z - 1, 0.2, 0.05, 1.5])), M.lamp);
  many([[-half + 0.04, 0.14, middle, 0.04, 0.035, length], [half - 0.04, 0.14, middle, 0.04, 0.035, length]], M.blue);

  scene.add(new THREE.HemisphereLight(0xeaf6f0, 0x1c332d, 0.75));
  for (const z of [1.2, -3.2, -7.8]) {
    const light = new THREE.PointLight(0xffefd6, 26, 13, 1.8);
    light.position.set(0, height - 0.7, z);
    scene.add(light);
    glow(0xffe9c4, 0.13, [5.5, 4.4], 0, 0.012, z);
  }

  /* ---------------- Portas ---------------- */

  const opening = 1.9;
  const doorHeight = 3;
  for (const side of [-1, 1]) {
    box(8, height + 2, 0.2, M.wall, side * (opening + 4), height / 2 + 0.6, front + 0.1);
    box(0.14, doorHeight, 0.34, M.metal, side * opening, doorHeight / 2, front + 0.08);
    box(0.05, doorHeight - 0.5, 0.04, M.blue, side * (opening + 0.16), doorHeight / 2, front + 0.22);
  }
  box(opening * 2, height - doorHeight + 2, 0.2, M.wall, 0, doorHeight + (height - doorHeight + 2) / 2, front + 0.1);
  box(opening * 2 + 0.14, 0.14, 0.34, M.metal, 0, doorHeight, front + 0.08);
  const sign = canvasTexture(1024, 160, (ctx, w, h) => {
    ctx.fillStyle = '#2b423b';
    ctx.fillRect(0, 0, w, h);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.font = `600 76px ${FONT}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`0${stage.order}  ${stage.shortName}`, w / 2, h / 2);
  });
  picture(sign, 2.6, 0.406, 0, doorHeight + 0.42, front + 0.215);
  const doors = [-1, 1].map((side) => {
    const door = new THREE.Group();
    const w = opening;
    box(w, 0.16, 0.07, M.metal, 0, 0.08, 0, door);
    box(w, 0.16, 0.07, M.metal, 0, doorHeight - 0.15, 0, door);
    for (const x of [-w / 2 + 0.05, 0, w / 2 - 0.05]) box(0.1, doorHeight - 0.1, 0.07, M.metal, x, doorHeight / 2, 0, door);
    box(w - 0.1, doorHeight - 0.2, 0.02, std(0x14302a, 0.12, 0.2, { transparent: true, opacity: 0.78 }), 0, doorHeight / 2, 0, door);
    box(0.04, 0.6, 0.12, M.lime, -side * (w / 2 - 0.14), 1.4, 0.02, door);
    door.position.set((side * w) / 2, 0, front - 0.06);
    door.userData.side = side;
    scene.add(door);
    return door;
  });

  /* ---------------- Tapete e caixas ---------------- */

  const beltFrom = -0.6;
  const beltLength = beltFrom - back;
  const beltMap = own(textures.slats.clone());
  beltMap.wrapS = beltMap.wrapT = THREE.RepeatWrapping;
  shade(2.4, beltLength + 1.6, 0, (beltFrom + back) / 2);
  box(1.04, 0.16, beltLength, M.metal, 0, 0.5, (beltFrom + back) / 2);
  many([-0.56, 0.56].map((x) => [x, 0.56, (beltFrom + back) / 2, 0.08, 0.2, beltLength]), M.white);
  many([-0.605, 0.605].map((x) => [x, 0.56, (beltFrom + back) / 2, 0.012, 0.04, beltLength]), M.blue);
  const legs = [];
  for (let z = beltFrom - 0.5; z > back; z -= 2) for (const x of [-0.46, 0.46]) legs.push([x, 0.22, z, 0.09, 0.44, 0.09]);
  many(legs, M.dark);
  // ripas do tapete: instâncias que avançam e recomeçam
  const slat = 0.3;
  const slats = many(Array.from({ length: Math.floor(beltLength / slat) }, (_, i) => [0, 0.59, beltFrom - i * slat - slat / 2, 0.98, 0.03, slat - 0.035]), std(0x8b9aa0, 0.5, 0.25));
  animated.push((time) => { slats.position.z = -((time * 0.55) % slat); });
  // saída ao fundo
  box(1.7, 1.5, 0.06, M.dark, 0, 0.75, back + 0.04);
  many([[0, 1.53, back + 0.08, 1.8, 0.06, 0.08], [-0.88, 0.76, back + 0.08, 0.06, 1.5, 0.08], [0.88, 0.76, back + 0.08, 0.06, 1.5, 0.08]], M.blue);

  const parcel = own(new RoundedBoxGeometry(0.62, 0.5, 0.62, 3, 0.07));
  const parcels = Array.from({ length: 4 }, (_, i) => {
    const group = new THREE.Group();
    group.add(new THREE.Mesh(parcel, M.slate));
    box(0.635, 0.045, 0.635, i % 2 ? M.lime : M.blue, 0, 0.03, 0, group);
    box(0.4, 0.012, 0.4, M.white, 0, 0.25, 0, group);
    scene.add(group);
    return group;
  });
  animated.push((time) => {
    const span = beltLength - 0.5;
    parcels.forEach((group, i) => {
      const s = (time * 0.55 + (i * span) / parcels.length) % span;
      group.position.set(0, 0.86, beltFrom - 0.35 - s);
      group.scale.setScalar(smoothstep(s, 0, 0.35) || 0.001);
    });
  });

  /* ---------------- Ecrã com a equipa ---------------- */

  const screenW = 3.5;
  const screenH = screenW / SCREEN_RATIO;
  box(screenW + 0.14, screenH + 0.14, 0.08, M.dark, 0, 2.5 + 0.2, back + 0.1);
  const photo = new THREE.TextureLoader().load(PHOTO_URL);
  photo.colorSpace = THREE.SRGBColorSpace;
  photo.anisotropy = anisotropy;
  const [cropX, cropY, cropW] = info.photo;
  const cropH = cropW / SCREEN_RATIO;
  photo.repeat.set(cropW / 670, cropH / 818);
  photo.offset.set(cropX / 670, 1 - (cropY + cropH) / 818);
  picture(photo, screenW, screenH, 0, 2.7, back + 0.15).material.fog = false;

  /* ---------------- Equipamento de cada fase ---------------- */

  const screens = (x, y, z, side, seed, parent) => picture(dataScreen(seed % 3, seed), 1.15, 0.72, x, y, z, -side * Math.PI / 2, parent);

  /** Bancada encostada à parede, com ecrã por cima. */
  const bench = (side, z, seed) => {
    const x = side * 3.75;
    shade(2.2, 2.8, x, z);
    box(1.1, 0.06, 1.9, M.wood, x, 0.92, z);
    many([-0.85, 0.85].flatMap((dz) => [-0.45, 0.45].map((dx) => [x + dx, 0.45, z + dz, 0.06, 0.9, 0.06])), M.dark);
    box(0.05, 0.82, 1.25, M.dark, side * 4.2, 1.62, z);
    screens(side * 4.165, 1.62, z, side, seed);
    box(0.32, 0.03, 0.62, M.white, x - side * 0.15, 0.965, z);
  };

  const builders = {
    submissao() {
      const random = seeded(21);
      const colors = [0x5d6f88, 0xe4e8e5, 0xc3a27c, 0x4f857a, 0xd9e59d];
      const frames = [];
      const items = [];
      for (const side of [-1, 1]) {
        for (let k = 0; k < 4; k++) {
          const z = -2.9 - k * 2;
          const x = side * 3.75;
          shade(2, 2.6, x, z);
          for (const dz of [-0.9, 0.9]) for (const dx of [-0.4, 0.4]) frames.push([x + dx, 1.45, z + dz, 0.05, 2.9, 0.05]);
          for (let level = 0; level < 4; level++) {
            const y = 0.3 + level * 0.75;
            frames.push([x, y, z, 0.9, 0.04, 1.85]);
            for (let n = 0; n < 4; n++) {
              if (random() < 0.14) continue;
              const h = 0.28 + random() * 0.22;
              items.push([x - side * 0.05, y + h / 2 + 0.02, z - 0.66 + n * 0.44, 0.6, h, 0.36]);
            }
          }
        }
      }
      many(frames, M.metal);
      const stored = many(items, std(0xffffff, 0.55));
      const color = new THREE.Color();
      items.forEach((_, i) => stored.setColorAt(i, color.set(colors[Math.floor(random() * colors.length)])));
      many(items.map(([x, y, z]) => [x - Math.sign(x) * 0.31, y, z, 0.012, 0.035, 0.16]), M.lime);
      // quiosques de registo
      for (const [x, z, seed] of [[2.35, -2.1, 2], [-2.35, -2.1, 5]]) {
        const kiosk = new THREE.Group();
        kiosk.position.set(x, 0, z);
        kiosk.rotation.y = -Math.sign(x) * 0.5;
        box(0.5, 0.05, 0.5, M.dark, 0, 0.03, 0, kiosk);
        box(0.14, 1.1, 0.12, M.white, 0, 0.55, 0, kiosk);
        const head = new THREE.Group();
        head.position.set(0, 1.3, 0.04);
        head.rotation.x = -0.35;
        box(1, 0.66, 0.06, M.white, 0, 0, 0, head);
        picture(dataScreen(2, seed), 0.9, 0.56, 0, 0, 0.035, 0, head);
        kiosk.add(head);
        scene.add(kiosk);
        shade(1.4, 1.4, x, z);
      }
    },

    avaliacao() {
      const ring = own(new THREE.TorusGeometry(1.12, 0.09, 12, 48));
      const inner = own(new THREE.TorusGeometry(1.02, 0.025, 8, 48));
      const beamMaterial = own(new THREE.MeshBasicMaterial({
        color: 0x4db4ff, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      }));
      for (const [i, z] of [-2.6, -5.2, -7.8].entries()) {
        const group = new THREE.Group();
        group.position.set(0, 1.05, z);
        group.add(new THREE.Mesh(ring, M.white), new THREE.Mesh(inner, i === 1 ? M.lime : M.blue));
        const beam = new THREE.Mesh(flat, beamMaterial);
        beam.scale.set(1.9, 0.05, 1);
        group.add(beam);
        scene.add(group);
        animated.push((time) => {
          beam.position.y = Math.sin(time * 1.5 + i * 1.3) * 0.5 + 0.1;
          beam.scale.y = 0.22;
        });
      }
      [-1.6, -4.4, -7.2].forEach((z, i) => {
        bench(-1, z, i * 2 + 1);
        bench(1, z, i * 2 + 2);
      });
      // cadeiras dos avaliadores
      const seats = [];
      for (const side of [-1, 1]) for (const z of [-1.6, -4.4, -7.2]) seats.push([side * 2.75, 0.5, z, 0.5, 0.08, 0.5], [side * 2.53, 0.86, z, 0.06, 0.6, 0.46], [side * 2.75, 0.24, z, 0.07, 0.48, 0.07]);
      many(seats, M.dark);
    },

    desenvolvimento() {
      const joint = own(new THREE.CylinderGeometry(0.17, 0.17, 0.34, 24).rotateZ(Math.PI / 2));
      const base = own(new THREE.CylinderGeometry(0.34, 0.42, 0.5, 32));
      [[-1.65, -2.4], [1.65, -4], [-1.65, -5.8], [1.65, -7.4]].forEach(([x, z], i) => {
        const side = Math.sign(x);
        const arm = new THREE.Group();
        arm.position.set(x, 0, z);
        const foot = new THREE.Mesh(base, M.dark);
        foot.position.y = 0.25;
        arm.add(foot);
        const turn = new THREE.Group();
        turn.position.y = 0.6;
        const lower = new THREE.Group();
        lower.add(new THREE.Mesh(joint, M.blue));
        box(0.2, 1.05, 0.22, M.white, 0, 0.55, 0, lower);
        const upper = new THREE.Group();
        upper.position.y = 1.1;
        upper.add(new THREE.Mesh(joint, M.dark));
        box(0.16, 0.95, 0.17, M.white, 0, 0.48, 0, upper);
        box(0.06, 0.24, 0.06, M.metal, 0, 1.05, 0, upper);
        box(0.26, 0.05, 0.1, M.lime, 0, 0.94, 0, upper);
        lower.add(upper);
        turn.add(lower);
        arm.add(turn);
        scene.add(arm);
        shade(1.8, 1.8, x, z);
        animated.push((time) => {
          const t = time * 0.8 + i * 1.7;
          turn.rotation.y = Math.sin(t * 0.7) * 0.45;
          lower.rotation.z = side * (0.18 + Math.sin(t) * 0.14);
          upper.rotation.z = side * (1.85 + Math.sin(t * 1.3 + 1) * 0.22);
        });
      });
      [-1, -3.6, -6.2, -8.8].forEach((z, i) => {
        bench(-1, z, i + 3);
        bench(1, z, i + 8);
        // peças em cima da bancada
        const x = i % 2 ? 3.6 : -3.6;
        many([[x, 1.06, z + 0.6, 0.3, 0.2, 0.3], [x, 1.02, z - 0.62, 0.22, 0.12, 0.34], [x, 1.22, z + 0.6, 0.16, 0.14, 0.16]], M.slate);
      });
    },

    validacao() {
      const tube = own(new THREE.CylinderGeometry(0.85, 0.85, 2.1, 48, 1, true));
      const disc = own(new THREE.CylinderGeometry(0.95, 1, 0.34, 48));
      const cap = own(new THREE.CylinderGeometry(0.95, 0.95, 0.14, 48));
      const hoop = own(new THREE.TorusGeometry(0.87, 0.02, 8, 64).rotateX(Math.PI / 2));
      const wheel = own(new THREE.CylinderGeometry(0.15, 0.15, 0.08, 24).rotateZ(Math.PI / 2));
      [-1.6, -4.4, -7.2].forEach((z, i) => [-1, 1].forEach((side) => {
        const x = side * 2.75;
        const cell = new THREE.Group();
        cell.position.set(x, 0, z);
        const bottom = new THREE.Mesh(disc, M.white);
        bottom.position.y = 0.17;
        const top = new THREE.Mesh(cap, M.white);
        top.position.y = 2.5;
        const glass = new THREE.Mesh(tube, M.glass);
        glass.position.y = 1.39;
        const scan = new THREE.Mesh(hoop, (i + (side > 0 ? 1 : 0)) % 2 ? M.blue : M.lime);
        cell.add(bottom, top, glass, scan);
        // protótipo: pequeno robô com rodas
        const robot = new THREE.Group();
        robot.position.y = 0.95;
        box(0.62, 0.1, 0.44, M.metal, 0, 0, 0, robot);
        box(0.36, 0.24, 0.3, side > 0 ? M.slate : M.white, 0, 0.18, 0, robot);
        box(0.12, 0.12, 0.12, M.dark, 0, 0.36, 0.05, robot);
        box(0.08, 0.04, 0.02, M.lime, 0, 0.37, 0.12, robot);
        for (const dx of [-0.36, 0.36]) {
          for (const dz of [-0.15, 0.15]) {
            const w = new THREE.Mesh(wheel, M.dark);
            w.position.set(dx, -0.06, dz);
            robot.add(w);
          }
        }
        box(0.1, 0.42, 0.1, M.metal, 0, 0.55, 0, cell);
        cell.add(robot);
        scene.add(cell);
        shade(3, 3, x, z);
        animated.push((time) => {
          robot.rotation.y = time * 0.5 * side + i;
          scan.position.y = 1.4 + Math.sin(time * 0.9 + i + side) * 0.85;
        });
        screens(side * 4.42, 2.2, z - 1.4, side, i * 2 + (side > 0 ? 2 : 1));
      }));
    },

    implementacao() {
      const random = seeded(5);
      const racks = [];
      const units = [];
      const leds = [];
      for (const side of [-1, 1]) {
        for (let k = 0; k < 7; k++) {
          const z = -2.6 - k * 1.18;
          racks.push([side * 3.85, 1.35, z, 1.2, 2.7, 1.08]);
          for (let u = 0; u < 9; u++) {
            const y = 0.3 + u * 0.27;
            units.push([side * 3.245, y, z, 0.02, 0.21, 0.92]);
            for (let n = 0; n < 6; n++) leds.push([side * 3.23, y + (random() - 0.5) * 0.08, z - 0.38 + n * 0.14, 0.012, 0.03, 0.05]);
          }
        }
        shade(2.4, 10, side * 3.6, -6.2);
      }
      many(racks, M.dark);
      many(units, std(0x2b3f3a, 0.4, 0.5));
      const lights = many(leds, lit(0xffffff));
      const tones = [0xd6e97c, 0x3aa0ff, 0xfff3dc, 0x14302a].map((c) => new THREE.Color(c));
      leds.forEach((_, i) => lights.setColorAt(i, tones[Math.floor(random() * 4)]));
      let last = 0;
      animated.push((time) => {
        if (time - last < 0.09 && time >= last) return;
        last = time;
        for (let i = 0; i < 14; i++) lights.setColorAt(Math.floor(Math.random() * leds.length), tones[Math.floor(Math.random() * 4)]);
        lights.instanceColor.needsUpdate = true;
      });
      // soluções prontas a sair
      for (const [x, z] of [[2.7, -0.9], [-2.9, -0.7]]) {
        box(1.3, 0.12, 1.1, M.wood, x, 0.08, z);
        many([[x - 0.32, 0.42, z, 0.58, 0.54, 0.9], [x + 0.32, 0.42, z, 0.58, 0.54, 0.9], [x, 0.94, z, 0.62, 0.48, 0.8]], M.white);
        many([[x - 0.32, 0.42, z, 0.59, 0.07, 0.91], [x + 0.32, 0.42, z, 0.59, 0.07, 0.91], [x, 0.94, z, 0.63, 0.07, 0.81]], M.lime);
        shade(2.2, 2, x, z);
      }
    },
  };
  builders[stage.id]?.();

  /* ---------------- Câmara ---------------- */

  const START = { position: new THREE.Vector3(0, 1.6, 7.6), look: new THREE.Vector3(0, 1.55, -6) };
  const goal = { position: new THREE.Vector3(), look: new THREE.Vector3() };
  const current = { position: new THREE.Vector3(), look: new THREE.Vector3() };
  const aim = new THREE.Vector3();
  let time = 0;
  let entered = 0;

  function setView(index, immediate = false) {
    const [position, look] = info.topics[index]?.view ?? info.topics[0].view;
    goal.position.set(...position);
    goal.look.set(...look);
    if (immediate) {
      current.position.copy(goal.position);
      current.look.copy(goal.look);
    }
  }

  return {
    scene,
    camera,
    setView,
    /** volta a pôr a câmara do lado de fora das portas */
    restart() {
      entered = reducedMotion ? 1 : 0;
      setView(0, true);
    },
    resize(width, height) {
      camera.aspect = width / height;
      // em ecrãs ao alto abre-se o ângulo, para o corredor caber
      const portrait = camera.aspect < 0.9;
      camera.fov = portrait ? 72 : 50;
      // o cartão ocupa a metade de baixo: a imagem sobe para o espaço livre
      if (portrait) camera.setViewOffset(width, height, 0, height * 0.24, width, height);
      else camera.clearViewOffset();
      camera.updateProjectionMatrix();
    },
    /** @param {THREE.Vector2} pointer  posição do cursor, de -1 a 1 */
    update(dt, pointer) {
      time += reducedMotion ? 0 : dt;
      entered = Math.min(1, entered + dt / 3.2);
      const open = smoothstep(entered, 0.1, 0.5);
      for (const door of doors) door.position.x = door.userData.side * (opening / 2 + open * (opening - 0.05));
      const k = reducedMotion ? 1 : 1 - Math.exp(-dt * 2.6);
      current.position.lerp(goal.position, k);
      current.look.lerp(goal.look, k);
      const walk = THREE.MathUtils.smootherstep(entered, 0.12, 1);
      camera.position.lerpVectors(START.position, current.position, walk);
      aim.lerpVectors(START.look, current.look, walk);
      if (!reducedMotion) {
        camera.position.x += pointer.x * 0.16 * walk;
        camera.position.y += pointer.y * 0.08 * walk + Math.sin(time * 0.6) * 0.012;
      }
      camera.lookAt(aim);
      for (const step of animated) step(time);
    },
    dispose() {
      photo.dispose();
      owned.forEach((resource) => resource.dispose());
    },
  };
}
