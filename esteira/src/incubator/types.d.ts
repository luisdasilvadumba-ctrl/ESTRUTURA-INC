/**
 * Tipos da incubadora. O projeto não tem compilação: estes tipos servem o editor
 * (via JSDoc) e documentam o contrato esperado de uma futura API da InnovaBiz.
 */

export type StageId =
  | 'submissao'
  | 'avaliacao'
  | 'desenvolvimento'
  | 'validacao'
  | 'implementacao';

export type StatusId = 'em-curso' | 'em-analise' | 'em-espera' | 'concluido';

export interface Contributor {
  id: string;
  name: string;
  role: string;
  contribution: string;
  /** URL http(s) ou caminho relativo; sem ele são mostradas as iniciais. */
  avatar?: string;
}

export interface Project {
  id: string;
  title: string;
  description: string;
  /** um dos StageId */
  stage: string;
  /** um dos StatusId; valores desconhecidos são mostrados tal como chegam */
  status: string;
  /** 0 a 100 */
  progress: number;
  /** data ISO 8601 da submissão */
  createdAt: string;
  contributors: Contributor[];
}

export interface IncubationStage {
  id: StageId;
  order: number;
  name: string;
  description: string;
}

/** Origem de dados: implementar `fetchProjects` é tudo o que uma API precisa. */
export interface ProjectSource {
  fetchProjects(options?: { signal?: AbortSignal }): Promise<unknown[]>;
}

export interface ProjectRepository {
  load(): Promise<Project[]>;
  getAll(): Project[];
  getById(id: string): Project | null;
  getByStage(stage: string): Project[];
  subscribe(listener: (projects: Project[]) => void): () => void;
}
