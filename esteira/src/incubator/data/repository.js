/**
 * Fonte única dos projetos. A cena e os painéis só conhecem o repositório; para
 * ligar à InnovaBiz basta passar `createApiSource(url)` em vez da demonstração.
 *
 * @typedef {import('../types').Project} Project
 * @typedef {import('../types').ProjectSource} ProjectSource
 */
import { PROJECTS } from './projects.js?v=7';
import { getStage } from './incubation-stages.js?v=7';

const text = (value, fallback = '') => (typeof value === 'string' ? value.trim() : fallback);

/**
 * Valida e limpa um registo vindo de fora. Devolve null quando não é utilizável.
 * @returns {Project | null}
 */
export function normalizeProject(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = text(String(raw.id ?? ''));
  const title = text(raw.title);
  const stage = text(raw.stage);
  if (!id || !title || !getStage(stage)) return null;
  const progress = Number(raw.progress);
  const contributors = Array.isArray(raw.contributors) ? raw.contributors : [];
  return {
    id,
    title,
    description: text(raw.description),
    stage,
    status: text(raw.status) || 'em-curso',
    progress: Number.isFinite(progress) ? Math.round(Math.min(100, Math.max(0, progress))) : 0,
    createdAt: text(raw.createdAt),
    contributors: contributors
      .filter((c) => c && typeof c === 'object' && text(c.name))
      .map((c, i) => ({
        id: text(String(c.id ?? '')) || `${id}-c${i}`,
        name: text(c.name),
        role: text(c.role),
        contribution: text(c.contribution),
        ...(text(c.avatar) ? { avatar: text(c.avatar) } : {}),
      })),
  };
}

/** @type {ProjectSource} */
export const demoSource = {
  fetchProjects: async () => structuredClone(PROJECTS),
};

/**
 * @param {string} url  endpoint que devolve um array de projetos (ou `{ data: [] }`)
 * @returns {ProjectSource}
 */
export function createApiSource(url, { headers, fetchImpl } = {}) {
  return {
    async fetchProjects({ signal } = {}) {
      const request = fetchImpl ?? globalThis.fetch.bind(globalThis);
      const response = await request(url, { headers: { Accept: 'application/json', ...headers }, signal });
      if (!response.ok) throw new Error(`Pedido de projetos falhou (${response.status})`);
      const body = await response.json();
      const list = Array.isArray(body) ? body : body?.data;
      if (!Array.isArray(list)) throw new Error('Resposta de projetos num formato inesperado');
      return list;
    },
  };
}

/**
 * @param {ProjectSource} [source]
 * @returns {import('../types').ProjectRepository}
 */
export function createProjectRepository(source = demoSource) {
  let projects = [];
  const listeners = new Set();

  return {
    /** Carrega (ou volta a carregar) e avisa quem estiver inscrito. */
    async load() {
      const raw = await source.fetchProjects();
      const seen = new Set();
      projects = [];
      for (const item of raw) {
        const project = normalizeProject(item);
        if (!project || seen.has(project.id)) {
          console.warn('[incubadora] registo de projeto ignorado (inválido ou repetido)', item?.id);
          continue;
        }
        seen.add(project.id);
        projects.push(project);
      }
      listeners.forEach((listener) => listener(projects));
      return projects;
    },
    getAll: () => projects,
    getById: (id) => projects.find((p) => p.id === id) ?? null,
    getByStage: (stage) => projects.filter((p) => p.stage === stage),
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
