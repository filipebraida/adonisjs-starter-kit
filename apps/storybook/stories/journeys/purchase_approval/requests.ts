import { copyFor } from "../../content/purchase_requests_copy";
import { journeyCopy } from "./copy";
import type { QueuePageProps } from "./queue_page";
import type { RequestPageProps } from "./request_page";

/**
 * The fake data and the rules of this example only: who decides which request,
 * that approving is final, that returning asks for a reason, that a decided request leaves the queue.
 * None of them is a convention of the kit. `createDesk` stands in for the server and
 * gives each story its own: in the app, queries, a policy and actions.
 */

const TEAMS = ["laboratories", "facilities", "technology", "library"];

const DETAILS: Record<
  string,
  { why: Text; items: { name: Text; quantity: number; price: number }[] }
> = {
  "2026-0418": {
    why: {
      en: "Two of the six microscopes no longer focus and two others have been out of use since the last class. Groups of five share each one that is left, and part of the class only watches.",
      pt: "Dois dos seis microscópios não focam mais e outros dois estão parados desde a última turma. Cada um dos que restam é dividido por cinco alunos, e parte da turma só observa.",
    },
    items: [
      {
        name: {
          en: "Binocular microscope, LED light",
          pt: "Microscópio binocular, luz de LED",
        },
        quantity: 4,
        price: 4600,
      },
    ],
  },
  "2026-0421": {
    why: {
      en: "The projector in the auditorium turns off by itself after a few minutes. The one we borrow is not always free.",
      pt: "O projetor do auditório desliga sozinho depois de alguns minutos. O que pegamos emprestado nem sempre está livre.",
    },
    items: [
      { name: { en: "Projector", pt: "Projetor" }, quantity: 1, price: 2100 },
      {
        name: { en: "Ceiling mount", pt: "Suporte de teto" },
        quantity: 1,
        price: 250,
      },
    ],
  },
  "2026-0422": {
    why: {
      en: "The two servers that keep the shared files are full, and the manufacturer no longer sells disks for them. The support contract covers parts and visits for the new ones.",
      pt: "Os dois servidores que guardam os arquivos compartilhados estão cheios, e o fabricante não vende mais discos para eles. O contrato de suporte cobre peças e visitas para os novos.",
    },
    items: [
      {
        name: { en: "Storage server", pt: "Servidor de armazenamento" },
        quantity: 2,
        price: 48000,
      },
      {
        name: {
          en: "Support contract, one year",
          pt: "Contrato de suporte, um ano",
        },
        quantity: 1,
        price: 30900.5,
      },
    ],
  },
  "2026-0424": {
    why: {
      en: "What is left in the storeroom covers one more week of practical classes.",
      pt: "O que resta no almoxarifado cobre mais uma semana de aulas práticas.",
    },
    items: [
      {
        name: { en: "Gloves, box of 100", pt: "Luvas, caixa com 100" },
        quantity: 30,
        price: 18,
      },
      {
        name: { en: "Beaker, 250 ml", pt: "Béquer, 250 ml" },
        quantity: 24,
        price: 30,
      },
    ],
  },
  "2026-0426": {
    why: {
      en: "The readers at the front desk miss one code in three, and the loans are typed by hand.",
      pt: "Os leitores do balcão falham em um de cada três códigos, e os empréstimos são digitados à mão.",
    },
    items: [
      {
        name: { en: "Barcode reader", pt: "Leitor de código de barras" },
        quantity: 5,
        price: 380,
      },
    ],
  },
};

type Text = { en: string; pt: string };
type Outcome = "approved" | "returned";
type Decision = { outcome: Outcome; by: string | null; reason?: string };

const DECIDED_AT = "2026-12-28T14:10:00Z";

export type Desk = ReturnType<typeof createDesk>;

export function createDesk() {
  /** By number, which is only a stable order: the example has no priority. */
  const mine = new Set(["2026-0418", "2026-0421", "2026-0422", "2026-0424"]);
  const decisions = new Map<string, Decision>();

  // The page's language, as the server would know it.
  const texts = () => {
    const language = document.documentElement.lang === "pt" ? "pt" : "en";
    const { copy, rows } = copyFor(language);
    const teamOf = (key: string) => copy.teams[TEAMS.indexOf(key)];
    const all = rows
      .filter(({ id }) => id in DETAILS)
      .sort((a, b) => a.id.localeCompare(b.id))
      .map(({ id, title, team, by, amount }) => ({
        id,
        title,
        team,
        by,
        amount,
      }));
    return { language, all, teamOf } as const;
  };

  const waitingForMe = (team: string | null) => {
    const { all, teamOf } = texts();
    return all.filter(
      (request) =>
        mine.has(request.id) &&
        !decisions.has(request.id) &&
        (team === null || request.team === teamOf(team)),
    );
  };

  /** An unknown team in the address is no filter. */
  const teamIn = (query: URLSearchParams) => {
    const team = query.get("team");
    return team && TEAMS.includes(team) ? team : null;
  };

  return {
    queue(query: URLSearchParams): QueuePageProps {
      const { all, teamOf } = texts();
      const team = teamIn(query);
      return {
        requests: waitingForMe(team),
        team,
        teams: TEAMS.filter((key) =>
          all.some(({ id, team: of }) => mine.has(id) && of === teamOf(key)),
        ).map((key) => ({
          key,
          label: teamOf(key),
          waiting: waitingForMe(key).length,
        })),
        waiting: waitingForMe(null).length,
      };
    },

    request(id: string, query: URLSearchParams): RequestPageProps {
      const { language, all, teamOf } = texts();
      const team = teamIn(query);
      const decision = decisions.get(id);
      const others = waitingForMe(team).filter((other) => other.id !== id);
      const { why, items } = DETAILS[id];
      return {
        request: {
          ...all.find((request) => request.id === id)!,
          why: why[language],
          items: items.map((item) => ({ ...item, name: item.name[language] })),
          decision: decision
            ? { ...decision, reason: decision.reason ?? null, at: DECIDED_AT }
            : null,
        },
        canDecide: mine.has(id) && !decision,
        queue: {
          team: team ? { key: team, label: teamOf(team) } : null,
          waiting: waitingForMe(null).length,
          next: others.find((other) => other.id > id) ?? others[0] ?? null,
        },
      };
    },

    /** What the server refuses, by field; nothing when it recorded the decision. */
    decide(
      id: string,
      outcome: Outcome,
      reason?: string,
    ): Record<string, string> {
      const copy = journeyCopy(texts().language);
      const decision = decisions.get(id);
      // Sent again after an answer that was lost: it is what the person asked for.
      if (decision?.by === null && decision.outcome === outcome) return {};
      if (decision) return { decision: copy.taken };
      if (!mine.has(id)) return { decision: copy.forbidden };
      if (outcome === "returned" && !reason?.trim())
        return { reason: copy.reasonError };
      decisions.set(id, { outcome, by: null, reason });
      return {};
    },

    /** Someone else, or a change of permission, while the page is open. */
    decidedBy(name: string, id: string, outcome: Outcome, reason?: string) {
      decisions.set(id, { outcome, by: name, reason });
    },
    loses(id: string) {
      mine.delete(id);
    },
  };
}
