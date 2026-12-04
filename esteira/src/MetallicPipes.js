/** Tubulações metálicas: o laço acetinado ao fundo e o tubo segmentado à frente. */
import * as THREE from 'three';
import { arcProfile, sweep } from './geometry/sweep.js';
import { extend } from './materials.js';
import { createChevronTexture } from './textures.js';
import { Route } from './ConveyorPath.js';

export const PIPE_RADIUS = { loop: 0.385, express: 0.242, tail: 0.14 };

/**
 * Soma de focos de luz ao longo do tubo.
 * Cada foco: { at, spread, color, power }.
 */
function glowField(spots, ambient) {
  const temp = new THREE.Color();
  return (s, out) => {
    out.copy(ambient);
    for (const spot of spots) {
      const d = (s - spot.at) / spot.spread;
      out.add(temp.set(spot.color).multiplyScalar(spot.power * Math.exp(-d * d)));
    }
  };
}

export function createMetallicPipes(routes, materials, connections) {
  const group = new THREE.Group();
  group.name = 'MetallicPipes';

  const tube = (route, radius, from, to, material, glow) => {
    const mesh = new THREE.Mesh(
      sweep(route, arcProfile(radius, 0, Math.PI * 2, 56), { from, to, step: 0.045, glow, vPeriod: 4 }),
      material,
    );
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  /* ---------------- Tubo sinuoso (laço) ---------------- */
  const { loop, express } = routes;
  const at = (route, u, v) => route.distanceAt(u, v);
  const ringTop = at(loop, 1250, 207);
  const ringLeft = at(loop, 1096, 319);
  const ringLow = at(loop, 1501, 589);

  const loopGlow = glowField(
    [
      { at: ringLeft - 0.42, spread: 0.42, color: 0xffd7a8, power: 0.85 },
      { at: ringLeft - 1.1, spread: 0.7, color: 0xffb273, power: 0.12 },
      { at: at(loop, 1300, 240), spread: 0.75, color: 0x6f92ff, power: 0.28 },
      { at: at(loop, 1420, 285), spread: 0.9, color: 0xa9c1ff, power: 0.3 },
      { at: at(loop, 1150, 350), spread: 0.8, color: 0xd9dce6, power: 0.12 },
      { at: ringLow + 0.5, spread: 0.5, color: 0xffc9a0, power: 0.1 },
    ],
    new THREE.Color(0.022, 0.024, 0.029),
  );
  tube(loop, PIPE_RADIUS.loop, 0, loop.length, materials.frost, loopGlow);
  connections.addCollar(loop, ringTop, PIPE_RADIUS.loop, { phase: 0.6, led: 0x9fc6ff });
  connections.addCollar(loop, ringLeft, PIPE_RADIUS.loop, { phase: 2.3 });
  connections.addCollar(loop, ringLow, PIPE_RADIUS.loop, { phase: 4.1 });

  /* ---------------- Tubo segmentado em primeiro plano ---------------- */
  const r1 = at(express, 1056, 648);
  const r2 = at(express, 1221, 557);
  const r3 = at(express, 1496, 408);
  const r4 = at(express, 1650, 322);

  const expressGlow = glowField(
    [
      { at: r1 + 0.35, spread: 0.45, color: 0xfff0de, power: 0.34 },
      { at: (r1 + r2) / 2, spread: 0.9, color: 0xc9ccd6, power: 0.07 },
      { at: r3 + 0.2, spread: 0.3, color: 0xffe9d0, power: 1.5 },
      { at: r3 + 0.75, spread: 0.7, color: 0xd5ddf0, power: 0.18 },
    ],
    new THREE.Color(0.006, 0.007, 0.009),
  );

  tube(express, PIPE_RADIUS.express - 0.012, 0, r1, materials.glossBlack);
  tube(express, PIPE_RADIUS.express, r1, r2, materials.frost, expressGlow);
  tube(express, PIPE_RADIUS.express - 0.008, r2, r3, materials.glossBlack);
  tube(express, PIPE_RADIUS.express, r3, r4, materials.frost, expressGlow);
  tube(express, PIPE_RADIUS.tail, r4, express.length, materials.glossBlack);

  [[r1, 1.4], [r2, 3.0], [r3, 5.2], [r4, 0.2]].forEach(([s, phase]) => {
    connections.addCollar(express, s, PIPE_RADIUS.express, { phase });
  });

  // Redutor entre o último anel e o troço fino
  const frame = express.frameAt(r4 + 0.2, Route.createFrame());
  const reducer = new THREE.Mesh(
    new THREE.CylinderGeometry(PIPE_RADIUS.tail + 0.012, PIPE_RADIUS.express - 0.03, 0.16, 48, 1, true),
    materials.ringSteel,
  );
  reducer.position.copy(frame.position);
  reducer.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), frame.tangent);
  reducer.castShadow = true;
  group.add(reducer);

  /* ---------------- Painel com indicadores ---------------- */
  const panelAt = at(express, 1308, 522);
  const panelRadius = PIPE_RADIUS.express - 0.008;
  const panelAngle = 0.62;
  const panel = new THREE.Mesh(
    sweep(express, arcProfile(panelRadius + 0.006, panelAngle - 0.3, panelAngle + 0.3, 10), {
      from: panelAt - 0.3, to: panelAt + 0.3, step: 0.05,
    }),
    materials.beltSkirt,
  );
  group.add(panel);

  const indicators = [];
  for (let i = 0; i < 4; i++) {
    const material = extend(
      new THREE.MeshStandardMaterial({ color: 0x15181e, emissive: 0xdce8ff, emissiveIntensity: 1 }),
      { fade: true },
    );
    const start = panelAt - 0.23 + i * 0.125;
    const light = new THREE.Mesh(
      sweep(express, arcProfile(panelRadius + 0.012, panelAngle - 0.13, panelAngle + 0.13, 6), {
        from: start, to: start + 0.075, step: 0.025,
      }),
      material,
    );
    indicators.push(material);
    group.add(light);
  }

  /* ---------------- Setas gravadas no segmento superior ---------------- */
  const chevrons = createChevronTexture();
  const chevronMaterial = new THREE.MeshBasicMaterial({
    map: chevrons,
    color: 0xbfd4ff,
    transparent: true,
    opacity: 0.3,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const decal = new THREE.Mesh(
    sweep(express, arcProfile(PIPE_RADIUS.express + 0.004, 0.2, 1.15, 12), {
      from: r3 + 0.55, to: r4 - 0.22, step: 0.05,
    }),
    chevronMaterial,
  );
  group.add(decal);

  /* ---------------- Halos ---------------- */
  const glowPoint = (route, s, angle, radius) => {
    const f = route.frameAt(s, Route.createFrame());
    return f.position
      .clone()
      .addScaledVector(f.up, Math.cos(angle) * radius)
      .addScaledVector(f.side, Math.sin(angle) * radius);
  };
  connections.addGlow(glowPoint(express, r3 + 0.17, 0.55, PIPE_RADIUS.express + 0.05), 0xffe6cc, 1.1, 0.72, 1.0);
  connections.addGlow(glowPoint(loop, ringLeft - 0.2, 0.4, PIPE_RADIUS.loop + 0.05), 0xffb980, 1.0, 0.34, 3.1);
  connections.addGlow(glowPoint(express, r1 + 0.18, 0.5, PIPE_RADIUS.express + 0.05), 0xffd9bd, 0.65, 0.2, 5.0);

  function update(time) {
    for (let i = 0; i < indicators.length; i++) {
      // sequência calma, como um indicador de atividade
      const wave = Math.max(0, Math.sin(time * 1.6 - i * 0.75));
      indicators[i].emissiveIntensity = 0.45 + wave * 1.1;
    }
    chevronMaterial.opacity = 0.29 + Math.sin(time * 0.8) * 0.06;
    chevrons.offset.y = -(time * 0.07) % 1;
  }
  chevrons.wrapT = THREE.RepeatWrapping;

  /** Posições usadas pela iluminação para colocar luzes junto aos anéis. */
  const anchors = {
    warmLeft: glowPoint(loop, ringLeft - 0.25, 0.3, 0.8),
    front: glowPoint(express, r3 + 0.25, 0.4, 0.75),
    blueTop: glowPoint(loop, at(loop, 1360, 280), 0.2, 0.95),
    warmLow: glowPoint(loop, ringLow + 0.2, 0.9, 0.7),
  };

  return { group, update, anchors };
}
