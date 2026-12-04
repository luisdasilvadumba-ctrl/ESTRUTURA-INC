/** Materiais partilhados e texturas geradas por código para a incubadora. */
import * as THREE from 'three';
import { PALETTE } from './config.js?v=7';
import { createGlowTexture } from '../textures.js';
import { createBeltTextures } from './surfaces.js?v=7';
import { TIS_LOGO, TIS_LOGO_BOX } from './logo.js?v=7';

export const FONT = '"Manrope", "Helvetica Neue", Helvetica, Arial, sans-serif';
const NAVY = '#04165d';
const AZUL = '#036ef2';

export function canvasTexture(width, height, draw, anisotropy = 8) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  draw(context, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

/** Mancha escura macia usada como sombra de contacto das peças móveis. */
function shadowTexture() {
  return canvasTexture(128, 128, (ctx, w) => {
    const g = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    g.addColorStop(0, 'rgba(0,0,0,0.85)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.5)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, w);
  });
}

/** Pontas dos percursos: dissolvem-se na cor do fundo (atributo aFade). */
function fadeToBackground(material) {
  // o passe é aplicado depois do tone mapping, já em sRGB
  const background = new THREE.Color(PALETTE.background).convertLinearToSRGB();
  material.customProgramCacheKey = () => 'incubator-fade';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uBackground = { value: background };
    shader.vertexShader = 'attribute float aFade;\nvarying float vFade;\n' + shader.vertexShader.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\nvFade = aFade;',
    );
    shader.fragmentShader = 'uniform vec3 uBackground;\nvarying float vFade;\n' + shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      '#include <dithering_fragment>\ngl_FragColor.rgb = mix( uBackground, gl_FragColor.rgb, vFade );',
    );
  };
  return material;
}

/**
 * Tampa impressa: papel claro com grão, texto pequeno em azul-marinho e setas.
 * A ponte leva o logótipo TIS; as outras, uma moldura fina com o botão ao centro.
 */
export function createLidTexture({ width, depth, number, title, brand, notes = [] }) {
  const px = 256;
  return canvasTexture(Math.round(width * px), Math.round(depth * px), (ctx, w, h) => {
    ctx.setTransform(px, 0, 0, px, w / 2, h / 2); // unidades do mundo, origem no centro
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const text = (value, x, z, size, color = NAVY, weight = 700) => {
      ctx.save();
      ctx.translate(x, z);
      ctx.scale(0.01, 0.01);
      ctx.fillStyle = color;
      ctx.font = `${weight} ${size * 100}px ${FONT}`;
      ctx.fillText(value, 0, 0);
      ctx.restore();
    };
    const arrow = (x, z, angle) => {
      ctx.save();
      ctx.translate(x, z);
      ctx.rotate(angle);
      ctx.fillStyle = NAVY;
      ctx.beginPath();
      ctx.moveTo(0, -0.05);
      ctx.lineTo(0.05, 0.045);
      ctx.lineTo(-0.05, 0.045);
      ctx.fill();
      ctx.restore();
    };
    if (brand) {
      ctx.fillStyle = NAVY;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          ctx.beginPath();
          ctx.arc(sx * (width / 2 - 0.3), sz * (depth / 2 - 0.3), 0.035, 0, 7);
          ctx.fill();
        }
      }
      const k = 2.35 / TIS_LOGO_BOX.width;
      ctx.save();
      ctx.scale(k, k);
      ctx.translate(-TIS_LOGO_BOX.x - TIS_LOGO_BOX.width / 2, -TIS_LOGO_BOX.y - TIS_LOGO_BOX.height / 2);
      TIS_LOGO.forEach((d, i) => {
        ctx.fillStyle = i < 3 ? AZUL : '#212121';
        ctx.fill(new Path2D(d));
      });
      ctx.restore();
      text(`${number}  ${title}`, -width / 2 + 1.42, -depth / 2 + 0.34, 0.2);
    } else {
      const ax = width / 2 - 0.2;
      const az = depth / 2 - 0.2;
      const r = 0.13;
      const arm = 0.46;
      ctx.strokeStyle = AZUL;
      ctx.lineWidth = 0.016;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          ctx.save();
          ctx.scale(sx, sz);
          ctx.beginPath();
          ctx.moveTo(ax - arm, az);
          ctx.lineTo(ax - r, az);
          ctx.quadraticCurveTo(ax, az, ax, az - r);
          ctx.lineTo(ax, az - arm);
          ctx.stroke();
          ctx.restore();
        }
      }
      ctx.fillStyle = NAVY;
      ctx.beginPath();
      ctx.roundRect(-0.17, -0.17, 0.34, 0.34, 0.05);
      ctx.fill();
      const size = title.length > 11 ? 0.2 : 0.24;
      text(title, 0, -0.56, size);
      text(number, 0, 0.6, 0.24, AZUL);
    }
    for (const note of notes) {
      text(note.text, note.x, note.z, 0.17, NAVY, 600);
      arrow(note.x, note.z + 0.18, note.angle);
    }
  });
}

/** Face dos cubos de vidro: coração azul, aresta branca. */
export function drawGlassFace(g, w) {
  const s = w / 64;
  g.save();
  g.scale(s, s);
  g.fillStyle = '#bcd5fa';
  g.fillRect(0, 0, 64, 64);
  const r = g.createRadialGradient(32, 34, 2, 32, 32, 34);
  r.addColorStop(0, AZUL);
  r.addColorStop(0.6, '#6ea8f7');
  r.addColorStop(1, '#dce9fd');
  g.fillStyle = r;
  g.fillRect(5, 5, 54, 54);
  g.strokeStyle = '#ffffff';
  g.lineWidth = 4;
  g.strokeRect(2, 2, 60, 60);
  g.restore();
}

/** Cor que depende da altura no mundo: `low` em y0, sem alteração em y1. */
function rise(material, low, y0, y1) {
  const uniforms = { uLow: { value: new THREE.Color().setRGB(...low) }, uRise: { value: new THREE.Vector2(y0, y1) } };
  material.customProgramCacheKey = () => 'incubator-rise';
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = 'varying float vRise;\n' + shader.vertexShader.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\nvRise = ( modelMatrix * vec4( transformed, 1.0 ) ).y;',
    );
    shader.fragmentShader = 'uniform vec3 uLow;\nuniform vec2 uRise;\nvarying float vRise;\n' + shader.fragmentShader.replace(
      '#include <map_fragment>',
      '#include <map_fragment>\ndiffuseColor.rgb *= mix( uLow, vec3( 1.0 ), smoothstep( uRise.x, uRise.y, vRise ) );',
    );
  };
  return material;
}

/**
 * Miolo azul das máquinas, sem luz: gradiente ao longo da peça, face esquerda mais clara.
 * `userData.glow` (uniform) acende-o enquanto a estação processa.
 */
export function createCoreMaterial(span, y0, y1) {
  const material = new THREE.MeshBasicMaterial({ toneMapped: false });
  const glow = { value: 0 };
  material.userData.glow = glow;
  material.customProgramCacheKey = () => 'incubator-core';
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uGlow: glow,
      uCore: { value: new THREE.Vector3(span, y0, y1) },
      uA: { value: new THREE.Color(0x2f8bff) },
      uB: { value: new THREE.Color(0x036ef2) },
      uC: { value: new THREE.Color(0x0450c0) },
    });
    shader.vertexShader = 'varying vec3 vCore;\nvarying float vSide;\n' + shader.vertexShader.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\nvCore = position;\nvSide = - ( mat3( modelMatrix ) * normal ).x;',
    );
    shader.fragmentShader = `uniform float uGlow; uniform vec3 uCore, uA, uB, uC;
      varying vec3 vCore; varying float vSide;\n` + shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
       vec3 core = mix( uB, uC, smoothstep( .05, .95, vCore.x / uCore.x + .5 ) );
       core = mix( core, uA, smoothstep( .1, .9, vSide ) );
       core *= .8 + .25 * ( vCore.y - uCore.y ) / ( uCore.z - uCore.y );
       diffuseColor.rgb = mix( core, vec3( .12, .42, 1. ), uGlow );`,
    );
  };
  return material;
}

export function createIncubatorMaterials() {
  const swept = (r, g, b) => fadeToBackground(new THREE.MeshLambertMaterial({ color: new THREE.Color().setRGB(r, g, b) }));
  const cube = canvasTexture(64, 64, drawGlassFace);
  const glow = createGlowTexture();
  return {
    textures: { glow, shadow: shadowTexture(), cube, slats: createBeltTextures({ anisotropy: 8 }).map } /* ripas: interiores */,
    belt: swept(0.33, 0.47, 0.78),
    rail: swept(0.78, 0.88, 1),
    skirt: swept(0.28, 0.4, 0.66),
    body: rise(new THREE.MeshStandardMaterial({ color: 0xf3f6fb, roughness: 0.58 }), [0.56, 0.69, 0.93], -0.3, 1.4),
    // moldura do arco: azul em cima, dissolve-se para baixo
    arch: rise(new THREE.MeshBasicMaterial({ color: PALETTE.accent, toneMapped: false }), [300, 2.92, 0.96], 0.55, 1.05),
    lid: new THREE.MeshLambertMaterial({ color: 0xf7f8fa }),
    plate: new THREE.MeshLambertMaterial({ color: 0xd6e5fd }),
    glass: new THREE.MeshStandardMaterial({
      color: 0xcfe0ff, transparent: true, opacity: 0.2, roughness: 0.12, envMapIntensity: 4, depthWrite: false,
    }),
    glassTop: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.3, depthWrite: false }),
    glassRim: new THREE.LineBasicMaterial({ color: PALETTE.accent, transparent: true, opacity: 0.4, depthWrite: false }),
    pool: new THREE.MeshBasicMaterial({
      map: glow, color: PALETTE.accent, transparent: true, opacity: 0.2, depthWrite: false, toneMapped: false,
    }),
    cube: new THREE.MeshStandardMaterial({
      map: cube, roughness: 0.18, envMapIntensity: 2, emissive: 0xffffff, emissiveMap: cube, emissiveIntensity: 0.09,
    }),
    lampWhite: new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
  };
}
