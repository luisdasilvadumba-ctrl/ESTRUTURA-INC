/**
 * Caixa 3D de um projeto. A tampa mostra o número da fase e a barra de
 * progresso; a cinta luminosa tem a cor do estado.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { BOX, PALETTE } from './config.js?v=7';
import { FONT, canvasTexture, drawGlassFace } from './materials.js?v=7';
import { getStage, getStatus } from './data/incubation-stages.js?v=7';

/** Geometrias comuns a todas as caixas. */
export function createBoxAssets() {
  const { size, height } = BOX;
  const assets = {
    body: new RoundedBoxGeometry(size, height, size, 3, 0.07),
    band: new RoundedBoxGeometry(size + 0.022, 0.045, size + 0.022, 2, 0.015),
    top: new THREE.PlaneGeometry(size - 0.1, size - 0.1).rotateX(-Math.PI / 2),
    hit: new THREE.BoxGeometry(size * 1.14, height * 1.25, size * 1.14),
    floor: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    ring: new THREE.RingGeometry(size * 0.74, size * 0.84, 48).rotateX(-Math.PI / 2),
    pin: new THREE.ConeGeometry(0.15, 0.32, 4).rotateX(Math.PI),
  };
  const geometries = Object.values(assets);
  assets.dispose = () => geometries.forEach((geometry) => geometry.dispose());
  return assets;
}

function drawTop(ctx, size, project) {
  const stage = getStage(project.stage);
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(4, 4, size - 8, size - 8, 22);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#04165d';
  ctx.font = `700 ${size * 0.5}px ${FONT}`;
  ctx.fillText(String(stage?.order ?? '?'), size / 2, size * 0.42);
  const x = size * 0.15;
  const width = size * 0.7;
  ctx.fillStyle = '#c9dcfa';
  ctx.fillRect(x, size * 0.76, width, size * 0.09);
  ctx.fillStyle = '#036ef2';
  ctx.fillRect(x, size * 0.76, (width * project.progress) / 100, size * 0.09);
}

export function createProjectBox(project, assets, materials) {
  const group = new THREE.Group();
  group.name = `ProjectBox:${project.id}`;
  const lift = new THREE.Group();
  group.add(lift);

  const faceTexture = canvasTexture(128, 128, drawGlassFace);
  const bodyMaterial = new THREE.MeshStandardMaterial({
    // a mesma família dos cubos de vidro, à escala de um projeto
    map: faceTexture, roughness: 0.18, envMapIntensity: 2,
    emissive: 0xffffff, emissiveMap: faceTexture, emissiveIntensity: 0,
    transparent: true, // as caixas fora do destaque esbatem-se
  });
  const body = new THREE.Mesh(assets.body, bodyMaterial);
  body.position.y = BOX.height / 2;

  const bandMaterial = new THREE.MeshBasicMaterial({ transparent: true });
  const band = new THREE.Mesh(assets.band, bandMaterial);
  band.position.y = BOX.height * 0.55;

  const topTexture = canvasTexture(192, 192, (ctx, w) => drawTop(ctx, w, project));
  const topMaterial = new THREE.MeshBasicMaterial({ map: topTexture, transparent: true });
  const top = new THREE.Mesh(assets.top, topMaterial);
  top.position.y = BOX.height + 0.004;
  // o número lê-se de frente, qualquer que seja o rumo da caixa
  lift.add(body, band, top);

  const flat = (map, color, opacity) => new THREE.MeshBasicMaterial({
    map, color, opacity, transparent: true, depthWrite: false,
  });
  const shadow = new THREE.Mesh(assets.floor, flat(materials.textures.shadow, 0x0b3fae, 0.5));
  shadow.scale.setScalar(BOX.size * 1.9);
  shadow.position.y = 0.006;
  const poolMaterial = flat(materials.textures.glow, PALETTE.blue, 0.2);
  const pool = new THREE.Mesh(assets.floor, poolMaterial);
  pool.scale.setScalar(BOX.size * 3);
  pool.position.y = 0.012;
  group.add(shadow, pool);

  // Anel (destaque e seleção) e seta (seleção), visíveis mesmo dentro de uma estação
  const markerMaterial = new THREE.MeshBasicMaterial({
    color: PALETTE.blue, transparent: true, depthTest: false, depthWrite: false,
  });
  const ring = new THREE.Mesh(assets.ring, markerMaterial);
  ring.position.y = 0.03;
  const pin = new THREE.Mesh(assets.pin, markerMaterial);
  ring.renderOrder = pin.renderOrder = 20;
  ring.visible = pin.visible = false;
  group.add(ring, pin);

  const hit = new THREE.Mesh(assets.hit, bodyMaterial);
  hit.position.y = BOX.height / 2;
  hit.visible = false;
  hit.userData.target = { type: 'project', id: project.id };
  group.add(hit);

  const flags = { hovered: false, selected: false, highlighted: false, dimmed: false };
  const current = { focus: 0, dim: 0 };
  const statusColor = new THREE.Color();
  let data = project;
  let processing = false;

  function setProject(next) {
    const redraw = next.progress !== data.progress || next.stage !== data.stage;
    data = next;
    statusColor.set(getStatus(next.status).color);
    if (redraw) {
      drawTop(topTexture.image.getContext('2d'), topTexture.image.width, next);
      topTexture.needsUpdate = true;
    }
  }
  setProject(project);

  return {
    id: project.id,
    group,
    lift,
    top,
    hit,
    setProject,
    setFlags(next) { Object.assign(flags, next); },
    setProcessing(value) { processing = value; },
    setVisible(value) {
      group.visible = value;
    },
    /** @returns {boolean} verdadeiro enquanto houver uma transição por desenhar */
    update(time, dt) {
      const k = dt > 0 ? 1 - Math.exp(-dt * 14) : 1;
      const focusGoal = flags.hovered || flags.selected ? 1 : flags.highlighted ? 0.55 : 0;
      const dimGoal = flags.dimmed && !flags.hovered && !flags.selected ? 1 : 0;
      current.focus += (focusGoal - current.focus) * k;
      current.dim += (dimGoal - current.dim) * k;
      const settling = Math.abs(focusGoal - current.focus) > 0.004 || Math.abs(dimGoal - current.dim) > 0.004;
      if (!settling) {
        current.focus = focusGoal;
        current.dim = dimGoal;
      }

      const { focus, dim } = current;
      const scan = processing ? 0.5 + 0.5 * Math.sin(time * 11) : 0;
      lift.scale.setScalar(1 + focus * 0.16);
      bodyMaterial.emissiveIntensity = 0.09 + focus * 0.12 + scan * 0.12;
      bodyMaterial.opacity = 1 - dim * 0.72;
      topMaterial.color.setScalar(0.96 + focus * 0.04);
      topMaterial.opacity = 1 - dim * 0.65;
      bandMaterial.color.copy(statusColor).multiplyScalar(1 + focus * 0.25 + scan * 0.2);
      bandMaterial.opacity = 1 - dim * 0.75;
      shadow.material.opacity = 0.5 * (1 - dim * 0.7);
      poolMaterial.color.copy(statusColor);
      poolMaterial.opacity = (0.2 + focus * 0.45 + scan * 0.35) * (1 - dim);

      pin.visible = flags.selected;
      ring.visible = flags.selected || flags.highlighted;
      if (flags.selected) pin.position.y = BOX.height + 0.62 + Math.sin(time * 3.2) * 0.06;
      return settling;
    },
    dispose() {
      topTexture.dispose();
      faceTexture.dispose();
      [bodyMaterial, bandMaterial, topMaterial, shadow.material, poolMaterial, markerMaterial]
        .forEach((material) => material.dispose());
    },
  };
}
