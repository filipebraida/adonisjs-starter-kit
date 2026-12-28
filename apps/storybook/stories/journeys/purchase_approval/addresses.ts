/**
 * Made up for the board: in the app, `urlFor` and `<Link route>`.
 * The queue's filter goes in every address, so the way back needs no memory and a link works on its own.
 */
const inTeam = (path: string, team: string | null) =>
  team ? `${path}?team=${team}` : path;

export const queueUrl = (team: string | null) => inTeam("/approvals", team);

export const requestUrl = (id: string, team: string | null) =>
  inTeam(`/approvals/${id}`, team);

export const decisionUrl = (
  id: string,
  decision: "approve" | "return",
  team: string | null,
) => inTeam(`/approvals/${id}/${decision}`, team);
