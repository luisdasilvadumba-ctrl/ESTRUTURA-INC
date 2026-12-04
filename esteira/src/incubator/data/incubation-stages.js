/** Fases do processo de incubação e estados possíveis de um projeto. */

/** @type {ReadonlyArray<import('../types').IncubationStage>} */
export const STAGES = Object.freeze([
  {
    id: 'submissao',
    order: 1,
    name: 'Submissão da ideia',
    shortName: 'Submissão',
    description: 'A ideia é registada na incubadora com o problema que resolve, a equipa proponente e o público a que se destina.',
  },
  {
    id: 'avaliacao',
    order: 2,
    name: 'Avaliação',
    shortName: 'Avaliação',
    description: 'Um painel analisa a viabilidade, o potencial de mercado e o alinhamento com os objetivos da incubadora.',
  },
  {
    id: 'desenvolvimento',
    order: 3,
    name: 'Desenvolvimento',
    shortName: 'Desenvolvimento',
    description: 'A equipa constrói o protótipo com o apoio de mentores, definindo o produto e o modelo de negócio.',
  },
  {
    id: 'validacao',
    order: 4,
    name: 'Validação',
    shortName: 'Validação',
    description: 'A solução é testada com utilizadores reais e os resultados confirmam, ou corrigem, as hipóteses.',
  },
  {
    id: 'implementacao',
    order: 5,
    name: 'Implementação',
    shortName: 'Implementação',
    description: 'O projeto validado entra em operação, com plano de lançamento, métricas e acompanhamento.',
  },
]);

export const STATUSES = Object.freeze({
  'em-curso': { label: 'Em curso', color: '#0D9DDA' },
  'em-analise': { label: 'Em análise', color: '#CED4DA' },
  'em-espera': { label: 'Em espera', color: '#0070FB' },
  concluido: { label: 'Concluído', color: '#FFFFFF' },
});

export const getStage = (id) => STAGES.find((stage) => stage.id === id) ?? null;

export const getStatus = (id) => STATUSES[id] ?? { label: String(id), color: '#CED4DA' };
