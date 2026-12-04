/**
 * Estação: pilares brancos com arcos luminosos, miolo azul, tampa impressa com
 * entalhes e botão cúbico. A mesma fábrica serve os módulos simples e a ponte.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PALETTE, STATION } from './config.js?v=7';
import { createCoreMaterial, createLidTexture } from './materials.js?v=7';
import { plan, prism } from './shapes.js?v=7';

function roundedRect(width, depth, radius) {
  const shape = new THREE.Shape();
  const x = width / 2;
  const y = depth / 2;
  shape.moveTo(-x + radius, -y);
  shape.lineTo(x - radius, -y);
  shape.quadraticCurveTo(x, -y, x, -y + radius);
  shape.lineTo(x, y - radius);
  shape.quadraticCurveTo(x, y, x - radius, y);
  shape.lineTo(-x + radius, y);
  shape.quadraticCurveTo(-x, y, -x, y - radius);
  shape.lineTo(-x, -y + radius);
  shape.quadraticCurveTo(-x, -y, -x + radius, -y);
  return shape;
}

/** Moldura luminosa do arco, à face da parede. */
function archFrame(half, z) {
  const t = 0.07;
  const q = 0.13;
  const h = STATION.tunnelHeight;
  const s = new THREE.Shape();
  s.moveTo(-half, 0.12);
  s.lineTo(-half, h);
  s.lineTo(half, h);
  s.lineTo(half, 0.12);
  s.lineTo(half - t, 0.12);
  s.lineTo(half - t, h - t - q);
  s.quadraticCurveTo(half - t, h - t, half - t - q, h - t);
  s.lineTo(-half + t + q, h - t);
  s.quadraticCurveTo(-half + t, h - t, -half + t, h - t - q);
  s.lineTo(-half + t, 0.12);
  return new THREE.ExtrudeGeometry(s, { depth: 0.14, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, z - 0.11);
}

/** Um pilar: quatro colunas, dois blocos de cobertura com junta fina entre eles. */
function createPillar(width, materials, { hit }) {
  const group = new THREE.Group();
  const { depth, tunnelHalf: i, tunnelHeight: h, height } = STATION;
  const x = width / 2;
  const z = depth / 2;
  const a = Math.min(STATION.frontArchWidth / 2, x - 0.28);
  const r = 0.26;
  const top = height - 0.24;
  const shell = [
    prism(plan(-x, -z, -a, -i, [r, 0, 0, 0]), 0, h, 0),
    prism(plan(a, -z, x, -i, [0, r, 0, 0]), 0, h, 0),
    prism(plan(-x, i, -a, z, [0, 0, 0, r]), 0, h, 0),
    prism(plan(a, i, x, z, [0, 0, r, 0]), 0, h, 0),
    prism(plan(-x, -z, x, z, r), h, top, 0),
    prism(plan(-x, -z, x, z, r), top + 0.025, height, 0.025),
  ];
  for (const geometry of shell) group.add(new THREE.Mesh(geometry, materials.body));
  group.add(new THREE.Mesh(archFrame(a, z), materials.arch));

  // volume de seleção (invisível)
  const volume = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), hit);
  volume.position.y = height / 2;
  volume.visible = false;
  group.add(volume);
  return { group, volume };
}

/**
 * @param {object} config   entrada de LAYOUT.stations
 * @param {import('../types').IncubationStage} stage
 */
export function createStation(config, stage, materials) {
  const group = new THREE.Group();
  group.name = `Station:${stage.id}`;
  group.position.set(config.x, 0, config.z);
  group.rotation.y = config.rotation;

  const { depth, height } = STATION;
  const bridge = Boolean(config.pillars);
  const span = bridge ? config.pillars[1] - config.pillars[0] + config.width : config.width;
  const offsets = bridge ? config.pillars : [0];
  const hitVolumes = [];
  const hit = new THREE.MeshBasicMaterial();

  for (const x of offsets) {
    const pillar = createPillar(config.width, materials, { hit });
    pillar.group.position.x = x;
    group.add(pillar.group);
    hitVolumes.push(pillar.volume);
  }

  // Miolo azul: é ele que acende ao apontar e “respira” durante o processamento
  const x = span / 2;
  const z = depth / 2;
  const lidY = height + (bridge ? 0.36 : 0.18);
  const lidHeight = 0.07;
  const coreMaterial = createCoreMaterial(span, height, lidY);
  const core = new THREE.Mesh(prism(plan(-x + 0.12, -z + 0.1, x - 0.12, z - 0.1, 0.22), height, lidY, 0), coreMaterial);
  core.name = 'StationBand';
  core.castShadow = true;

  const notches = bridge ? [
    ['front', -1.75, 0.5], ['front', 1.85, 0.5], ['back', 1.8, 0.34], ['back', -1.85, 0.4],
    ['left', -0.6, 0.2], ['left', 0.1, 0.34], ['left', 0.7, 0.2], ['right', -0.45, 0.2], ['right', 0.2, 0.34], ['right', 0.7, 0.2],
  ] : [];
  const lid = new THREE.Mesh(
    prism(plan(-x + 0.02, -z + 0.03, x - 0.02, z - 0.03, 0.3, notches), lidY, lidY + lidHeight, 0.012), materials.lid,
  );
  lid.castShadow = true;
  lid.receiveShadow = true;
  group.add(core, lid);

  // Texto impresso na tampa, sempre legível a partir da frente da cena
  const turned = Math.abs(Math.sin(config.rotation)) > 0.5;
  const printWidth = turned ? depth : span;
  const printDepth = turned ? span : depth;
  const texture = createLidTexture({
    width: printWidth,
    depth: printDepth,
    number: String(stage.order).padStart(2, '0'),
    title: stage.shortName ?? stage.name,
    brand: bridge,
    notes: bridge
      ? [{ text: 'Em espera', x: 1.85, z: 0.82, angle: Math.PI }, { text: 'Retoma', x: -1.85, z: 0.82, angle: 0 }]
      : [],
  });
  const print = new THREE.Mesh(
    new THREE.PlaneGeometry(printWidth, printDepth).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({ map: texture, transparent: true, depthWrite: false }),
  );
  print.position.y = lidY + lidHeight + 0.006;
  print.rotation.y = -config.rotation;
  print.receiveShadow = true;
  group.add(print);

  // Traços inclinados no miolo da ponte
  if (bridge) {
    const slash = new THREE.Shape([[0, 0], [0.05, 0], [0.17, 0.25], [0.12, 0.25]].map((p) => new THREE.Vector2(...p)));
    for (const px of offsets) {
      for (let i = -1; i <= 1; i++) {
        const mesh = new THREE.Mesh(new THREE.ShapeGeometry(slash), materials.lampWhite);
        mesh.position.set(px + i * 0.3 - 0.08, height + 0.055, z - 0.09);
        group.add(mesh);
      }
    }
  }

  // Botão cúbico azul: ao centro da tampa, ou na aresta de trás da ponte
  const buttonMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.accent, emissive: PALETTE.accent, emissiveIntensity: 0.25, roughness: 0.4,
  });
  const toggle = new THREE.Mesh(new RoundedBoxGeometry(0.27, 0.24, 0.27, 3, 0.05), buttonMaterial);
  toggle.castShadow = true;
  const rest = new THREE.Vector3(bridge ? 1.75 : 0, lidY + lidHeight + 0.05, bridge ? -z + 0.14 : 0);
  toggle.position.copy(rest);
  group.add(toggle);

  // Anel no chão que assinala a estação sob o cursor ou selecionada
  const haloMaterial = new THREE.MeshBasicMaterial({
    map: materials.textures.glow, color: PALETTE.accent, transparent: true, opacity: 0, depthWrite: false,
  });
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(span + 2.4, depth + 2.2).rotateX(-Math.PI / 2), haloMaterial);
  halo.position.y = 0.085;
  halo.visible = false;
  group.add(halo);

  const outlineMaterial = new THREE.LineBasicMaterial({ color: PALETTE.accent, transparent: true, opacity: 0 });
  const outline = new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints(
      roundedRect(span + 0.16, depth + 0.14, 0.36).getPoints(8).map((p) => new THREE.Vector3(p.x, 0, -p.y)),
    ),
    outlineMaterial,
  );
  outline.position.y = lidY + lidHeight + 0.01;
  group.add(outline);

  hitVolumes.push(lid);
  hitVolumes.forEach((volume) => { volume.userData.target = { type: 'station', id: stage.id }; });

  /** ponto onde assenta o botão HTML: à frente da máquina, sem tapar a tampa */
  const normal = new THREE.Vector3(Math.sin(config.rotation), 0, Math.cos(config.rotation));
  const anchor = turned
    ? new THREE.Vector3(config.x, lidY + 0.2, config.z - span / 2)
    : new THREE.Vector3(config.x, height * 0.82, config.z).addScaledVector(normal, z + 0.05);

  const state = { hover: 0, selected: false, hovered: false, processing: false, count: 0 };

  return {
    id: stage.id,
    group,
    hitVolumes,
    anchor,
    setState(next) { Object.assign(state, next); },
    /** @returns {boolean} verdadeiro enquanto houver uma transição por desenhar */
    update(time, dt) {
      const goal = state.hovered || state.selected ? 1 : 0;
      state.hover = dt > 0 ? state.hover + (goal - state.hover) * (1 - Math.exp(-dt * 12)) : goal;
      const settling = Math.abs(goal - state.hover) > 0.004;
      if (!settling) state.hover = goal;

      const pulse = state.processing ? 0.5 + 0.5 * Math.sin(time * 6) : 0;
      coreMaterial.userData.glow.value = Math.min(1, pulse * 0.45 + state.hover * 0.5);
      buttonMaterial.emissiveIntensity = 0.25 + pulse * 0.5 + state.hover * 0.3;
      // o botão inclina-se para um lado e para o outro: a decisão desta etapa
      const swing = Math.sin(time * 0.9 + stage.order * 1.7);
      const lean = Math.sign(swing) * THREE.MathUtils.smoothstep(Math.abs(swing), 0.55, 0.9);
      toggle.position.x = rest.x + Math.max(0, lean) * 0.08;
      toggle.position.z = rest.z + Math.max(0, -lean) * 0.08;
      haloMaterial.opacity = state.hover * 0.5;
      halo.visible = state.hover > 0;
      outlineMaterial.opacity = state.hover;
      outline.visible = state.hover > 0;
      return settling;
    },
  };
}

/**
 * Junta, por material, as peças imóveis de todas as estações numa só malha
 * (muito menos draw calls). Tampas, faixas e indicadores continuam soltos, por
 * serem animados ou clicáveis.
 */
export function mergeStaticParts(stations, materials) {
  const shared = new Set([
    materials.body, materials.arch, materials.lampWhite,
  ]);
  const parts = new Map();
  for (const station of stations) {
    station.group.updateMatrixWorld(true);
    const found = [];
    station.group.traverse((object) => object.isMesh && shared.has(object.material) && found.push(object));
    for (const mesh of found) {
      const geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      geometry.applyMatrix4(mesh.matrixWorld);
      if (!parts.has(mesh.material)) parts.set(mesh.material, []);
      parts.get(mesh.material).push(geometry);
      mesh.removeFromParent();
      mesh.geometry.dispose();
    }
  }
  const group = new THREE.Group();
  group.name = 'StationStructures';
  for (const [material, geometries] of parts) {
    const mesh = new THREE.Mesh(mergeGeometries(geometries), material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    geometries.forEach((geometry) => geometry.dispose());
  }
  return group;
}
