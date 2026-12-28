/** The journey's texts. They live here because the app has no such screens: in the app, `t()` and the locale files. */

const en = {
  waiting: (count: number) =>
    count === 1
      ? "1 request waits for your decision."
      : `${count} requests wait for your decision.`,
  team: "Team",
  allTeams: "All teams",
  review: "Review",
  reviewOf: (title: string) => `Review ${title}`,
  columns: { request: "Request", team: "Team", amount: "Amount" },
  noneInTeam: (team: string) => `Nothing waits for you in ${team}`,
  othersWait: (count: number) =>
    count === 1
      ? "1 request still waits for you in another team."
      : `${count} requests still wait for you in other teams.`,
  seeAllWaiting: "See all that wait",
  noneAtAll: "Nothing waits for your decision",
  noneAtAllText: "A request shows here when it needs you.",
  consult: "Consult all requests",
  status: { waiting: "Waiting", approved: "Approved", returned: "Returned" },
  requestedBy: (name: string, team: string) => `${name}, ${team}`,
  amount: "Amount",
  requester: "Requested by",
  number: "Number",
  why: "Why it is needed",
  items: "What will be bought",
  item: "Item",
  subtotal: "Subtotal",
  total: "Total",
  decision: "Your decision",
  approve: "Approve",
  approveConfirm: {
    title: "Approve this request?",
    ok: "Approve request",
    noAnswer:
      "It may have been approved. Open the request again to check before approving once more.",
  },
  return: "Return",
  reason: "What needs to be adjusted",
  reasonError: "Say what needs to be adjusted.",
  returnOk: "Return request",
  cancel: "Cancel",
  returnNoAnswer:
    "Open the request in another tab to check before sending again.",
  you: {
    approved: "You approved this request",
    returned: "You returned this request",
  },
  other: {
    approved: (name: string) => `${name} approved this request`,
    returned: (name: string) => `${name} returned this request`,
  },
  notRecorded: "Your decision was not recorded",
  taken: "This request had already been decided.",
  forbidden: "You can no longer decide this request.",
  unsent: "What you had written, not sent",
  notYours: "Another person decides this request",
  notYoursText: "You can read it, but the decision is not yours.",
  next: "Next for you",
  nextIn: (team: string) => `Next for you in ${team}`,
  openNext: "Open next request",
  backToQueue: "Back to the queue",
  nothingElse: "Nothing else waits for your decision.",
};

const pt: typeof en = {
  waiting: (count) =>
    count === 1
      ? "1 pedido espera a sua decisão."
      : `${count} pedidos esperam a sua decisão.`,
  team: "Equipe",
  allTeams: "Todas as equipes",
  review: "Analisar",
  reviewOf: (title) => `Analisar ${title}`,
  columns: { request: "Pedido", team: "Equipe", amount: "Valor" },
  noneInTeam: (team) => `Nada espera você em ${team}`,
  othersWait: (count) =>
    count === 1
      ? "1 pedido ainda espera você em outra equipe."
      : `${count} pedidos ainda esperam você em outras equipes.`,
  seeAllWaiting: "Ver todos que esperam",
  noneAtAll: "Nada espera a sua decisão",
  noneAtAllText: "Um pedido aparece aqui quando precisa de você.",
  consult: "Consultar todos os pedidos",
  status: {
    waiting: "Aguardando",
    approved: "Aprovado",
    returned: "Devolvido",
  },
  requestedBy: (name, team) => `${name}, ${team}`,
  amount: "Valor",
  requester: "Solicitante",
  number: "Número",
  why: "Por que é necessário",
  items: "O que será comprado",
  item: "Item",
  subtotal: "Subtotal",
  total: "Total",
  decision: "Sua decisão",
  approve: "Aprovar",
  approveConfirm: {
    title: "Aprovar este pedido?",
    ok: "Aprovar pedido",
    noAnswer:
      "O pedido pode ter sido aprovado. Abra-o de novo para conferir antes de aprovar outra vez.",
  },
  return: "Devolver",
  reason: "O que precisa ser ajustado",
  reasonError: "Diga o que precisa ser ajustado.",
  returnOk: "Devolver pedido",
  cancel: "Cancelar",
  returnNoAnswer: "Abra o pedido em outra aba para conferir antes de reenviar.",
  you: {
    approved: "Você aprovou este pedido",
    returned: "Você devolveu este pedido",
  },
  other: {
    approved: (name) => `${name} aprovou este pedido`,
    returned: (name) => `${name} devolveu este pedido`,
  },
  notRecorded: "A sua decisão não foi registrada",
  taken: "Este pedido já tinha sido decidido.",
  forbidden: "Você não pode mais decidir este pedido.",
  unsent: "O que você escreveu, não enviado",
  notYours: "Outra pessoa decide este pedido",
  notYoursText: "Você pode ler, mas a decisão não é sua.",
  next: "Próximo para você",
  nextIn: (team) => `Próximo para você em ${team}`,
  openNext: "Abrir próximo pedido",
  backToQueue: "Voltar para a fila",
  nothingElse: "Nada mais espera a sua decisão.",
};

export const journeyCopy = (language: string) => (language === "pt" ? pt : en);
