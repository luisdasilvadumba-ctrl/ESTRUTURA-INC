/**
 * Definição dos percursos.
 *
 * Cada ponto é escrito como [u, v, h]: a posição (u, v) em que deve aparecer na
 * imagem de referência (2000 px de largura) e a altura h acima do chão. Os
 * pontos são convertidos uma única vez para coordenadas 3D reais através da
 * câmara de referência, por isso a composição inicial coincide com a imagem e
 * continua a ser geometria 3D verdadeira quando a câmara roda.
 */
import * as THREE from 'three';

export const FRAME = {
  centerU: 1345,
  centerV: 428,
  width: 1220,
  height: 650,
  pxPerUnit: 100,
  fov: 24,
  elevation: THREE.MathUtils.degToRad(30),
  target: new THREE.Vector3(0, 1.0, 0),
};

const halfHeight = FRAME.height / FRAME.pxPerUnit / 2;
export const REFERENCE_DISTANCE = halfHeight / Math.tan(THREE.MathUtils.degToRad(FRAME.fov / 2));

function createReferenceCamera() {
  const camera = new THREE.PerspectiveCamera(FRAME.fov, FRAME.width / FRAME.height, 0.1, 100);
  camera.position
    .set(0, Math.sin(FRAME.elevation), Math.cos(FRAME.elevation))
    .multiplyScalar(REFERENCE_DISTANCE)
    .add(FRAME.target);
  camera.lookAt(FRAME.target);
  camera.updateMatrixWorld();
  return camera;
}

const refCamera = createReferenceCamera();

/** Converte um ponto da imagem de referência (à altura h) para o mundo 3D. */
export function fromReference(u, v, h) {
  const ndc = new THREE.Vector3(
    (u - FRAME.centerU) / (FRAME.width / 2),
    -(v - FRAME.centerV) / (FRAME.height / 2),
    0.5,
  ).unproject(refCamera);
  const dir = ndc.sub(refCamera.position).normalize();
  const distance = (h - refCamera.position.y) / dir.y;
  return dir.multiplyScalar(distance).add(refCamera.position);
}

function toReference(point, out) {
  out.copy(point).project(refCamera);
  return out.set(
    FRAME.centerU + (out.x * FRAME.width) / 2,
    FRAME.centerV - (out.y * FRAME.height) / 2,
    0,
  );
}

const UP = new THREE.Vector3(0, 1, 0);
const smooth = (t) => {
  const x = THREE.MathUtils.clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};

const lerpVector = (out, d, a, b, f) => out.set(
  d[a] + (d[b] - d[a]) * f,
  d[a + 1] + (d[b + 1] - d[a + 1]) * f,
  d[a + 2] + (d[b + 2] - d[a + 2]) * f,
);

/**
 * Percurso parametrizado pelo comprimento de arco, com referenciais
 * (tangente, lado, cima) pré-calculados para não criar objetos por frame.
 */
export class Route {
  constructor(points, { fadeIn, fadeOut, samples = 900 } = {}) {
    this.curve = new THREE.CatmullRomCurve3(
      points.map(([u, v, h]) => fromReference(u, v, h)),
      false,
      'centripetal',
    );
    this.curve.arcLengthDivisions = 1200;
    this.length = this.curve.getLength();
    this.samples = samples;

    const data = new Float32Array((samples + 1) * 12);
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const side = new THREE.Vector3();
    const up = new THREE.Vector3();
    for (let i = 0; i <= samples; i++) {
      const k = i / samples;
      this.curve.getPointAt(k, p);
      this.curve.getTangentAt(k, t);
      side.crossVectors(t, UP).normalize();
      up.crossVectors(side, t).normalize();
      data.set([p.x, p.y, p.z, t.x, t.y, t.z, side.x, side.y, side.z, up.x, up.y, up.z], i * 12);
    }
    this.data = data;

    // Zonas de desvanecimento nas pontas, indicadas em pontos da referência.
    this.fadeIn = fadeIn ? fadeIn.map(([u, v]) => this.distanceAt(u, v)) : null;
    this.fadeOut = fadeOut ? fadeOut.map(([u, v]) => this.distanceAt(u, v)) : null;
  }

  static createFrame() {
    return {
      position: new THREE.Vector3(),
      tangent: new THREE.Vector3(),
      side: new THREE.Vector3(),
      up: new THREE.Vector3(),
    };
  }

  /** Preenche `frame` com o referencial à distância s do início. */
  frameAt(s, frame) {
    const x = THREE.MathUtils.clamp(s / this.length, 0, 1) * this.samples;
    const i = Math.min(Math.floor(x), this.samples - 1);
    const f = x - i;
    const a = i * 12;
    const b = a + 12;
    const d = this.data;
    lerpVector(frame.position, d, a, b, f);
    lerpVector(frame.tangent, d, a + 3, b + 3, f).normalize();
    lerpVector(frame.side, d, a + 6, b + 6, f).normalize();
    lerpVector(frame.up, d, a + 9, b + 9, f).normalize();
    return frame;
  }

  /** Distância ao longo do percurso do ponto que aparece mais perto de (u, v). */
  distanceAt(u, v) {
    const p = new THREE.Vector3();
    const q = new THREE.Vector3();
    let best = 0;
    let bestError = Infinity;
    for (let i = 0; i <= this.samples; i++) {
      p.fromArray(this.data, i * 12);
      toReference(p, q);
      const error = (q.x - u) ** 2 + (q.y - v) ** 2;
      if (error < bestError) {
        bestError = error;
        best = i;
      }
    }
    return (best / this.samples) * this.length;
  }

  /** 0 = invisível (funde com o fundo), 1 = totalmente visível. */
  fadeAt(s) {
    let fade = 1;
    if (this.fadeIn) fade *= smooth((s - this.fadeIn[0]) / (this.fadeIn[1] - this.fadeIn[0]));
    if (this.fadeOut) fade *= 1 - smooth((s - this.fadeOut[0]) / (this.fadeOut[1] - this.fadeOut[0]));
    return fade;
  }
}

/** Os três percursos que compõem a cena. */
export function createRoutes() {
  // Correia transportadora: arco largo, ligeiramente mais alto na curva.
  const belt = new Route(
    [
      [610, 765, 1.55],
      [760, 668, 1.56],
      [905, 576, 1.6],
      [1050, 496, 1.64],
      [1170, 433, 1.69],
      [1272, 392, 1.73],
      [1372, 375, 1.75],
      [1475, 387, 1.73],
      [1578, 421, 1.69],
      [1690, 482, 1.63],
      [1815, 556, 1.58],
      [1945, 640, 1.55],
      [2075, 725, 1.54],
    ],
    {
      fadeIn: [[690, 712], [930, 562]],
      fadeOut: [[1745, 515], [1955, 646]],
    },
  );

  // Tubo sinuoso: entra ao fundo, faz o laço e passa por baixo da correia.
  const loop = new Route(
    [
      [1900, 62, 1.5],
      [1735, 146, 1.38],
      [1590, 228, 1.2],
      [1478, 276, 1.08],
      [1382, 278, 1.05],
      [1310, 240, 1.1],
      [1250, 207, 1.14],
      [1168, 198, 1.14],
      [1102, 228, 1.08],
      [1073, 276, 0.98],
      [1096, 319, 0.88],
      [1156, 358, 0.82],
      [1262, 421, 0.8],
      [1380, 505, 0.8],
      [1501, 589, 0.8],
      [1630, 668, 0.8],
      [1790, 760, 0.8],
    ],
    {
      fadeIn: [[1805, 112], [1540, 250]],
      fadeOut: [[1555, 622], [1738, 730]],
    },
  );

  // Tubo reto segmentado, em primeiro plano, por cima da correia.
  const express = new Route(
    [
      [820, 772, 2.5],
      [940, 710, 2.5],
      [1055, 648, 2.5],
      [1220, 558, 2.5],
      [1360, 484, 2.5],
      [1495, 409, 2.5],
      [1650, 322, 2.5],
      [1760, 252, 2.5],
      [1880, 172, 2.5],
    ],
    {
      fadeIn: [[868, 748], [1050, 652]],
      fadeOut: [[1665, 312], [1838, 200]],
    },
  );

  return { belt, loop, express };
}
