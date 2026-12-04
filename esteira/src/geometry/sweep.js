/**
 * Extrusão de um perfil 2D (x = lateral, y = vertical) ao longo de um Route.
 * É usada pela correia, pelos tubos e pelos detalhes curvos colados a eles.
 *
 * Um perfil é uma lista de faixas; cada faixa é uma lista de vértices
 * { x, y, nx, ny, u }. A normal exterior fica à esquerda do sentido do perfil.
 */
import * as THREE from 'three';
import { Route } from '../ConveyorPath.js';

/** Arestas vivas: cada segmento da polilinha tem a sua própria normal. */
export function flatProfile(points) {
  const lengths = [0];
  for (let i = 1; i < points.length; i++) {
    lengths.push(lengths[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  }
  const total = lengths[lengths.length - 1];
  return points.slice(1).map((b, i) => {
    const a = points[i];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    const normal = { nx: -dy / len, ny: dx / len };
    return [
      { x: a[0], y: a[1], ...normal, u: lengths[i] / total },
      { x: b[0], y: b[1], ...normal, u: lengths[i + 1] / total },
    ];
  });
}

/** Arco de círculo; o ângulo 0 aponta para cima e cresce para o lado +x. */
export function arcProfile(radius, from = 0, to = Math.PI * 2, steps = 48) {
  const strip = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const a = from + (to - from) * u;
    const nx = Math.sin(a);
    const ny = Math.cos(a);
    strip.push({ x: nx * radius, y: ny * radius, nx, ny, u });
  }
  return [strip];
}

/**
 * @param {Route} route
 * @param {Array} profile
 * @param {object} options
 *   from, to     intervalo em distância
 *   step         distância entre anéis de vértices
 *   vPeriod      se definido, v = distância / vPeriod; senão v vai de 0 a 1
 *   glow         (distância, THREE.Color) => void  luz interna por posição
 */
export function sweep(route, profile, { from = 0, to = route.length, step = 0.05, vPeriod, glow } = {}) {
  const rings = Math.max(2, Math.ceil((to - from) / step) + 1);
  const positions = [];
  const normals = [];
  const uvs = [];
  const fades = [];
  const glows = [];
  const indices = [];
  const frame = Route.createFrame();
  const color = new THREE.Color();
  let offset = 0;

  for (const strip of profile) {
    const width = strip.length;
    for (let i = 0; i < rings; i++) {
      const s = from + ((to - from) * i) / (rings - 1);
      route.frameAt(s, frame);
      const { position: p, side, up } = frame;
      const fade = route.fadeAt(s);
      color.setRGB(0, 0, 0);
      if (glow) glow(s, color);
      for (const v of strip) {
        positions.push(
          p.x + side.x * v.x + up.x * v.y,
          p.y + side.y * v.x + up.y * v.y,
          p.z + side.z * v.x + up.z * v.y,
        );
        normals.push(
          side.x * v.nx + up.x * v.ny,
          side.y * v.nx + up.y * v.ny,
          side.z * v.nx + up.z * v.ny,
        );
        uvs.push(v.u, vPeriod ? s / vPeriod : (s - from) / (to - from));
        fades.push(fade);
        if (glow) glows.push(color.r, color.g, color.b);
      }
    }
    for (let i = 0; i < rings - 1; i++) {
      for (let j = 0; j < width - 1; j++) {
        const a = offset + i * width + j;
        const b = a + width;
        const c = a + 1;
        const d = b + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
    offset += rings * width;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('aFade', new THREE.Float32BufferAttribute(fades, 1));
  if (glow) geometry.setAttribute('aGlow', new THREE.Float32BufferAttribute(glows, 3));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  return geometry;
}
