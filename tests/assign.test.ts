import { describe, it, expect } from "vitest";
import seed from "../data/seed.json";
import { runAssignment, Decision } from "../lib/assign";
import { Agent, OpsRequest } from "../lib/types";

function makeRequest(id: string, extra: Partial<OpsRequest> = {}): OpsRequest {
  return {
    id,
    title: "Test " + id,
    priority: 2,
    createdAt: "2026-11-10T09:00:00Z",
    skill: "api",
    effortPoints: 1,
    assignedAgentId: null,
    unassignedReason: null,
    ...extra,
  };
}

function makeAgent(id: string, skills: Agent["skills"], capacityPoints: number): Agent {
  return { id, name: "Agent " + id, skills, capacityPoints };
}

function apply(requests: OpsRequest[], decisions: Decision[]): OpsRequest[] {
  return requests.map((r) => {
    const d = decisions.find((x) => x.requestId === r.id);
    return d ? { ...r, assignedAgentId: d.agentId, unassignedReason: d.reason } : r;
  });
}

function pick(decisions: Decision[], id: string) {
  return decisions.find((d) => d.requestId === id);
}

describe("runAssignment", () => {
  it("gives the expected result for the seed data", () => {
    const agents = seed.agents as Agent[];
    const requests = seed.requests.map((r) => makeRequest(r.id, r as Partial<OpsRequest>));
    const result = runAssignment(agents, requests);

    expect(result.assignedCount).toBe(6);
    expect(result.unassignedIds.sort()).toEqual(["R105", "R106", "R108"]);

    expect(pick(result.decisions, "R101")?.agentId).toBe("A2");
    expect(pick(result.decisions, "R103")?.agentId).toBe("A3");
    expect(pick(result.decisions, "R102")?.agentId).toBe("A1");
    expect(pick(result.decisions, "R107")?.agentId).toBe("A1");
    expect(pick(result.decisions, "R104")?.agentId).toBe("A2");
    expect(pick(result.decisions, "R109")?.agentId).toBe("A2");

    expect(pick(result.decisions, "R105")?.reason).toBe("no_matching_skill");
    expect(pick(result.decisions, "R106")?.reason).toBe("no_capacity");
    expect(pick(result.decisions, "R108")?.reason).toBe("no_capacity");
  });

  it("marks a request as no_matching_skill when nobody has the skill", () => {
    const agents = [makeAgent("A1", ["api"], 5)];
    const requests = [makeRequest("R1", { skill: "security" })];
    const result = runAssignment(agents, requests);
    expect(result.decisions[0].reason).toBe("no_matching_skill");
    expect(result.decisions[0].agentId).toBeNull();
  });

  it("marks a request as no_capacity when the skilled agent is too full", () => {
    const agents = [makeAgent("A1", ["api"], 2)];
    const requests = [makeRequest("R1", { effortPoints: 3 })];
    const result = runAssignment(agents, requests);
    expect(result.decisions[0].reason).toBe("no_capacity");
  });

  it("counts effort of existing assignments against capacity", () => {
    const agents = [makeAgent("A1", ["api"], 4)];
    const requests = [
      makeRequest("R1", { effortPoints: 3, assignedAgentId: "A1" }),
      makeRequest("R2", { effortPoints: 2 }),
    ];
    const result = runAssignment(agents, requests);
    expect(result.decisions).toHaveLength(1);
    expect(result.decisions[0].reason).toBe("no_capacity");
  });

  it("picks the agent with the most capacity left after assignment", () => {
    const agents = [makeAgent("A1", ["api"], 2), makeAgent("A2", ["api"], 5)];
    const result = runAssignment(agents, [makeRequest("R1")]);
    expect(result.decisions[0].agentId).toBe("A2");
  });

  it("breaks ties with the lowest agent id", () => {
    const agents = [makeAgent("A2", ["api"], 3), makeAgent("A1", ["api"], 3)];
    const result = runAssignment(agents, [makeRequest("R1")]);
    expect(result.decisions[0].agentId).toBe("A1");
  });

  it("processes by priority, then createdAt, then id", () => {
    // only one point of capacity, so only the first request in line gets it
    const agents = [makeAgent("A1", ["api"], 1)];
    const requests = [
      makeRequest("R3", { priority: 2, createdAt: "2026-11-10T09:00:00Z" }),
      makeRequest("R2", { priority: 2, createdAt: "2026-11-10T09:00:00Z" }),
      makeRequest("R4", { priority: 3, createdAt: "2026-11-10T08:00:00Z" }),
    ];
    const result = runAssignment(agents, requests);
    expect(pick(result.decisions, "R2")?.agentId).toBe("A1");
    expect(pick(result.decisions, "R3")?.reason).toBe("no_capacity");
    expect(pick(result.decisions, "R4")?.reason).toBe("no_capacity");
    // order of decisions follows the queue order
    expect(result.decisions.map((d) => d.requestId)).toEqual(["R2", "R3", "R4"]);
  });

  it("gives the same state when run a second time", () => {
    const agents = seed.agents as Agent[];
    const start = seed.requests.map((r) => makeRequest(r.id, r as Partial<OpsRequest>));

    const first = runAssignment(agents, start);
    const afterFirst = apply(start, first.decisions);

    const second = runAssignment(agents, afterFirst);
    const afterSecond = apply(afterFirst, second.decisions);

    expect(afterSecond).toEqual(afterFirst);
    expect(second.assignedCount).toBe(0);
    expect(second.unassignedIds.sort()).toEqual(first.unassignedIds.sort());
  });

  it("never changes an existing assignment", () => {
    const agents = [makeAgent("A1", ["api"], 5), makeAgent("A2", ["api"], 5)];
    const requests = [
      makeRequest("R1", { assignedAgentId: "A1" }),
      makeRequest("R2"),
    ];
    const result = runAssignment(agents, requests);
    expect(pick(result.decisions, "R1")).toBeUndefined();
  });
});