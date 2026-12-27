/** The screen's texts and rows: the same for every identity. They live here because the app has no such screen. */

export type Status = "waiting" | "late" | "approved" | "returned" | "refused";

export interface PurchaseRequest {
  id: string;
  title: string;
  team: string;
  by: string;
  amount: number;
  due: string;
  status: Status;
}

const ROWS: Omit<PurchaseRequest, "title" | "team">[] = [
  {
    id: "2026-0418",
    by: "Helena Duarte",
    amount: 18400,
    due: "2026-12-26",
    status: "late",
  },
  {
    id: "2026-0421",
    by: "Rafael Monteiro",
    amount: 2350,
    due: "2026-12-28",
    status: "waiting",
  },
  {
    id: "2026-0422",
    by: "Maria Aparecida dos Santos Vasconcelos de Albuquerque",
    amount: 126900.5,
    due: "2026-12-28",
    status: "waiting",
  },
  {
    id: "2026-0415",
    by: "Joana Prates",
    amount: 940,
    due: "2027-01-04",
    status: "returned",
  },
  {
    id: "2026-0409",
    by: "Caio Benevides",
    amount: 7600,
    due: "2027-01-06",
    status: "approved",
  },
  {
    id: "2026-0402",
    by: "Lia Fontes",
    amount: 31200,
    due: "2027-01-08",
    status: "refused",
  },
];

const en = {
  nav: {
    label: "Purchasing",
    requests: "Requests",
    suppliers: "Suppliers",
    budget: "Budget",
    reports: "Reports",
  },
  crumb: "Purchasing",
  title: "Purchase requests",
  description: "What the teams need to buy and is waiting for a decision.",
  create: "New request",
  export: "Export",
  alertTitle: "One request is past its date",
  alertText:
    "Laboratory microscopes was due yesterday. The team cannot order until someone decides.",
  alertAction: "Go to the list",
  kpis: [
    "Waiting for you",
    "Days to decide",
    "Approved this month",
    "Returned",
  ],
  slices: {
    label: "Situation",
    all: "All",
    open: "To decide",
    done: "Decided",
  },
  search: "Search by title or number",
  clearSearch: "Clear search",
  filters: "Filters",
  team: "Team",
  found: (count: number) => `${count} requests found.`,
  clear: "Clear filters",
  done: "Done",
  none: "No request matches",
  noneText: "Try another title or number, or clear the filters.",
  columns: {
    title: "Request",
    team: "Team",
    amount: "Amount",
    due: "Decide by",
    status: "Situation",
  },
  status: {
    waiting: "Waiting",
    late: "Late",
    approved: "Approved",
    returned: "Returned",
    refused: "Refused",
  },
  actions: (title: string) => `Actions for ${title}`,
  open: "Open",
  remove: "Delete request",
  confirm: {
    title: "Delete this request?",
    text: (title: string) =>
      `${title} leaves the list for everyone, with its quotes and comments. This cannot be undone.`,
    ok: "Delete request",
  },
  form: {
    title: "New request",
    text: "It goes to the person who decides for your team.",
    what: "What needs to be bought",
    whatHint: "As the supplier calls it.",
    team: "Team",
    amount: "Estimated amount",
    amountError: "Enter an amount above zero.",
    why: "Why it is needed",
    urgent: "Work stops without it",
    urgentHint: "It goes to the top of the list.",
    cancel: "Cancel",
    send: "Send request",
    close: "Close",
  },
  teams: ["Laboratories", "Facilities", "Technology", "Library"],
  titles: [
    "Laboratory microscopes",
    "Projector for the auditorium",
    "Replacement of the storage servers and the yearly support contract",
    "Shelves for the reading room",
    "Licences for the design team",
    "Air conditioning for the archive",
  ],
};

const pt: typeof en = {
  nav: {
    label: "Compras",
    requests: "Pedidos",
    suppliers: "Fornecedores",
    budget: "Orçamento",
    reports: "Relatórios",
  },
  crumb: "Compras",
  title: "Pedidos de compra",
  description: "O que as equipes precisam comprar e espera uma decisão.",
  create: "Novo pedido",
  export: "Exportar",
  alertTitle: "Um pedido passou da data",
  alertText:
    "Microscópios do laboratório vencia ontem. A equipe não pode comprar até alguém decidir.",
  alertAction: "Ir para a lista",
  kpis: [
    "Esperando você",
    "Dias para decidir",
    "Aprovados no mês",
    "Devolvidos",
  ],
  slices: {
    label: "Situação",
    all: "Todos",
    open: "A decidir",
    done: "Decididos",
  },
  search: "Buscar por título ou número",
  clearSearch: "Limpar busca",
  filters: "Filtros",
  team: "Equipe",
  found: (count) => `${count} pedidos encontrados.`,
  clear: "Limpar filtros",
  done: "Pronto",
  none: "Nenhum pedido encontrado",
  noneText: "Tente outro título ou número, ou limpe os filtros.",
  columns: {
    title: "Pedido",
    team: "Equipe",
    amount: "Valor",
    due: "Decidir até",
    status: "Situação",
  },
  status: {
    waiting: "Aguardando",
    late: "Atrasado",
    approved: "Aprovado",
    returned: "Devolvido",
    refused: "Recusado",
  },
  actions: (title) => `Ações de ${title}`,
  open: "Abrir",
  remove: "Excluir pedido",
  confirm: {
    title: "Excluir este pedido?",
    text: (title) =>
      `${title} sai da lista de todos, com os orçamentos e os comentários. Não há como desfazer.`,
    ok: "Excluir pedido",
  },
  form: {
    title: "Novo pedido",
    text: "Vai para a pessoa que decide pela sua equipe.",
    what: "O que precisa ser comprado",
    whatHint: "Como o fornecedor chama.",
    team: "Equipe",
    amount: "Valor estimado",
    amountError: "Informe um valor acima de zero.",
    why: "Por que é necessário",
    urgent: "O trabalho para sem isso",
    urgentHint: "Vai para o topo da lista.",
    cancel: "Cancelar",
    send: "Enviar pedido",
    close: "Fechar",
  },
  teams: ["Laboratórios", "Infraestrutura", "Tecnologia", "Biblioteca"],
  titles: [
    "Microscópios do laboratório",
    "Projetor para o auditório",
    "Substituição dos servidores de armazenamento e contrato anual de suporte",
    "Estantes para a sala de leitura",
    "Licenças para a equipe de design",
    "Ar-condicionado para o arquivo",
  ],
};

const TEAM_OF_ROW = [0, 1, 2, 3, 2, 1];

export function copyFor(language: string) {
  const copy = language === "pt" ? pt : en;
  const rows: PurchaseRequest[] = ROWS.map((row, index) => ({
    ...row,
    title: copy.titles[index],
    team: copy.teams[TEAM_OF_ROW[index]],
  }));
  return { copy, rows };
}

export type Copy = typeof en;
