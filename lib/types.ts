export const SKILLS = ["api", "ui", "data", "security"] as const;
export type Skill = (typeof SKILLS)[number];

export type Reason = "no_matching_skill" | "no_capacity";

export type Agent = {
  id: string;
  name: string;
  skills: Skill[];
  capacityPoints: number;
};

export type OpsRequest = {
  id: string;
  title: string;
  priority: 1 | 2 | 3;
  createdAt: string;
  skill: Skill;
  effortPoints: number;
  assignedAgentId: string | null;
  unassignedReason: Reason | null;
};

export type NewRequest = {
  title: string;
  priority: 1 | 2 | 3;
  skill: Skill;
  effortPoints: number;
};