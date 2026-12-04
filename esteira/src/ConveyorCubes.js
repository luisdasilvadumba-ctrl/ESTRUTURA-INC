/**
 * Cubos luminosos que percorrem a correia. Um único InstancedMesh; a posição é
 * função apenas do tempo (progresso ao longo da curva), por isso o ciclo é
 * contínuo. A reentrada acontece nas pontas, onde a correia está invisível.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { BELT, COLORS, CUBES } from './config.js';
import { Route } from './ConveyorPath.js';
import { MAX_CUBES } from './materials.js';

function createCubeMaterial(time) {
  const material = new THREE.MeshPhysicalMaterial({
    color: 0x1c3552,
    metalness: 0.55,
    roughness: 0.16,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.25,
  });
  material.customProgramCacheKey = () => 'conveyor-cube';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time;
    shader.uniforms.uGlow = { value: new THREE.Color(COLORS.cube) };
    shader.vertexShader = `
      attribute float aFade;
      attribute float aPhase;
      varying float vFade;
      varying float vPhase;
      varying vec3 vLocal;
      varying vec3 vLocalNormal;
    ` + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       vFade = aFade;
       vPhase = aPhase;
       vLocal = position / ${(CUBES.size / 2).toFixed(4)};
       vLocalNormal = normal;`,
    );
    shader.fragmentShader = `
      uniform float uTime;
      uniform vec3 uGlow;
      varying float vFade;
      varying float vPhase;
      varying vec3 vLocal;
      varying vec3 vLocalNormal;
    ` + shader.fragmentShader
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
         {
           vec3 an = abs( normalize( vLocalNormal ) );
           // coordenadas 2D dentro da face dominante
           vec2 q = an.x > max( an.y, an.z ) ? vLocal.zy : ( an.y > an.z ? vLocal.xz : vLocal.xy );
           float core = exp( - dot( q, q ) * 4.2 );
           float edge = smoothstep( 0.74, 0.97, max( abs( q.x ), abs( q.y ) ) );
           float top = step( max( an.x, an.z ), an.y );
           float weight = mix( an.x > an.z ? 1.0 : 0.14, 0.07, top );
           float pulse = 1.0 + 0.1 * sin( uTime * 1.7 + vPhase );
           vec3 hot = mix( uGlow, vec3( 1.0 ), pow( core, 4.0 ) * 0.55 );
           totalEmissiveRadiance += hot * core * weight * 2.5 * pulse;
           totalEmissiveRadiance += uGlow * ( 0.035 + edge * 0.13 ) * pulse;
           totalEmissiveRadiance += vec3( 0.5, 0.62, 0.8 ) * top * 0.13;
         }`,
      )
      .replace('#include <opaque_fragment>', 'outgoingLight *= vFade;\n#include <opaque_fragment>');
  };
  return material;
}

export function createConveyorCubes(route, cubeLight, glowTexture) {
  const group = new THREE.Group();
  group.name = 'ConveyorCubes';

  const count = Math.min(MAX_CUBES, Math.max(3, Math.round(route.length / CUBES.spacing)));
  const spacing = route.length / count;
  const start = route.distanceAt(...CUBES.anchor) % spacing;
  const time = { value: 0 };

  const geometry = new RoundedBoxGeometry(CUBES.size, CUBES.size, CUBES.size, 3, 0.032);
  const fades = new THREE.InstancedBufferAttribute(new Float32Array(count), 1);
  fades.setUsage(THREE.DynamicDrawUsage);
  const phases = new THREE.InstancedBufferAttribute(
    Float32Array.from({ length: count }, (_, i) => i * 2.4),
    1,
  );
  geometry.setAttribute('aFade', fades);
  geometry.setAttribute('aPhase', phases);

  const cubes = new THREE.InstancedMesh(geometry, createCubeMaterial(time), count);
  cubes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  cubes.frustumCulled = false;
  group.add(cubes);

  // Halo e reflexo no tapete: sprites aditivos reutilizados
  const halos = [];
  const pools = [];
  const poolGeometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const additive = (params) => ({
    map: glowTexture,
    color: COLORS.cube,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    ...params,
  });
  for (let i = 0; i < count; i++) {
    const halo = new THREE.Sprite(new THREE.SpriteMaterial(additive({ opacity: 0.12 })));
    halo.scale.setScalar(CUBES.size * 3.1);
    halos.push(halo);

    const pool = new THREE.Mesh(
      poolGeometry,
      new THREE.MeshBasicMaterial(additive({ opacity: 0.3, polygonOffset: true, polygonOffsetFactor: -4 })),
    );
    pool.scale.set(BELT.surfaceHalfWidth * 1.9, 1, CUBES.size * 3.2);
    pools.push(pool);
    group.add(halo, pool);
  }

  // Objetos reutilizados em cada frame
  const frame = Route.createFrame();
  const matrix = new THREE.Matrix4();
  const right = new THREE.Vector3();
  const position = new THREE.Vector3();

  function update(t) {
    time.value = t;
    for (let i = 0; i < count; i++) {
      const s = (start + i * spacing + t * BELT.speed) % route.length;
      route.frameAt(s, frame);
      const fade = route.fadeAt(s);

      right.copy(frame.side).negate(); // base destra: direita × cima = tangente
      position.copy(frame.position).addScaledVector(frame.up, CUBES.size / 2 + 0.012);
      matrix.makeBasis(right, frame.up, frame.tangent).setPosition(position);
      cubes.setMatrixAt(i, matrix);
      fades.array[i] = fade;

      halos[i].position.copy(position);
      halos[i].material.opacity = 0.11 * fade;
      halos[i].visible = fade > 0.001;

      pools[i].position.copy(frame.position).addScaledVector(frame.up, 0.008);
      pools[i].quaternion.setFromRotationMatrix(matrix);
      pools[i].material.opacity = 0.26 * fade;
      pools[i].visible = fade > 0.001;

      cubeLight.uCubePos.value[i].copy(position);
      cubeLight.uCubePower.value[i] = fade;
    }
    cubes.instanceMatrix.needsUpdate = true;
    fades.needsUpdate = true;
  }

  update(0);
  return { group, update, count };
}
