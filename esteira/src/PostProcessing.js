/** Bloom controlado, tone mapping e acabamento sobre o fundo #080808. */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const FinishShader = {
  uniforms: {
    tDiffuse: { value: null },
    uBackground: { value: new THREE.Vector3() },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec3 uBackground;
    varying vec2 vUv;
    void main() {
      vec3 color = texture2D( tDiffuse, vUv ).rgb;
      // As margens fundem sempre no fundo, para integrar sem costuras.
      vec2 border = smoothstep( vec2( 0.0 ), vec2( 0.07, 0.11 ), min( vUv, 1.0 - vUv ) );
      color *= border.x * border.y;
      color = uBackground + color * ( 1.0 - uBackground );
      // dithering: evita bandas nos degradês escuros
      float noise = fract( sin( dot( gl_FragCoord.xy, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
      color += ( noise - 0.5 ) / 255.0;
      gl_FragColor = vec4( color, 1.0 );
    }
  `,
};

export function createPostProcessing(renderer, scene, camera, { msaa, bloom, background }) {
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: msaa });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));

  const bloomPass = bloom ? new UnrealBloomPass(new THREE.Vector2(256, 256), 0.42, 0.55, 0.82) : null;
  if (bloomPass) composer.addPass(bloomPass);

  const output = new OutputPass();
  composer.addPass(output);

  const finish = new ShaderPass(FinishShader);
  // valores sRGB diretos: o passe corre depois da conversão de cor
  finish.uniforms.uBackground.value.set(
    ((background >> 16) & 255) / 255,
    ((background >> 8) & 255) / 255,
    (background & 255) / 255,
  );
  composer.addPass(finish);

  return {
    render: () => composer.render(),
    resize(width, height, pixelRatio) {
      composer.setPixelRatio(pixelRatio);
      composer.setSize(width, height);
    },
    dispose() {
      composer.passes.forEach((pass) => pass.dispose?.());
      composer.dispose();
    },
  };
}
