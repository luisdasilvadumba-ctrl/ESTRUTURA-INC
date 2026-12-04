/**
 * Materiais PBR e pequenas extensões de shader:
 *  - desvanecimento nas pontas dos percursos (atributo aFade);
 *  - luz interna dos tubos acetinados (atributo aGlow);
 *  - reflexo azul dos cubos nas superfícies próximas (uniforms partilhados).
 */
import * as THREE from 'three';
import { COLORS } from './config.js';
import { createBeltTextures, createBrushedTexture } from './textures.js';

export const MAX_CUBES = 12;

export function createCubeLightUniforms() {
  return {
    uCubePos: { value: Array.from({ length: MAX_CUBES }, () => new THREE.Vector3(0, -100, 0)) },
    uCubePower: { value: new Float32Array(MAX_CUBES) },
    uCubeColor: { value: new THREE.Color(COLORS.cube) },
  };
}

/** Acrescenta as extensões pedidas a um material standard/physical. */
export function extend(material, { fade = false, glow = false, cubeLight = null, cubeStrength = 1 } = {}) {
  const key = `ext:${+fade}${+glow}${cubeLight ? 1 : 0}`;
  material.customProgramCacheKey = () => key;
  material.onBeforeCompile = (shader) => {
    let vertexHead = '';
    let vertexBody = '';
    let fragmentHead = '';

    if (fade) {
      vertexHead += 'attribute float aFade;\nvarying float vFade;\n';
      vertexBody += 'vFade = aFade;\n';
      fragmentHead += 'varying float vFade;\n';
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        'outgoingLight *= vFade;\n#include <opaque_fragment>',
      );
    }

    let emissive = '';
    if (glow) {
      vertexHead += 'attribute vec3 aGlow;\nvarying vec3 vGlow;\n';
      vertexBody += 'vGlow = aGlow;\n';
      fragmentHead += 'varying vec3 vGlow;\n';
      // A luz vê-se mais no centro do tubo, como num plástico acetinado.
      emissive += `
        float facing = saturate( abs( dot( normal, normalize( vViewPosition ) ) ) );
        totalEmissiveRadiance += vGlow * ( 0.12 + 0.88 * facing * facing * facing );
      `;
    }

    if (cubeLight) {
      Object.assign(shader.uniforms, cubeLight, { uCubeStrength: { value: cubeStrength } });
      vertexHead += 'varying vec3 vWorld;\n';
      vertexBody += 'vWorld = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;\n';
      fragmentHead += `
        varying vec3 vWorld;
        uniform vec3 uCubePos[ ${MAX_CUBES} ];
        uniform float uCubePower[ ${MAX_CUBES} ];
        uniform vec3 uCubeColor;
        uniform float uCubeStrength;
      `;
      emissive += `
        vec3 worldNormal = inverseTransformDirection( normal, viewMatrix );
        float spill = 0.0;
        for ( int i = 0; i < ${MAX_CUBES}; i ++ ) {
          vec3 toCube = uCubePos[ i ] - vWorld;
          float d2 = dot( toCube, toCube );
          float lambert = saturate( dot( worldNormal, toCube * inversesqrt( d2 + 1e-4 ) ) * 0.8 + 0.2 );
          spill += uCubePower[ i ] * lambert * exp( - d2 * 5.5 );
        }
        totalEmissiveRadiance += uCubeColor * spill * uCubeStrength * ( 0.35 + 0.65 * diffuseColor.g * 8.0 );
      `;
    }

    shader.vertexShader = vertexHead + shader.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>\n${vertexBody}`,
    );
    shader.fragmentShader = fragmentHead + shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>\n${emissive}`,
    );
  };
  return material;
}

/** Contraluz suave nas silhuetas (efeito Fresnel). */
function addRimLight(material, color) {
  material.customProgramCacheKey = () => 'rim';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uRim = { value: color };
    shader.fragmentShader = 'uniform vec3 uRim;\n' + shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
       float rim = 1.0 - saturate( abs( dot( normal, normalize( vViewPosition ) ) ) );
       totalEmissiveRadiance += uRim * pow( rim, 2.5 );`,
    );
  };
}

export function createMaterials({ cubeLight, anisotropy }) {
  const belt = createBeltTextures({ anisotropy });
  const brushed = createBrushedTexture();
  brushed.repeat.set(1, 6);
  const brushedRing = createBrushedTexture();
  brushedRing.repeat.set(2, 2);

  const physical = (params) => new THREE.MeshPhysicalMaterial(params);
  const swept = (params, options = {}) => extend(physical(params), { fade: true, ...options });

  const materials = {
    beltSurface: swept({
      color: 0x2c3139,
      map: belt.shadeMap,
      normalMap: belt.normalMap,
      normalScale: new THREE.Vector2(0.9, 0.9),
      metalness: 0.62,
      roughness: 0.4,
      envMapIntensity: 1.35,
    }, { cubeLight, cubeStrength: 0.55 }),

    beltRail: swept({
      color: 0xaeb7c6,
      metalness: 1,
      roughness: 0.27,
      roughnessMap: brushed,
      envMapIntensity: 1.5,
    }, { cubeLight, cubeStrength: 0.5 }),

    beltTrim: extend(new THREE.MeshBasicMaterial({ color: 0x3b4658 }), { fade: true }),

    beltSkirt: swept({
      color: COLORS.steelDark,
      metalness: 0.9,
      roughness: 0.46,
      roughnessMap: brushed,
      envMapIntensity: 0.8,
    }, { cubeLight, cubeStrength: 0.35 }),

    beltBelly: swept({ color: 0x07080a, metalness: 0.4, roughness: 0.7, envMapIntensity: 0.4 }),

    frost: swept({
      color: COLORS.frost,
      metalness: 0.72,
      roughness: 0.46,
      roughnessMap: brushed,
      clearcoat: 0.6,
      clearcoatRoughness: 0.24,
      envMapIntensity: 0.9,
    }, { glow: true }),

    glossBlack: swept({
      color: COLORS.glossBlack,
      metalness: 0.65,
      roughness: 0.3,
      clearcoat: 1,
      clearcoatRoughness: 0.12,
      envMapIntensity: 0.85,
    }, { cubeLight, cubeStrength: 0.4 }),

    // Peças soltas (sem atributo aFade)
    orange: physical({
      color: COLORS.orange,
      metalness: 1,
      roughness: 0.34,
      roughnessMap: brushedRing,
      clearcoat: 0.5,
      clearcoatRoughness: 0.2,
      emissive: COLORS.orange,
      emissiveIntensity: 0.035,
    }),
    ringSteel: physical({
      color: 0x30343c,
      metalness: 1,
      roughness: 0.34,
      roughnessMap: brushedRing,
    }),
    support: physical({
      color: 0x0d0f12,
      metalness: 0.75,
      roughness: 0.36,
      clearcoat: 0.4,
      clearcoatRoughness: 0.3,
      envMapIntensity: 0.7,
    }),
  };

  addRimLight(materials.support, new THREE.Color(0x34405a));

  return { materials, beltTextures: belt };
}
