/** Chão escuro e acetinado que se funde com o fundo, com poças de luz subtis. */
import * as THREE from 'three';
import { fromReference } from './ConveyorPath.js';

export function createFloor(glowTexture) {
  const group = new THREE.Group();
  group.name = 'Floor';

  const material = new THREE.MeshStandardMaterial({
    color: 0x1d2027,
    metalness: 0.55,
    roughness: 0.52,
    envMapIntensity: 0.34,
  });
  material.customProgramCacheKey = () => 'conveyor-floor';
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = 'varying vec3 vFloor;\n' + shader.vertexShader.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\nvFloor = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;',
    );
    shader.fragmentShader = 'varying vec3 vFloor;\n' + shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float reach = length( ( vFloor.xz - vec2( 0.4, -0.2 ) ) / vec2( 6.4, 5.4 ) );
       outgoingLight *= 1.0 - smoothstep( 0.22, 1.0, reach );
       #include <opaque_fragment>`,
    );
  };

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 32), material);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  const plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  // [u, v na referência, cor, largura, profundidade, opacidade]
  const pools = [
    [1070, 400, 0xff8a42, 3.4, 2.6, 0.17],
    [1590, 322, 0x3f6dff, 4.6, 2.8, 0.17],
    [1290, 315, 0x8fa8ff, 3.8, 2.2, 0.13],
    [1545, 650, 0xff9a5c, 2.8, 2.0, 0.11],
    [1180, 565, 0x9aa6bd, 4.2, 2.6, 0.09],
    [1590, 545, 0x8d9ab5, 3.0, 2.2, 0.085],
  ];
  pools.forEach(([u, v, color, sx, sz, opacity], i) => {
    const pool = new THREE.Mesh(
      plane,
      new THREE.MeshBasicMaterial({
        map: glowTexture,
        color,
        opacity,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    pool.position.copy(fromReference(u, v, 0.012 + i * 0.002));
    pool.scale.set(sx, 1, sz);
    group.add(pool);
  });

  return { group };
}
