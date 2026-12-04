/** Paleta, dimensões e afinações centrais da cena. */

export const COLORS = {
  background: 0x080808,
  orange: 0xff7a35,
  cube: 0x65bfff,
  steelLight: 0xb4bcc9,
  steelDark: 0x23272e,
  frost: 0x7e828b,
  glossBlack: 0x090a0d,
};

export const BELT = {
  halfWidth: 0.53,
  surfaceHalfWidth: 0.465,
  depth: 0.15,
  /** unidades de mundo por segundo (superfície e cubos andam juntos) */
  speed: 0.62,
  /** comprimento de mundo coberto por uma repetição da textura */
  texturePeriod: 0.9,
};

export const CUBES = {
  size: 0.31,
  /** espaçamento pretendido entre cubos, em unidades de mundo */
  spacing: 2.7,
  /** ponto da referência onde um cubo está no instante zero */
  anchor: [1070, 484],
};

export const QUALITY = {
  high: { maxPixelRatio: 1.75, msaa: 4, shadowMap: 2048, bloom: true },
  low: { maxPixelRatio: 1.25, msaa: 2, shadowMap: 1024, bloom: true },
};
