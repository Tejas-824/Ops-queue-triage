import fs from "node:fs";
import path from "node:path";
import { runAssignment } from "./assign";
import { Agent, NewRequest, OpsRequest, Reason, Skill } from "./types";

// loaded this way so Next.js doesn't try to bundle it
const { DatabaseSync } = process.getBuiltinModule("node:sqlite") as typeof import("node:sqlite");
type Db = InstanceType<typeof DatabaseSync>;

type AgentRow = {
  id: string;
  name: string;
  skills: string;
  capacity_points: number;
  used_points: number;
};

type RequestRow = {
  id: string;
  title: string;
  priority: 1 | 2 | 3;
  created_at: string;
  skill: Skill;
  effort_points: number;
  assigned_agent_id: string | null;
  unassigned_reason: Reason | null;
};

let db: Db | undefined;

function getDb(): Db {
  if (db) return db;

  const file = process.env.DB_PATH ?? path.join(process.cwd(), "data", "queue.db");
  fs.mkdirSync(path.dirname(file), { recursive: true });

  const conn = new DatabaseSync(file);
  conn.exec("PRAGMA journal_mode = WAL");
  conn.exec("PRAGMA foreign_keys = ON");

  conn.exec(`
    CREATE TABLE IF NOT EXISTS agents (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      skills TEXT NOT NULL,
      capacity_points INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS requests (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      priority INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      skill TEXT NOT NULL,
      effort_points INTEGER NOT NULL,
      assigned_agent_id TEXT REFERENCES agents(id),
      unassigned_reason TEXT
    );
  `);

  loadSeedIfEmpty(conn);
  db = conn;
  return conn;
}

// runs the work inside one transaction, undoes it if anything throws
function inTransaction<T>(conn: Db, work: () => T): T {
  conn.exec("BEGIN IMMEDIATE");
  try {
    const result = work();
    conn.exec("COMMIT");
    return result;
  } catch (err) {
    conn.exec("ROLLBACK");
    throw err;
  }
}

function loadSeedIfEmpty(conn: Db) {
  const row = conn.prepare("SELECT COUNT(*) AS n FROM agents").get() as unknown as { n: number };
  if (row.n > 0) return;

  const seedPath = path.join(process.cwd(), "data", "seed.json");
  const seed = JSON.parse(fs.readFileSync(seedPath, "utf8"));

  const addAgent = conn.prepare(
    "INSERT INTO agents (id, name, skills, capacity_points) VALUES (?, ?, ?, ?)"
  );
  const addRequest = conn.prepare(
    `INSERT INTO requests (id, title, priority, created_at, skill, effort_points)
     VALUES (?, ?, ?, ?, ?, ?)`
  );

  inTransaction(conn, () => {
    for (const a of seed.agents) {
      addAgent.run(a.id, a.name, JSON.stringify(a.skills), a.capacityPoints);
    }
    for (const r of seed.requests) {
      addRequest.run(r.id, r.title, r.priority, r.createdAt, r.skill, r.effortPoints);
    }
  });
}

function toRequest(row: RequestRow): OpsRequest {
  return {
    id: row.id,
    title: row.title,
    priority: row.priority,
    createdAt: row.created_at,
    skill: row.skill,
    effortPoints: row.effort_points,
    assignedAgentId: row.assigned_agent_id,
    unassignedReason: row.unassigned_reason,
  };
}

export function listAgents() {
  const rows = getDb()
    .prepare(
      `SELECT a.id, a.name, a.skills, a.capacity_points,
              COALESCE(SUM(r.effort_points), 0) AS used_points
       FROM agents a
       LEFT JOIN requests r ON r.assigned_agent_id = a.id
       GROUP BY a.id
       ORDER BY a.id`
    )
    .all() as unknown as AgentRow[];

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    skills: JSON.parse(row.skills) as Skill[],
    capacityPoints: row.capacity_points,
    usedPoints: row.used_points,
    remainingPoints: row.capacity_points - row.used_points,
  }));
}

export function listRequests(): OpsRequest[] {
  const rows = getDb()
    .prepare("SELECT * FROM requests ORDER BY priority, created_at, id")
    .all() as unknown as RequestRow[];
  return rows.map(toRequest);
}

export function createRequest(input: NewRequest): OpsRequest {
  const conn = getDb();

  return inTransaction(conn, () => {
    const last = conn
      .prepare("SELECT MAX(CAST(SUBSTR(id, 2) AS INTEGER)) AS n FROM requests")
      .get() as unknown as { n: number | null };
    const id = "R" + ((last.n ?? 100) + 1);
    const createdAt = new Date().toISOString();

    conn
      .prepare(
        `INSERT INTO requests (id, title, priority, created_at, skill, effort_points)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(id, input.title, input.priority, createdAt, input.skill, input.effortPoints);

    const row = conn.prepare("SELECT * FROM requests WHERE id = ?").get(id) as unknown as RequestRow;
    return toRequest(row);
  });
}

export function runAndSaveAssignment() {
  const conn = getDb();

  return inTransaction(conn, () => {
    const agents: Agent[] = listAgents().map((a) => ({
      id: a.id,
      name: a.name,
      skills: a.skills,
      capacityPoints: a.capacityPoints,
    }));
    const requests = listRequests();

    const result = runAssignment(agents, requests);

    const save = conn.prepare(
      "UPDATE requests SET assigned_agent_id = ?, unassigned_reason = ? WHERE id = ?"
    );
    for (const d of result.decisions) {
      save.run(d.agentId, d.reason, d.requestId);
    }

    return {
      assignedCount: result.assignedCount,
      unassignedIds: result.unassignedIds,
      unassigned: result.decisions
        .filter((d) => !d.agentId)
        .map((d) => ({ id: d.requestId, reason: d.reason })),
    };
  });
}