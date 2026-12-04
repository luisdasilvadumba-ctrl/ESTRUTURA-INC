/**
 * Texturas de superfície da incubadora, todas geradas por código:
 *  - grão mate das tampas, blocos, placas e vidro fosco (projeção triplanar,
 *    com a mesma escala em qualquer peça, independentemente das UV);
 *  - tapete com ripas em relevo e desgaste;
 *  - chão granulado e reflexo suave das peças imóveis.
 */
import * as THREE from 'three';

/** Gerador pseudo-aleatório com semente: o resultado é igual em cada carregamento. */
function seeded(seed) {
  let a = seed;
  return () => {
    a = (a * 16807) % 2147483647;
    return (a - 1) / 2147483646;
  };
}

/** Ruído de valor que repete sem costuras numa grelha de `cells` células. */
function valueNoise(cells, random) {
  const grid = Float32Array.from({ length: cells * cells }, random);
  const ease = (t) => t * t * (3 - 2 * t);
  /** u, v em [0, 1) */
  return (u, v) => {
    const x = (((u % 1) + 1) % 1) * cells;
    const y = (((v % 1) + 1) % 1) * cells;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const x1 = (x0 + 1) % cells;
    const y1 = (y0 + 1) % cells;
    const fx = ease(x - x0);
    const fy = ease(y - y0);
    const top = grid[y0 * cells + x0] + (grid[y0 * cells + x1] - grid[y0 * cells + x0]) * fx;
    const bottom = grid[y1 * cells + x0] + (grid[y1 * cells + x1] - grid[y1 * cells + x0]) * fx;
    return top + (bottom - top) * fy;
  };
}

const byte = (value) => Math.round(THREE.MathUtils.clamp(value, 0, 1) * 255);

/** Preenche uma textura RGBA a partir de uma função (x, y) => [r, g, b] em 0..1. */
function dataTexture(width, height, pixel, { anisotropy = 8, colorSpace = THREE.NoColorSpace } = {}) {
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [r, g, b] = pixel(x, y);
      data.set([byte(r), byte(g), byte(b), 255], (y * width + x) * 4);
    }
  }
  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = anisotropy;
  texture.colorSpace = colorSpace;
  texture.needsUpdate = true;
  return texture;
}

/* ---------------- Grão ---------------- */

/** R, G = inclinação do relevo; B = tom (0,5 é neutro), com pintas escuras raras. */
export function createGrainTexture({ anisotropy }) {
  const size = 256;
  const random = seeded(41);
  const octaves = [[128, 0.68], [64, 0.24], [32, 0.08]].map(([cells, weight]) => [valueNoise(cells, random), weight]);
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      height[y * size + x] = octaves.reduce((sum, [noise, weight]) => sum + noise(x / size, y / size) * weight, 0);
    }
  }
  const flecks = Float32Array.from({ length: size * size }, () => (random() < 0.012 ? 0.16 + random() * 0.2 : 0));
  const at = (x, y) => height[((y + size) % size) * size + ((x + size) % size)];
  // pintas com dois píxeis de lado, para sobreviverem à distância
  const fleck = (x, y) => flecks[(y - (y % 2)) * size + (x - (x % 2))];

  return dataTexture(size, size, (x, y) => [
    0.5 + (at(x + 1, y) - at(x - 1, y)) * 1.5,
    0.5 + (at(x, y + 1) - at(x, y - 1)) * 1.5,
    0.5 + (at(x, y) - 0.5) * 0.9 - fleck(x, y),
  ], { anisotropy });
}

/**
 * Acrescenta o grão a um material standard/physical.
 * @param {object} options
 *   scale     repetições da textura por unidade de mundo
 *   tone      variação de cor
 *   bump      relevo
 *   rough     variação de rugosidade
 *   fresnel   (vidro) opacidade extra nos ângulos rasantes
 *   speckle   (vidro) variação de opacidade
 */
export function applyGrain(material, grain, {
  scale = 0.4, tone = 0.2, bump = 0.5, rough = 0.2, fresnel = 0, speckle = 0,
} = {}) {
  const uniforms = {
    uGrain: { value: grain },
    uGrainA: { value: new THREE.Vector4(scale, tone, bump, rough) },
    uGrainB: { value: new THREE.Vector2(fresnel, speckle) },
  };
  const glass = fresnel > 0 || speckle > 0;
  material.customProgramCacheKey = () => `incubator-grain:${+glass}`;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = 'varying vec3 vGrainPosition;\nvarying vec3 vGrainNormal;\n' + shader.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
       vGrainPosition = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;
       vGrainNormal = mat3( modelMatrix ) * objectNormal;`,
    );
    shader.fragmentShader = `
      uniform sampler2D uGrain;
      uniform vec4 uGrainA;
      uniform vec2 uGrainB;
      varying vec3 vGrainPosition;
      varying vec3 vGrainNormal;
    ` + shader.fragmentShader
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
         vec3 grainWeight = pow( abs( normalize( vGrainNormal ) ), vec3( 4.0 ) );
         grainWeight /= grainWeight.x + grainWeight.y + grainWeight.z;
         vec3 grainAt = vGrainPosition * uGrainA.x;
         vec3 grainSideX = texture2D( uGrain, grainAt.zy ).rgb - 0.5;
         vec3 grainSideY = texture2D( uGrain, grainAt.xz ).rgb - 0.5;
         vec3 grainSideZ = texture2D( uGrain, grainAt.xy ).rgb - 0.5;
         float grainTone = dot( vec3( grainSideX.b, grainSideY.b, grainSideZ.b ), grainWeight );
         vec3 grainSlope = vec3( 0.0, grainSideX.g, grainSideX.r ) * grainWeight.x
           + vec3( grainSideY.r, 0.0, grainSideY.g ) * grainWeight.y
           + vec3( grainSideZ.r, grainSideZ.g, 0.0 ) * grainWeight.z;
         diffuseColor.rgb *= 1.0 + grainTone * uGrainA.y;`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
         roughnessFactor = clamp( roughnessFactor + grainTone * uGrainA.w, 0.04, 1.0 );`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
         normal = normalize( normal - ( viewMatrix * vec4( grainSlope, 0.0 ) ).xyz * uGrainA.z );
         ${glass ? `float grazing = 1.0 - abs( dot( normal, normalize( vViewPosition ) ) );
         diffuseColor.a = clamp( diffuseColor.a + uGrainB.x * grazing * grazing + uGrainB.y * grainTone, 0.04, 0.9 );` : ''}`,
      );
  };
  return material;
}

/* ---------------- Tapete ---------------- */

/**
 * Uma ripa por repetição: u atravessa o tapete, v segue o movimento.
 * Devolve a cor e o relevo, calculados a partir do mesmo perfil.
 */
export function createBeltTextures({ anisotropy }) {
  const W = 256;
  const H = 128;
  const random = seeded(23);
  const streaks = valueNoise(48, random);
  const scuffs = valueNoise(20, random);
  const fine = valueNoise(96, random);
  const { smoothstep } = THREE.MathUtils;

  const groove = (v) => {
    const d = Math.abs(v - 0.09);
    return Math.min(d, 1 - d);
  };
  const channel = (u) => Math.min(u, 1 - u);
  const heightAt = (x, y) => {
    const u = ((x + W) % W) / W;
    const v = ((y + H) % H) / H;
    const slat = smoothstep(groove(v), 0.045, 0.15);
    // dois filetes finos em cada ripa
    const ridge = Math.max(0, 1 - Math.abs(v - 0.45) / 0.035) + Math.max(0, 1 - Math.abs(v - 0.72) / 0.035);
    const edge = smoothstep(channel(u), 0.035, 0.07);
    return (slat + ridge * 0.16) * (0.45 + edge * 0.55) + fine(u, v) * 0.025;
  };

  const map = dataTexture(W, H, (x, y) => {
    const u = x / W;
    const v = y / H;
    const slat = smoothstep(groove(v), 0.04, 0.12);
    // junta escura, aresta clara a seguir e desvanecimento ao longo da ripa
    const lip = Math.max(0, 1 - Math.abs(v - 0.21) / 0.05);
    const wear = (streaks(u, 0.5) - 0.5) * 0.08 + (scuffs(u, v) - 0.5) * 0.035 + (fine(u, v) - 0.5) * 0.045;
    const middle = Math.exp(-(((u - 0.5) / 0.22) ** 2)); // faixa polida pela passagem
    const side = channel(u) < 0.05 ? -0.12 : 0;
    const tone = 0.5 + slat * (0.36 - (v - 0.2) * 0.07) + lip * 0.09 + wear + middle * 0.035 + side;
    return [tone, tone + 0.014, tone + 0.036];
  }, { anisotropy, colorSpace: THREE.SRGBColorSpace });

  const normal = new THREE.Vector3();
  const normalMap = dataTexture(W, H, (x, y) => {
    normal.set(
      (heightAt(x - 1, y) - heightAt(x + 1, y)) * 2.2,
      (heightAt(x, y - 1) - heightAt(x, y + 1)) * 2.6,
      1,
    ).normalize();
    return [normal.x * 0.5 + 0.5, normal.y * 0.5 + 0.5, normal.z * 0.5 + 0.5];
  }, { anisotropy });

  return { map, normalMap };
}

/* ---------------- Chão ---------------- */

/** Desvanecimento com a distância, comum ao grão e ao reflexo do chão. */
const REACH = /* glsl */ `
  float floorReach( vec2 xz ) {
    return 1.0 - smoothstep( 0.55, 1.0, length( ( xz - vec2( 0.0, -1.6 ) ) / vec2( 15.0, 10.5 ) ) );
  }
`;

/** Chão levemente azulado, com pintas finas e manchas largas; dissolve-se no branco. */
export function createFloorGrain(grain) {
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uGrain: { value: grain } },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      void main() {
        vWorld = ( modelMatrix * vec4( position, 1.0 ) ).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4( vWorld, 1.0 );
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uGrain;
      varying vec3 vWorld;
      ${REACH}
      void main() {
        float speck = texture2D( uGrain, vWorld.xz * 0.55 ).b;
        float cloud = texture2D( uGrain, vWorld.zx * 0.037 + 0.31 ).b;
        float alpha = 0.022 + max( 0.0, 0.48 - speck ) * 0.34 + max( 0.0, 0.54 - cloud ) * 0.09;
          // um véu azul muito leve por baixo do grão
          float tint = 0.065;
          float cover = alpha + tint * ( 1.0 - alpha );
          vec3 color = ( vec3( 0.22, 0.28, 0.38 ) * alpha + vec3( 0.05, 0.55, 0.88 ) * tint * ( 1.0 - alpha ) ) / cover;
          gl_FragColor = vec4( color, cover * floorReach( vWorld.xz ) );
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(60, 44).rotateX(-Math.PI / 2), material);
  mesh.position.y = -0.002;
  mesh.renderOrder = -1;
  return mesh;
}

function reflectionMaterial(color, faded) {
  return new THREE.ShaderMaterial({
    transparent: true,
    defines: faded ? { FADED: '' } : {},
    uniforms: { uColor: { value: color.clone().convertLinearToSRGB() } },
    vertexShader: /* glsl */ `
      #ifdef FADED
        attribute float aFade;
      #endif
      varying vec3 vWorld;
      varying float vFade;
      varying float vLight;
      void main() {
        vFade = 1.0;
        #ifdef FADED
          vFade = aFade;
        #endif
        vec3 worldNormal = normalize( mat3( modelMatrix ) * normal );
        // um pouco mais escuro que a peça, senão não se lê sobre o chão branco
        vLight = 0.58 + 0.2 * abs( worldNormal.z );
        vWorld = ( modelMatrix * vec4( position, 1.0 ) ).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4( vWorld, 1.0 );
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying vec3 vWorld;
      varying float vFade;
      varying float vLight;
      ${REACH}
      void main() {
        // o reflexo perde-se à medida que se afasta do chão
        float depth = clamp( -vWorld.y / 2.0, 0.0, 1.0 );
        // 0,52 no contacto; o expoente dita a suavidade com que se dissolve
        float alpha = 0.52 * pow( 1.0 - depth, 2.8 );
        gl_FragColor = vec4( uColor * vLight, alpha * vFade * floorReach( vWorld.xz ) );
      }
    `,
  });
}

/**
 * Cópias espelhadas (partilham a geometria) das peças imóveis indicadas.
 * @param {THREE.Mesh[]} sources
 */
export function createReflections(sources) {
  const group = new THREE.Group();
  group.name = 'FloorReflections';
  const cache = new Map();
  const mirror = new THREE.Matrix4().makeScale(1, -1, 1);
  for (const source of sources) {
    const faded = Boolean(source.geometry.getAttribute('aFade'));
    const key = `${source.material.uuid}:${faded}`;
    if (!cache.has(key)) cache.set(key, reflectionMaterial(source.material.color, faded));
    const copy = new THREE.Mesh(source.geometry, cache.get(key));
    source.updateWorldMatrix(true, false);
    copy.matrixAutoUpdate = false;
    copy.matrix.multiplyMatrices(mirror, source.matrixWorld);
    copy.renderOrder = -2;
    group.add(copy);
  }
  return group;
}
