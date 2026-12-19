"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { OpsRequest, SKILLS } from "@/lib/types";
import styles from "./page.module.css";

type AgentInfo = {
  id: string;
  name: string;
  skills: string[];
  capacityPoints: number;
  usedPoints: number;
  remainingPoints: number;
};

type Summary = {
  assignedCount: number;
  unassignedIds: string[];
  unassigned: { id: string; reason: string }[];
};

type Notice = { kind: "success" | "error"; text: string };
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const reasonText: Record<string, string> = {
  no_matching_skill: "No agent has this skill",
  no_capacity: "Agents with this skill are full",
};

export default function Home() {
  const [requests, setRequests] = useState<OpsRequest[]>([]);
  const [agents, setAgents] = useState<AgentInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [priorityFilter, setPriorityFilter] = useState("all");
  const [assignFilter, setAssignFilter] = useState("all");

  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState("2");
  const [skill, setSkill] = useState("api");
  const [effort, setEffort] = useState("1");
  const [formErrors, setFormErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const [running, setRunning] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);

  const load = useCallback(async () => {
    try {
      const [reqRes, agentRes] = await Promise.all([
        fetch("/api/requests"),
        fetch("/api/agents"),
      ]);
      if (!reqRes.ok || !agentRes.ok) throw new Error("Server returned an error");
      const reqData = await reqRes.json();
      const agentData = await agentRes.json();
      setRequests(reqData.requests);
      setAgents(agentData.agents);
      setLoadError("");
    } catch {
      setLoadError("Could not load the queue. Is the server running?");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(load, 0);
    return () => clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(timer);
  }, [notice]);

  async function addRequest(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormErrors([]);

    try {
      const [res] = await Promise.all([
        fetch("/api/requests", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title,
            priority: Number(priority),
            skill,
            effortPoints: Number(effort),
          }),
        }),
        wait(500),
      ]);
      const data = await res.json();

      if (!res.ok) {
        setFormErrors(data.errors ?? ["Something went wrong"]);
        return;
      }

      setNotice({ kind: "success", text: `Request ${data.request.id} added.` });
      setTitle("");
      setPriority("2");
      setSkill("api");
      setEffort("1");
      await load();
    } catch {
      setNotice({ kind: "error", text: "Could not reach the server." });
    } finally {
      setSaving(false);
    }
  }

  async function runAssignment() {
    setRunning(true);
    setNotice(null);

    try {
      const [res] = await Promise.all([
        fetch("/api/assign", { method: "POST" }),
        wait(600),
      ]);
      if (!res.ok) throw new Error("failed");
      const data: Summary = await res.json();
      setSummary(data);
      setNotice({
        kind: "success",
        text: `Assignment finished. ${data.assignedCount} assigned this run.`,
      });
      await load();
    } catch {
      setNotice({ kind: "error", text: "Assignment failed. Please try again." });
    } finally {
      setRunning(false);
    }
  }

  function agentName(id: string | null) {
    if (!id) return "";
    return agents.find((a) => a.id === id)?.name ?? id;
  }

  const shown = requests.filter((r) => {
    if (priorityFilter !== "all" && r.priority !== Number(priorityFilter)) return false;
    if (assignFilter === "assigned" && !r.assignedAgentId) return false;
    if (assignFilter === "unassigned" && r.assignedAgentId) return false;
    return true;
  });

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <h1>Ops Queue</h1>
        <button className={styles.runButton} onClick={runAssignment} disabled={running}>
          {running ? "Running..." : "Run assignment"}
        </button>
      </header>

      {notice && (
        <p
          className={`${styles.toast} ${
            notice.kind === "success" ? styles.success : styles.error
          }`}
        >
          {notice.text}
        </p>
      )}

      {summary && (
        <section className={styles.panel}>
          <h2>Last run</h2>
          <p>{summary.assignedCount} assigned.</p>
          {summary.unassigned.length === 0 ? (
            <p>Every request has an agent.</p>
          ) : (
            <>
              <p>{summary.unassigned.length} left unassigned:</p>
              <ul className={styles.summaryList}>
                {summary.unassigned.map((u) => (
                  <li key={u.id}>
                    <strong>{u.id}</strong> - {reasonText[u.reason] ?? u.reason}
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      <section className={styles.agents}>
        {agents.map((a) => (
          <div key={a.id} className={styles.agentCard}>
            <strong>
              {a.name} ({a.id})
            </strong>
            <span className={styles.small}>{a.skills.join(", ")}</span>
            <span className={styles.small}>
              {a.remainingPoints} of {a.capacityPoints} points free
            </span>
          </div>
        ))}
      </section>

      <section className={styles.panel}>
        <h2>Add request</h2>
        <form className={styles.form} onSubmit={addRequest}>
          <label className={styles.field}>
            Title
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="What needs doing?"
            />
          </label>
          <label className={styles.field}>
            Priority
            <select value={priority} onChange={(e) => setPriority(e.target.value)}>
              <option value="1">1 - Highest</option>
              <option value="2">2 - Medium</option>
              <option value="3">3 - Low</option>
            </select>
          </label>
          <label className={styles.field}>
            Skill
            <select value={skill} onChange={(e) => setSkill(e.target.value)}>
              {SKILLS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.field}>
            Effort (1-5)
            <select value={effort} onChange={(e) => setEffort(e.target.value)}>
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <button className={styles.addButton} type="submit" disabled={saving}>
            {saving ? "Adding..." : "Add request"}
          </button>
        </form>
        {formErrors.length > 0 && (
          <ul className={styles.errorList}>
            {formErrors.map((msg) => (
              <li key={msg}>{msg}</li>
            ))}
          </ul>
        )}
      </section>

      <section className={styles.filters}>
        <label className={styles.field}>
          Priority
          <select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}>
            <option value="all">All</option>
            <option value="1">1</option>
            <option value="2">2</option>
            <option value="3">3</option>
          </select>
        </label>
        <label className={styles.field}>
          Assignment
          <select value={assignFilter} onChange={(e) => setAssignFilter(e.target.value)}>
            <option value="all">All</option>
            <option value="assigned">Assigned</option>
            <option value="unassigned">Unassigned</option>
          </select>
        </label>
        <p className={styles.small}>
          Showing {shown.length} of {requests.length}
        </p>
      </section>

      {loading && <p>Loading queue...</p>}
      {loadError && <p className={styles.error}>{loadError}</p>}
      {!loading && !loadError && shown.length === 0 && (
        <p className={styles.empty}>No requests match these filters.</p>
      )}

      <section className={styles.list}>
        {shown.map((r) => (
          <article key={r.id} className={styles.card}>
            <div className={styles.cardTop}>
              <strong>{r.id}</strong>
              <span className={`${styles.badge} ${styles["p" + r.priority]}`}>
                Priority {r.priority}
              </span>
            </div>
            <h3>{r.title}</h3>
            <p className={styles.small}>
              Skill: {r.skill} | Effort: {r.effortPoints}
            </p>
            {r.assignedAgentId ? (
              <p className={styles.assigned}>Assigned to {agentName(r.assignedAgentId)}</p>
            ) : r.unassignedReason ? (
              <p className={styles.reason}>
                Unassigned: {reasonText[r.unassignedReason] ?? r.unassignedReason}
              </p>
            ) : (
              <p className={styles.waiting}>Waiting for an assignment run</p>
            )}
          </article>
        ))}
      </section>
    </main>
  );
}