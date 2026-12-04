/** Formas em planta extrudidas para cima: a base de todas as máquinas da esteira. */
import * as THREE from 'three';

/**
 * Retângulo em planta, com cantos redondos e entalhes nas arestas.
 * @param {number|number[]} radii  [trás-esq, trás-dir, frente-dir, frente-esq]
 * @param {Array} notches          [aresta, posição, largura]
 */
export function plan(x0, z0, x1, z1, radii = 0, notches = []) {
  const [a, b, c, d] = Array.isArray(radii) ? radii : [radii, radii, radii, radii];
  const s = new THREE.Shape();
  const n = 0.07;
  const edge = (name, from, to, put) => notches.filter((q) => q[0] === name)
    .sort((p, q) => (p[1] - q[1]) * Math.sign(to - from))
    .forEach(([, pos, w]) => {
      const k = (Math.sign(to - from) * w) / 2;
      put(pos - k, 0); put(pos - k, n); put(pos + k, n); put(pos + k, 0);
    });
  s.moveTo(x0 + d, -z1);
  edge('front', x0, x1, (p, i) => s.lineTo(p, -z1 + i));
  s.lineTo(x1 - c, -z1);
  if (c) s.absarc(x1 - c, -z1 + c, c, -Math.PI / 2, 0);
  edge('right', -z1, -z0, (p, i) => s.lineTo(x1 - i, p));
  s.lineTo(x1, -z0 - b);
  if (b) s.absarc(x1 - b, -z0 - b, b, 0, Math.PI / 2);
  edge('back', x1, x0, (p, i) => s.lineTo(p, -z0 - i));
  s.lineTo(x0 + a, -z0);
  if (a) s.absarc(x0 + a, -z0 - a, a, Math.PI / 2, Math.PI);
  edge('left', -z0, -z1, (p, i) => s.lineTo(x0 + i, p));
  s.lineTo(x0, -z1 + d);
  if (d) s.absarc(x0 + d, -z1 + d, d, Math.PI, Math.PI * 1.5);
  return s;
}

export function prism(shape, y0, y1, bevel = 0.025) {
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: y1 - y0 - 2 * bevel,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: 2,
    curveSegments: 10,
  });
  return geometry.rotateX(-Math.PI / 2).translate(0, y0 + bevel, 0);
}
