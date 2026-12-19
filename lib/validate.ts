import { NewRequest, SKILLS, Skill } from "./types";

type Result =
  | { ok: true; value: NewRequest }
  | { ok: false; errors: string[] };

export function validateNewRequest(input: unknown): Result {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return { ok: false, errors: ["Body must be a JSON object"] };
  }

  const body = input as Record<string, unknown>;
  const errors: string[] = [];

  const title = typeof body.title === "string" ? body.title.trim() : "";
  if (title.length < 3 || title.length > 120) {
    errors.push("title must be 3 to 120 characters");
  }

  if (body.priority !== 1 && body.priority !== 2 && body.priority !== 3) {
    errors.push("priority must be 1, 2 or 3");
  }

  if (typeof body.skill !== "string" || !SKILLS.includes(body.skill as Skill)) {
    errors.push("skill must be one of: " + SKILLS.join(", "));
  }

  const effort = body.effortPoints;
  if (typeof effort !== "number" || !Number.isInteger(effort) || effort < 1 || effort > 5) {
    errors.push("effortPoints must be a whole number from 1 to 5");
  }

  if (errors.length > 0) return { ok: false, errors };

  return {
    ok: true,
    value: {
      title,
      priority: body.priority as 1 | 2 | 3,
      skill: body.skill as Skill,
      effortPoints: effort as number,
    },
  };
}