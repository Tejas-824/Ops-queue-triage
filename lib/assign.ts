import { Agent, OpsRequest, Reason } from "./types";

export type Decision = {
  requestId: string;
  agentId: string | null;
  reason: Reason | null;
};

export type AssignResult = {
  decisions: Decision[];
  assignedCount: number;
  unassignedIds: string[];
};

// priority first, then createdAt, then id
function queueOrder(a: OpsRequest, b: OpsRequest) {
  if (a.priority !== b.priority) return a.priority - b.priority;
  const byTime = Date.parse(a.createdAt) - Date.parse(b.createdAt);
  if (byTime !== 0) return byTime;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function runAssignment(agents: Agent[], requests: OpsRequest[]): AssignResult {
  // capacity left = total capacity minus effort of requests already assigned
  const left = new Map<string, number>();
  for (const agent of agents) left.set(agent.id, agent.capacityPoints);
  for (const req of requests) {
    if (req.assignedAgentId) {
      left.set(req.assignedAgentId, (left.get(req.assignedAgentId) ?? 0) - req.effortPoints);
    }
  }

  // lowest agent id first, so a tie always keeps the lower id
  const orderedAgents = [...agents].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const pending = requests.filter((r) => !r.assignedAgentId).sort(queueOrder);

  const decisions: Decision[] = [];

  for (const req of pending) {
    const skilled = orderedAgents.filter((a) => a.skills.includes(req.skill));

    if (skilled.length === 0) {
      decisions.push({ requestId: req.id, agentId: null, reason: "no_matching_skill" });
      continue;
    }

    let best: Agent | null = null;
    let bestLeft = -1;
    for (const agent of skilled) {
      const after = (left.get(agent.id) ?? 0) - req.effortPoints;
      if (after < 0) continue;
      if (after > bestLeft) {
        best = agent;
        bestLeft = after;
      }
    }

    if (!best) {
      decisions.push({ requestId: req.id, agentId: null, reason: "no_capacity" });
      continue;
    }

    left.set(best.id, bestLeft);
    decisions.push({ requestId: req.id, agentId: best.id, reason: null });
  }

  return {
    decisions,
    assignedCount: decisions.filter((d) => d.agentId).length,
    unassignedIds: decisions.filter((d) => !d.agentId).map((d) => d.requestId),
  };
}