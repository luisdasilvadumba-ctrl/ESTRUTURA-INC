/**
 * Textos e enquadramentos do interior de cada estação (conteúdo demonstrativo).
 * `view` é a câmara: [posição, ponto para onde olha], em unidades da sala.
 */
export const INTERIORS = Object.freeze({
  submissao: {
    title: 'Receção de ideias',
    photo: [85, 115, 570],
    topics: [
      { title: 'Registo da ideia', text: 'Cada proposta entra com o problema, a equipa e o público a que se destina. O registo demora cerca de dez minutos.', view: [[0.2, 1.75, 2.6], [0.1, 1.35, -6]] },
      { title: 'Arquivo de projetos', text: 'As ideias ficam guardadas e identificadas. Nenhuma se perde, mesmo quando ainda não é o momento certo.', view: [[0.9, 1.6, 0.6], [-3.6, 1.45, -4.6]] },
      { title: 'Apoio à candidatura', text: 'A equipa da incubadora ajuda a completar a informação em falta antes de a proposta seguir para avaliação.', view: [[0.1, 1.7, 1.2], [2.5, 1.2, -2.4]] },
    ],
  },
  avaliacao: {
    title: 'Sala de análise',
    photo: [90, 245, 400],
    topics: [
      { title: 'Análise de viabilidade', text: 'Cada projeto passa pelos mesmos critérios: problema, solução, equipa, mercado e execução.', view: [[0.2, 1.75, 2.6], [0.1, 1.35, -6]] },
      { title: 'Painel de avaliadores', text: 'Especialistas da TIS e parceiros pontuam a proposta e registam as suas recomendações.', view: [[0.9, 1.7, 0.4], [-3.6, 1.5, -3.8]] },
      { title: 'Decisão e retorno', text: 'A equipa recebe sempre uma resposta fundamentada, com os próximos passos ou os pontos a melhorar.', view: [[-0.6, 1.75, 0.2], [0.2, 1.9, -11]] },
    ],
  },
  desenvolvimento: {
    title: 'Oficina de protótipos',
    photo: [370, 465, 295],
    topics: [
      { title: 'Engenharia TIS', text: 'Engenheiros trabalham lado a lado com a equipa para transformar a ideia num primeiro protótipo.', view: [[0.2, 1.75, 2.6], [0.1, 1.35, -6]] },
      { title: 'Construção por ciclos', text: 'O produto avança em ciclos curtos: construir, mostrar, corrigir e voltar a construir.', view: [[0.8, 1.9, -0.4], [-1.9, 1.15, -4.4]] },
      { title: 'Mentoria de negócio', text: 'Em paralelo, mentores ajudam a definir o modelo de negócio, os custos e o primeiro cliente.', view: [[-0.8, 1.7, 0.6], [3.6, 1.35, -3.6]] },
    ],
  },
  validacao: {
    title: 'Laboratório de testes',
    photo: [85, 115, 570],
    topics: [
      { title: 'Prova de conceito', text: 'O protótipo é posto à prova num cenário real, com um cliente e objetivos definidos à partida.', view: [[0.2, 1.75, 2.6], [0.1, 1.35, -6]] },
      { title: 'Testes com utilizadores', text: 'Pessoas reais usam a solução. O que fazem conta mais do que o que dizem.', view: [[0.8, 1.6, 0.4], [-2.8, 1.2, -3.2]] },
      { title: 'Resultados medidos', text: 'Os dados confirmam ou corrigem as hipóteses, e só então o projeto avança para operação.', view: [[-0.8, 1.6, 0.2], [2.8, 1.25, -3.2]] },
    ],
  },
  implementacao: {
    title: 'Centro de operação',
    photo: [290, 215, 360],
    topics: [
      { title: 'Entrada em operação', text: 'A solução é instalada no cliente, com plano de lançamento e responsáveis definidos.', view: [[0.2, 1.75, 2.6], [0.1, 1.35, -6]] },
      { title: 'Infraestrutura e segurança', text: 'A TIS assegura alojamento, monitorização e proteção dos dados durante o arranque.', view: [[0.9, 1.65, 0.4], [-3.4, 1.4, -4.2]] },
      { title: 'Acompanhamento', text: 'Métricas e reuniões regulares ajudam a equipa a crescer e a preparar os próximos clientes.', view: [[-0.7, 1.75, 1.2], [2.8, 0.9, -3]] },
    ],
  },
});
