/** Composição geral da cena e ciclo de vida do componente. */
import * as THREE from 'three';
import { COLORS, QUALITY } from './config.js';
import { createRoutes } from './ConveyorPath.js';
import { createMaterials, createCubeLightUniforms } from './materials.js';
import { createGlowTexture } from './textures.js';
import { createConveyorBelt } from './ConveyorBelt.js';
import { createConnections } from './Connections.js';
import { createMetallicPipes } from './MetallicPipes.js';
import { createSupportStructures } from './SupportStructures.js';
import { createConveyorCubes } from './ConveyorCubes.js';
import { createFloor } from './Floor.js';
import { createLighting } from './LightingSetup.js';
import { CameraController } from './CameraController.js';
import { createPostProcessing } from './PostProcessing.js';

function detectQuality() {
  const small = Math.min(window.innerWidth, window.innerHeight) < 600;
  const weak = (navigator.hardwareConcurrency || 8) <= 4;
  return small || weak ? 'low' : 'high';
}

export class Scene3D {
  constructor(container, options = {}) {
    const {
      quality = 'auto',
      respectReducedMotion = true,
      onContextLost,
      onContextRestored,
    } = options;
    this.container = container;
    this.quality = QUALITY[quality === 'auto' ? detectQuality() : quality];

    const renderer = new THREE.WebGLRenderer({
      antialias: false, // o MSAA é feito no alvo do pós-processamento
      alpha: false,
      powerPreference: 'high-performance',
    });
    renderer.setClearColor(0x000000, 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false; // a estrutura é estática
    renderer.shadowMap.needsUpdate = true;
    renderer.info.autoReset = false;
    this.renderer = renderer;

    const canvas = renderer.domElement;
    canvas.style.cssText = 'display:block;width:100%;height:100%;';
    canvas.setAttribute('aria-hidden', 'true');
    container.appendChild(canvas);

    const scene = new THREE.Scene();
    this.scene = scene;

    const routes = createRoutes();
    const cubeLight = createCubeLightUniforms();
    const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const { materials, beltTextures } = createMaterials({ cubeLight, anisotropy });
    const glowTexture = createGlowTexture();

    const belt = createConveyorBelt(routes.belt, materials, beltTextures);
    const connections = createConnections(materials, glowTexture);
    const pipes = createMetallicPipes(routes, materials, connections);
    const supports = createSupportStructures(routes, materials);
    const cubes = createConveyorCubes(routes.belt, cubeLight, glowTexture);
    const floor = createFloor(glowTexture);
    scene.add(floor.group, supports.group, belt.group, pipes.group, connections.group, cubes.group);
    const lighting = this.lighting = createLighting(scene, renderer, pipes.anchors, this.quality);

    this.animated = [belt, connections, pipes, cubes, lighting];

    this.cameraController = new CameraController(options.camera);
    this.camera = this.cameraController.camera;
    this.post = createPostProcessing(renderer, scene, this.camera, {
      ...this.quality,
      background: options.background ?? COLORS.background,
    });

    this.time = 0;
    this.lastTick = null;
    this.visible = true;
    this.disposed = false;
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, this.quality.maxPixelRatio);
    this.frameStats = { fps: 0, elapsed: 0, frames: 0, slow: 0 };
    /** gancho opcional chamado antes de cada render (usado pelos testes) */
    this.onFrame = null;

    this.reducedMotion = respectReducedMotion
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.playing = !this.reducedMotion;
    if (this.reducedMotion) this.cameraController.parallax = 0;

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);

    this.intersectionObserver = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      this.syncLoop();
    });
    this.intersectionObserver.observe(container);

    this.onVisibility = () => this.syncLoop();
    document.addEventListener('visibilitychange', this.onVisibility);

    this.onLost = (event) => {
      event.preventDefault();
      renderer.setAnimationLoop(null);
      onContextLost?.();
    };
    this.onRestored = () => {
      renderer.shadowMap.needsUpdate = true;
      this.syncLoop();
      onContextRestored?.();
    };
    canvas.addEventListener('webglcontextlost', this.onLost);
    canvas.addEventListener('webglcontextrestored', this.onRestored);

    this.tick = this.tick.bind(this);
    this.resize();
    this.syncLoop();
  }

  syncLoop() {
    if (this.disposed) return;
    const run = this.visible && !document.hidden;
    this.lastTick = null;
    this.renderer.setAnimationLoop(run ? this.tick : null);
  }

  resize() {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(width, height, false);
    this.post.resize(width, height, this.pixelRatio);
    this.cameraController.resize(width, height);
    this.renderFrame();
  }

  tick(now) {
    const raw = this.lastTick === null ? 1 / 60 : (now - this.lastTick) / 1000;
    this.lastTick = now;
    const dt = Math.min(raw, 0.05); // sem saltos após interrupções
    if (this.playing) this.time += dt;
    this.cameraController.update(dt, this.time);
    this.renderFrame();
    this.measure(raw);
  }

  renderFrame() {
    for (let i = 0; i < this.animated.length; i++) this.animated[i].update(this.time);
    this.onFrame?.();
    this.renderer.info.reset();
    this.post.render();
  }

  /** Mede o desempenho e reduz a resolução se o dispositivo não acompanhar. */
  measure(raw) {
    if (raw > 0.2) return; // separador em segundo plano, nao e lentidao da GPU
    const s = this.frameStats;
    s.elapsed += raw;
    s.frames += 1;
    if (s.elapsed < 1) return;
    s.fps = s.frames / s.elapsed;
    s.slow = s.fps < 45 ? s.slow + 1 : 0;
    s.elapsed = 0;
    s.frames = 0;
    if (s.slow >= 3 && this.pixelRatio > 1) {
      s.slow = 0;
      this.pixelRatio = Math.max(1, this.pixelRatio - 0.25);
      this.resize();
    }
  }

  /* ---------------- API pública ---------------- */

  play() { this.playing = true; }

  pause() { this.playing = false; }

  restart() {
    this.time = 0;
    this.renderFrame();
  }

  getStats() {
    const { render, memory } = this.renderer.info;
    return {
      fps: Math.round(this.frameStats.fps),
      calls: render.calls,
      triangles: render.triangles,
      geometries: memory.geometries,
      textures: memory.textures,
      pixelRatio: this.pixelRatio,
      time: this.time,
      playing: this.playing,
    };
  }

  dispose() {
    this.disposed = true;
    this.renderer.setAnimationLoop(null);
    this.resizeObserver.disconnect();
    this.intersectionObserver.disconnect();
    document.removeEventListener('visibilitychange', this.onVisibility);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('webglcontextlost', this.onLost);
    canvas.removeEventListener('webglcontextrestored', this.onRestored);
    this.cameraController.dispose();

    const geometries = new Set();
    const materials = new Set();
    const textures = new Set();
    this.scene.traverse((object) => {
      if (object.geometry) geometries.add(object.geometry);
      if (object.material) materials.add(object.material);
      if (object.isInstancedMesh) object.dispose();
    });
    materials.forEach((material) => {
      Object.values(material).forEach((value) => value?.isTexture && textures.add(value));
    });
    [...geometries, ...materials, ...textures].forEach((resource) => resource.dispose());
    this.lighting.dispose();
    this.post.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    canvas.remove();
  }
}
