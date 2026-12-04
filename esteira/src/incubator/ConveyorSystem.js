/**
 * Esteiras lisas com abas, túneis de vidro com pontos de luz, papéis soltos à
 * entrada, cubos de vidro em circulação, pastilhas nas saídas e chão.
 * Papéis e pontos de luz são animados inteiramente na GPU.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { flatProfile, sweep } from '../geometry/sweep.js';
import { BELT, LAYOUT, PALETTE } from './config.js?v=7';
import { Path } from './path.js?v=7';
import { plan, prism } from './shapes.js?v=7';

const { smoothstep } = THREE.MathUtils;
const AZUL = 'vec3(.001, .156, .888)'; // #036ef2 em linear
const INDIGO = 'vec3(.001, .008, .11)'; // #04165d em linear

export function createPaths() {
  const height = BELT.height;
  const circuit = new Path(LAYOUT.circuit.points, { radius: LAYOUT.circuit.radius, closed: true, height });
  const entry = new Path(LAYOUT.entry.points, { height: height - 0.004, fadeIn: LAYOUT.entry.fadeIn });
  const exitDone = new Path(LAYOUT.exitDone.points, { height: height - 0.006, fadeOut: LAYOUT.exitDone.fadeOut });
  const exitArchive = new Path(LAYOUT.exitArchive.points, { height: height - 0.008, fadeOut: LAYOUT.exitArchive.fadeOut });
  const hold = new Path(LAYOUT.hold.points, { radius: LAYOUT.hold.radius, height: height - 0.002 });
  return { circuit, entry, exitDone, exitArchive, hold };
}

const mirror = (points) => points.map(([x, y]) => [-x, y]).reverse();

/** Verdadeiro quando o ponto está coberto por uma estação. */
export const insideStation = (x, z) => LAYOUT.stations.some((station) => {
  const centers = station.pillars ? station.pillars.map((dx) => station.x + dx) : [station.x];
  const turned = Math.abs(Math.sin(station.rotation)) > 0.5;
  const halfAlong = station.width / 2 + 0.15;
  return centers.some((cx) => Math.abs(x - cx) < (turned ? 1.3 : halfAlong)
    && Math.abs(z - station.z) < (turned ? halfAlong : 1.3));
});

/** Retira as abas que cairiam dentro de outra calha, para as junções ficarem abertas. */
function openJunctions(geometry, others) {
  const { array } = geometry.index;
  const position = geometry.attributes.position;
  const reach = (BELT.surfaceHalfWidth + 0.01) ** 2;
  const kept = [];
  for (let i = 0; i < array.length; i += 3) {
    const x = (position.getX(array[i]) + position.getX(array[i + 1]) + position.getX(array[i + 2])) / 3;
    const z = (position.getZ(array[i]) + position.getZ(array[i + 1]) + position.getZ(array[i + 2])) / 3;
    if (!others.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < reach)) kept.push(array[i], array[i + 1], array[i + 2]);
  }
  geometry.setIndex(kept);
  return geometry;
}

/** Calha: fundo azul, abas claras e faces laterais, sem juntas nem pernas. */
function createBelts(paths, materials) {
  const { halfWidth: W, surfaceHalfWidth: S, edge: E, height: H } = BELT;
  const inner = [[S, 0], [S, E]];
  const top = [[S, E], [W, E]];
  const outer = [[W, E], [W, -H + 0.002]];
  const groups = [
    [materials.belt, [[[-S, 0], [S, 0]]]],
    [materials.rail, [top, mirror(top)]],
    [materials.skirt, [inner, mirror(inner), outer, mirror(outer)]],
  ];
  const list = Object.values(paths);
  const dots = new Map(list.map((path) => [path, Array.from(
    { length: Math.ceil(path.length / 0.08) + 1 }, (_, i) => path.sample(Math.min(path.length - 1e-4, i * 0.08)),
  )]));
  const group = new THREE.Group();
  for (const [material, profiles] of groups) {
    const parts = [];
    for (const path of list) {
      const others = list.filter((other) => other !== path).flatMap((other) => dots.get(other));
      for (const points of profiles) {
        const geometry = sweep(path, flatProfile(points), { step: 0.12 });
        parts.push(material === materials.belt ? geometry : openJunctions(geometry, others));
      }
    }
    const mesh = new THREE.Mesh(mergeGeometries(parts), material);
    parts.forEach((part) => part.dispose());
    mesh.receiveShadow = true;
    mesh.castShadow = material === materials.skirt;
    group.add(mesh);
  }
  return group;
}

/** Caixas de vidro sobre a linha, com arestas azuis e pontos de luz em fila lá dentro. */
function createTunnels(materials, uniforms) {
  const group = new THREE.Group();
  const roof = 1.12;
  const width = 1.3;
  const start = [];
  const along = [];
  const local = [];

  for (const [x0, z0, x1, z1] of LAYOUT.tunnels) {
    const length = Math.hypot(x1 - x0, z1 - z0);
    const geometry = new THREE.BoxGeometry(length, roof - 0.1, width);
    const tunnel = new THREE.Group();
    tunnel.position.set((x0 + x1) / 2, (roof + 0.1) / 2, (z0 + z1) / 2);
    tunnel.rotation.y = Math.atan2(-(z1 - z0), x1 - x0);
    const glass = new THREE.Mesh(geometry, materials.glass);
    glass.renderOrder = 4;
    const cover = new THREE.Mesh(new THREE.PlaneGeometry(length, width).rotateX(-Math.PI / 2), materials.glassTop);
    cover.position.y = (roof - 0.1) / 2 + 0.004;
    cover.renderOrder = 5;
    const rim = new THREE.LineSegments(new THREE.EdgesGeometry(geometry), materials.glassRim);
    rim.renderOrder = 5;
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(length + 1.6, 2.6).rotateX(-Math.PI / 2), materials.pool);
    pool.position.y = -tunnel.position.y + BELT.height + 0.02;
    pool.renderOrder = 2;
    tunnel.add(glass, cover, rim, pool);
    group.add(tunnel);

    const ux = (x1 - x0) / length;
    const uz = (z1 - z0) / length;
    const columns = Math.max(2, Math.round(length / 0.33));
    for (let i = 0; i < columns; i++) {
      for (let lane = -1; lane <= 1; lane++) {
        for (let level = 0; level < 3; level++) {
          start.push(x0, z0, length);
          along.push(ux, uz);
          local.push((i / columns) * length, level, lane);
        }
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(local, 3));
  geometry.setAttribute('aStart', new THREE.Float32BufferAttribute(start, 3));
  geometry.setAttribute('aAlong', new THREE.Float32BufferAttribute(along, 2));
  const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec3 aStart;
      attribute vec2 aAlong;
      uniform float uTime, uHeight;
      varying float vA;
      void main() {
        float len = aStart.z;
        float s = mod( position.x + uTime * .46, len );
        float id = floor( position.x * 3. + .5 );
        float wave = .5 + .5 * sin( id * 2.4 + position.z * 1.7 );
        bool ground = position.y < .5;
        float y = ground ? .13 : .34 + ( position.y - 1. ) * .28 + wave * .13;
        vec2 xz = aStart.xy + aAlong * s + vec2( -aAlong.y, aAlong.x ) * position.z * .38;
        vA = ( ground ? .4 : 1. ) * ( .4 + .6 * wave ) * smoothstep( 0., .22, s ) * ( 1. - smoothstep( len - .22, len, s ) );
        gl_Position = projectionMatrix * viewMatrix * vec4( xz.x, y, xz.y, 1. );
        gl_PointSize = uHeight * .5 * projectionMatrix[ 1 ][ 1 ] * ( ground ? .3 : .27 ) / gl_Position.w;
      }`,
    fragmentShader: /* glsl */ `
      varying float vA;
      void main() {
        float d = length( gl_PointCoord - .5 ) * 2.;
        if ( d > 1. ) discard;
        float c = smoothstep( .5, .15, d ), h = pow( 1. - d, 2. );
        gl_FragColor = vec4( mix( vec3( .1, .35, 1. ), ${AZUL}, c ), min( 1., c * .9 + h * .4 ) * vA );
        #include <colorspace_fragment>
      }`,
  }));
  points.frustumCulled = false;
  points.renderOrder = 3;
  const size = new THREE.Vector2();
  points.onBeforeRender = (renderer) => { uniforms.uHeight.value = renderer.getDrawingBufferSize(size).y; };
  group.add(points);
  return group;
}

/** Papéis soltos (ideias em bruto) que se arrumam ao chegar ao vidro da Submissão. */
function createFragments(count, uniforms) {
  const base = new THREE.PlaneGeometry(0.12, 0.085);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = base.index;
  geometry.setAttribute('position', base.attributes.position);
  geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(
    new Float32Array(count * 4).map(() => Math.random()), 4,
  ));
  geometry.instanceCount = count;
  const [[from], [to]] = LAYOUT.entry.points;
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms,
    side: THREE.DoubleSide,
    transparent: true,
    vertexShader: /* glsl */ `
      attribute vec4 seed;
      uniform float uTime;
      varying vec3 vCol;
      varying float vA;
      mat3 rot( vec3 a, float t ) {
        float c = cos( t ), s = sin( t ), o = 1. - c;
        return mat3(
          o*a.x*a.x+c, o*a.x*a.y+a.z*s, o*a.x*a.z-a.y*s,
          o*a.x*a.y-a.z*s, o*a.y*a.y+c, o*a.y*a.z+a.x*s,
          o*a.x*a.z+a.y*s, o*a.y*a.z-a.x*s, o*a.z*a.z+c );
      }
      void main() {
        float t = fract( seed.x + uTime * .045 );
        float x = mix( ${(from - 1.5).toFixed(2)}, ${(to + 0.9).toFixed(2)}, t );
        float calm = smoothstep( ${(to - 1.6).toFixed(2)}, ${(to + 0.2).toFixed(2)}, x );
        float lift = seed.y * seed.y * .95 * ( 1. - .5 * calm );
        vec3 p = vec3( x, .2 + mix( lift, seed.y * .55, calm ), ( seed.z - .5 ) * mix( 1.35, .95, calm ) );
        p.y += sin( uTime * 1.6 + seed.w * 40. ) * .04 * ( 1. - calm );
        p.z += sin( uTime * .9 + seed.y * 30. ) * .06 * ( 1. - calm );
        mat3 r = rot( normalize( seed.wyz - .5 + vec3( .001 ) ), seed.w * 6.28 + uTime * ( .5 + seed.z * 1.4 ) );
        float s = mix( .45, 1.25, seed.w ) * ( 1. - .55 * calm );
        float d = abs( dot( r * vec3( 0., 0., 1. ), normalize( vec3( -.4, .8, -.45 ) ) ) );
        float pick = fract( seed.x * 7. );
        vec3 paper = pick < .3 ? ${INDIGO} : pick < .75 ? ${AZUL} : vec3( .3, .55, 1. );
        vCol = mix( paper * ( .5 + .55 * d ), ${AZUL}, calm * .8 );
        vA = smoothstep( 0., .25, t ) * ( 1. - smoothstep( .94, 1., t ) );
        gl_Position = projectionMatrix * viewMatrix * vec4( p + r * ( position * s ), 1. );
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vCol;
      varying float vA;
      void main() {
        gl_FragColor = vec4( vCol, vA );
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  return mesh;
}

/** Cubos de vidro que circulam entre os projetos; encolhem quando um projeto lhes passa perto. */
function createCubes(paths, materials) {
  const loops = [
    { path: paths.circuit, count: 34, speed: 0.4 },
    { path: paths.hold, count: 11, speed: 0.3 },
  ];
  const total = loops.reduce((sum, loop) => sum + loop.count, 0);
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), materials.cube, total);
  mesh.frustumCulled = false;
  const dummy = new THREE.Object3D();
  const sample = {};
  return {
    mesh,
    update(time, obstacles) {
      let k = 0;
      for (const { path, count, speed } of loops) {
        for (let i = 0; i < count; i++) {
          const p = path.sample(((i / count) * path.length + time * speed) % path.length, sample);
          let near = Infinity;
          for (const { x, z } of obstacles) near = Math.min(near, Math.hypot(p.x - x, p.z - z));
          dummy.position.set(p.x, BELT.height + 0.1, p.z);
          dummy.rotation.y = Math.atan2(-p.tz, p.tx);
          dummy.scale.setScalar(smoothstep(near, 0.5, 0.85));
          dummy.updateMatrix();
          mesh.setMatrixAt(k++, dummy.matrix);
        }
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

/** Pastilhas das saídas: azuis (implementados) e índigo (arquivados), dissolvem-se no fundo. */
function createChips(paths) {
  const lanes = [
    { path: paths.exitDone, count: 8, offsets: [0], color: new THREE.Color(PALETTE.accent), speed: 0.4 },
    { path: paths.exitArchive, count: 24, offsets: [-0.2, 0.2], color: new THREE.Color(PALETTE.indigo), speed: 0.35 },
  ];
  const total = lanes.reduce((sum, lane) => sum + lane.count, 0);
  const mesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.13, 0.03, 0.13), new THREE.MeshBasicMaterial({ toneMapped: false }), total,
  );
  mesh.frustumCulled = false;
  const background = new THREE.Color(PALETTE.background);
  const color = new THREE.Color();
  const dummy = new THREE.Object3D();
  const sample = {};
  function update(time) {
    let k = 0;
    for (const { path, count, offsets, color: base, speed } of lanes) {
      for (let i = 0; i < count; i++) {
        const s = ((i / count) * path.length + time * speed) % path.length;
        const p = path.sample(s, sample);
        const lane = offsets[i % offsets.length];
        const visible = smoothstep(s, 0.3, 0.7) * path.fadeAt(s);
        dummy.position.set(p.x - p.tz * lane, path.height + 0.025, p.z + p.tx * lane);
        dummy.scale.setScalar(visible > 0.06 ? 1 : 0);
        dummy.updateMatrix();
        mesh.setMatrixAt(k, dummy.matrix);
        mesh.setColorAt(k++, color.copy(background).lerp(base, visible));
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
  }
  update(0);
  return { mesh, update };
}

/** Chão que só recebe sombra azul, e placas claras sob a ponte. */
function createFloor(materials) {
  const group = new THREE.Group();
  const material = new THREE.ShadowMaterial({ color: 0x0b3fae, opacity: 0.34, depthWrite: false });
  material.customProgramCacheKey = () => 'incubator-floor';
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = 'varying vec3 vFloor;\n' + shader.vertexShader.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\nvFloor = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;',
    );
    // as sombras desvanecem-se com a distância, como os ramais
    shader.fragmentShader = 'varying vec3 vFloor;\n' + shader.fragmentShader.replace(
      '#include <tonemapping_fragment>',
      `float reach = length( ( vFloor.xz - vec2( 0.0, -1.6 ) ) / vec2( 15.0, 10.5 ) );
       gl_FragColor.a *= 1.0 - smoothstep( 0.6, 1.0, reach );
       #include <tonemapping_fragment>`,
    );
  };
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 44).rotateX(-Math.PI / 2), material);
  floor.position.y = -0.01;
  floor.renderOrder = -2;
  floor.receiveShadow = true;
  const plates = new THREE.Mesh(mergeGeometries([
    prism(plan(-1.5, -1.65, 4.9, 1.7, 0.35), 0, 0.04, 0),
    prism(plan(-8.3, -1.6, -2.2, 1.6, 0.35), 0, 0.035, 0),
    prism(plan(5.5, -1.6, 8.3, 1.6, 0.35), 0, 0.035, 0),
  ]), materials.plate);
  plates.receiveShadow = true;
  group.add(floor, plates);
  return group;
}

export function createConveyorSystem(paths, materials, { fragments }) {
  const group = new THREE.Group();
  group.name = 'ConveyorSystem';
  const uniforms = { uTime: { value: 12 }, uHeight: { value: 800 } };
  const chips = createChips(paths);
  const cubes = createCubes(paths, materials);
  cubes.update(12, []);
  group.add(
    createBelts(paths, materials),
    createTunnels(materials, uniforms),
    createFloor(materials),
    createFragments(fragments, uniforms),
    cubes.mesh,
    chips.mesh,
  );
  return {
    group,
    /** @param {Array<{x:number,z:number}>} obstacles posições dos projetos na linha */
    update(time, obstacles) {
      uniforms.uTime.value = time + 12;
      chips.update(time);
      cubes.update(time, obstacles);
    },
  };
}
