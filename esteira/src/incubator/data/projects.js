/**
 * Projetos demonstrativos (pessoas e projetos fictícios).
 * Substituir por uma origem de API em repository.js quando existir.
 */

const person = (id, name, role, contribution) => ({ id, name, role, contribution });

/** @type {import('../types').Project[]} */
export const PROJECTS = [
  {
    id: 'IB-2026-001',
    title: 'AgroSensor',
    description: 'Sensores de baixo custo que medem a humidade do solo e avisam pequenos produtores, por SMS, de quando regar.',
    stage: 'desenvolvimento',
    status: 'em-curso',
    progress: 56,
    createdAt: '2026-03-12',
    contributors: [
      person('c01', 'Marta Figueiredo', 'Líder de projeto', 'Coordenação e contacto com cooperativas agrícolas'),
      person('c02', 'Edson Quissanga', 'Engenheiro eletrónico', 'Desenho e montagem dos sensores'),
      person('c03', 'Inês Carvalho', 'Programadora', 'Plataforma de alertas e painel de leituras'),
    ],
  },
  {
    id: 'IB-2026-002',
    title: 'Saúde na Aldeia',
    description: 'Teleconsulta assíncrona para postos de saúde rurais, que funciona mesmo com ligação intermitente.',
    stage: 'validacao',
    status: 'em-curso',
    progress: 74,
    createdAt: '2026-01-20',
    contributors: [
      person('c04', 'Helena Domingos', 'Médica consultora', 'Protocolos clínicos e triagem'),
      person('c05', 'Rui Nogueira', 'Arquiteto de software', 'Sincronização sem ligação permanente'),
    ],
  },
  {
    id: 'IB-2026-003',
    title: 'Recicla+',
    description: 'Rede de pontos de recolha com recompensas para famílias que separam resíduos.',
    stage: 'avaliacao',
    status: 'em-analise',
    progress: 28,
    createdAt: '2026-09-04',
    contributors: [
      person('c06', 'Joana Baptista', 'Promotora', 'Conceito e estudo de bairro'),
      person('c07', 'Paulo Sebastião', 'Logística', 'Rotas de recolha e parceiros'),
      person('c08', 'Cátia Lopes', 'Designer', 'Identidade e materiais de sensibilização'),
    ],
  },
  {
    id: 'IB-2026-004',
    title: 'EduMentor',
    description: 'Plataforma que liga estudantes do ensino secundário a mentores universitários.',
    stage: 'submissao',
    status: 'em-analise',
    progress: 8,
    createdAt: '2026-11-18',
    contributors: [
      person('c09', 'André Kiala', 'Promotor', 'Proposta inicial e entrevistas a alunos'),
      person('c10', 'Sofia Mendes', 'Pedagoga', 'Modelo de acompanhamento'),
    ],
  },
  {
    id: 'IB-2026-005',
    title: 'Mercado Local',
    description: 'Catálogo digital partilhado para vendedores de mercado receberem encomendas por telemóvel.',
    stage: 'implementacao',
    status: 'concluido',
    progress: 100,
    createdAt: '2025-10-07',
    contributors: [
      person('c11', 'Domingas Pereira', 'Líder de projeto', 'Gestão do lançamento'),
      person('c12', 'Tiago Alves', 'Programador', 'Aplicação móvel e pagamentos na entrega'),
      person('c13', 'Neusa Tavares', 'Comunidade', 'Formação dos vendedores'),
    ],
  },
  {
    id: 'IB-2026-006',
    title: 'Energia Solar Partilhada',
    description: 'Quiosques solares de carregamento geridos por cooperativas de jovens.',
    stage: 'desenvolvimento',
    status: 'em-espera',
    progress: 41,
    createdAt: '2026-05-25',
    contributors: [
      person('c14', 'Manuel Cassoma', 'Engenheiro de energia', 'Dimensionamento dos painéis e baterias'),
      person('c15', 'Beatriz Rocha', 'Finanças', 'Modelo de receitas e candidatura a fundos'),
    ],
  },
  {
    id: 'IB-2026-007',
    title: 'AcessoJá',
    description: 'Mapa colaborativo de acessibilidade em edifícios públicos para pessoas com mobilidade reduzida.',
    stage: 'avaliacao',
    status: 'em-curso',
    progress: 33,
    createdAt: '2026-08-14',
    contributors: [
      person('c16', 'Lúcia Fernandes', 'Promotora', 'Levantamento no terreno'),
      person('c17', 'Gonçalo Pinto', 'Programador', 'Mapa e recolha de contributos'),
    ],
  },
  {
    id: 'IB-2026-008',
    title: 'Oficina Digital',
    description: 'Gestão de encomendas e stock para pequenas oficinas de costura e carpintaria.',
    stage: 'desenvolvimento',
    status: 'em-curso',
    progress: 63,
    createdAt: '2026-04-02',
    contributors: [
      person('c18', 'Filomena Santos', 'Líder de projeto', 'Requisitos com as oficinas-piloto'),
      person('c19', 'Kiari Mateus', 'Designer de produto', 'Protótipo e testes de utilização'),
      person('c20', 'Vasco Moreira', 'Programador', 'Aplicação e cópias de segurança'),
    ],
  },
  {
    id: 'IB-2026-009',
    title: 'Água Segura',
    description: 'Kit de análise da qualidade da água com registo fotográfico dos resultados.',
    stage: 'submissao',
    status: 'em-espera',
    progress: 5,
    createdAt: '2026-11-27',
    contributors: [
      person('c21', 'Teresa Chilombo', 'Química', 'Reagentes e procedimento de análise'),
    ],
  },
];
