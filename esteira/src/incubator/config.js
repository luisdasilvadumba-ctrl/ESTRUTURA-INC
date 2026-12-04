/**
 * Identidade visual, planta da cena e afinações da incubadora.
 * Unidades de mundo: X ao longo da linha principal, Z para a frente, Y para cima.
 */

export const PALETTE = {
  background: 0xeaf2fe,
  white: 0xffffff,
  grey: 0xced4da,
  accent: 0x036ef2,
  blue: 0x2f8bff,
  indigo: 0x3126b4,
  navy: 0x04165d,
};

export const BELT = {
  halfWidth: 0.6,
  surfaceHalfWidth: 0.53,
  /** altura do tapete acima do chão */
  height: 0.1,
  /** altura das abas acima do tapete */
  edge: 0.1,
};

export const BOX = { size: 0.64, height: 0.52 };

export const STATION = {
  depth: 2.5,
  /** meia largura do túnel por onde passa a esteira */
  tunnelHalf: 0.66,
  tunnelHeight: 1.18,
  height: 1.72,
  frontArchWidth: 1.18,
};

export const MOTION = {
  /** unidades de mundo por segundo; multiplicado pela opção `speed` */
  speed: 0.95,
  acceleration: 2.6,
  /** distância mínima entre centros de caixas */
  minGap: 1.02,
  /** duração do processamento em cada estação, por estado do projeto */
  dwell: { 'em-curso': 1.6, 'em-analise': 2.8, concluido: 0.8 },
  defaultDwell: 1.6,
  /** projetos neste estado saem da linha e aguardam no desvio */
  parkedStatus: 'em-espera',
};

/** Circuito principal (rectângulo de cantos arredondados) e ramais. */
export const LAYOUT = {
  circuit: {
    points: [[-10.6, 0], [10.2, 0], [10.2, -7.2], [-10.6, -7.2]],
    radius: 2,
  },
  /** chegada das ideias em bruto */
  entry: { points: [[-15.5, 0], [-8.6, 0]], fadeIn: 3.6 },
  /** saídas decorativas: implementados em frente, arquivados para a frente */
  exitDone: { points: [[8.2, 0], [15.5, 0]], fadeOut: 3.8 },
  exitArchive: { points: [[6.9, 0.55], [6.9, 7]], fadeOut: 3.6 },
  /** desvio "Em espera", por baixo da estação de Desenvolvimento */
  hold: {
    points: [[-0.15, 0.55], [-0.15, 4.25], [3.55, 4.25], [3.55, 0.55]],
    radius: 1.25,
    /** zona visível (fora da estação) onde as caixas podem aguardar */
    minZ: 1.75,
  },
  /**
   * Estações: centro, largura (ao longo da esteira) e rotação em Y.
   * `stop` é o ponto, antes da entrada, onde a caixa pára para ser processada.
   */
  stations: [
    { stage: 'submissao', x: -7, z: 0, width: 2, rotation: 0, stop: [-8.42, 0] },
    { stage: 'avaliacao', x: -3.5, z: 0, width: 2, rotation: 0, stop: [-4.95, 0] },
    {
      stage: 'desenvolvimento',
      x: 1.7,
      z: 0,
      rotation: 0,
      stop: [-1.45, 0],
      /** estação em ponte: dois pilares (deslocamento em X) sob uma só tampa */
      pillars: [-1.85, 1.85],
      width: 1.7,
    },
    { stage: 'validacao', x: 6.9, z: 0, width: 2, rotation: 0, stop: [5.44, 0] },
    { stage: 'implementacao', x: 10.2, z: -3.9, width: 2, rotation: -Math.PI / 2, stop: [10.2, -2.44] },
  ],
  /** túneis translúcidos: [x inicial, z inicial, x final, z final] */
  tunnels: [
    [-8.55, 0, -8.02, 0],
    [-5.98, 0, -4.52, 0],
    [-2.48, 0, -1.02, 0],
    [0.72, 0, 2.68, 0],
    [4.42, 0, 5.88, 0],
    [-4.2, -7.2, 0.4, -7.2],
  ],
};

export const CAMERA = {
  /** lente muito longa: leitura isométrica, quase sem perspetiva */
  fov: 7,
  /** vistas base: paisagem segue a referência; retrato roda a linha para a vertical */
  landscape: { azimuth: -27, elevation: 40.2 },
  portrait: { azimuth: -75, elevation: 52 },
  target: [0, 0.6, -1.4],
  /** pontos que têm de caber no enquadramento */
  frame: [
    [-12.3, 0.2, 0.4],
    [-11.2, 0.4, -7.8],
    [10.8, 0.4, -7.8],
    [11.5, 2.1, -4.9],
    [-8, 2.2, -1.3],
    [12.4, 0.2, 0],
    [-0.7, 0, 4.9],
    [4.1, 0, 4.9],
    [6.9, 0, 4.9],
    [8, 2.1, 1.3],
  ],
  limits: { azimuth: 28, minElevation: 24, maxElevation: 66, minZoom: 0.34, maxZoom: 1.3 },
};

export const QUALITY = {
  high: { maxPixelRatio: 1.75, shadowMap: 2048, fragments: 460 },
  low: { maxPixelRatio: 1.25, shadowMap: 1024, fragments: 300 },
};
