# Ops Queue Triage

A small app to add operations requests and assign them to agents. Built with Next.js, TypeScript and SQLite.

## Setup

You need Node 22.13 or higher (it uses the SQLite built into Node).

```
npm install
npm run dev
```

Open http://localhost:3000

The database file is created on first run at `data/queue.db` and the seed data is loaded into it. Delete that file to start fresh.

## Run the tests

```
npm test
```

## Screenshot

![Queue screenshot](docs/screenshot.png)

## API routes

| Method | Route | What it does |
|---|---|---|
| GET | `/api/agents` | List agents with used and remaining points |
| GET | `/api/requests` | List requests with assignment and unassigned reason |
| POST | `/api/requests` | Add a request |
| POST | `/api/assign` | Run assignment |

Add a request body:

```json
{ "title": "Fix footer link", "priority": 2, "skill": "ui", "effortPoints": 1 }
```

- title: 3 to 120 characters
- priority: 1, 2 or 3
- skill: api, ui, data or security
- effortPoints: whole number from 1 to 5

Bad input returns status 400 with a list of errors, like `{ "errors": ["title must be 3 to 120 characters"] }`.

Run assignment returns the assigned count and the requests left unassigned:

```json
{
  "assignedCount": 6,
  "unassignedIds": ["R105", "R106", "R108"],
  "unassigned": [{ "id": "R105", "reason": "no_matching_skill" }]
}
```

## Design Notes

**Data model.** Two tables. `agents` has id, name, skills (saved as JSON text) and capacity. `requests` has the request fields plus `assigned_agent_id` and `unassigned_reason`. Used capacity is not stored. It is worked out by adding the effort of the requests assigned to each agent, so it can never go out of sync.

**Algorithm.** The assignment logic is one plain function in `lib/assign.ts` and does not touch the database. It takes only the unassigned requests and sorts them by priority, then createdAt, then ID. For each one it picks the agents that have the skill and enough capacity left. It chooses the agent with the most capacity left after the assignment, and the lowest agent ID if there is a tie. If nobody has the skill the reason is `no_matching_skill`. If someone has the skill but none has room, it is `no_capacity`. The database code saves all results in one transaction.

**Assumptions.**
- Existing assignments are never changed. Capacity is counted from them first.
- Requests that stay unassigned are checked again on the next run, and their reason is updated. Running twice with no new requests gives the same result.
- Request IDs are made on the server as R102, R103, and so on, continuing after the highest ID.
- The title is trimmed before it is checked and saved.
- There is no edit or delete, because the brief did not ask for it.

**One improvement with more time.** Add tests for the API routes using a temporary database file, so persistence and error responses are tested too. Right now the tests only cover the assignment function and validation.

## Time spent and what is left

- Time spent: CHANGE THIS (for example, about 5 hours)
- Incomplete: CHANGE THIS (write "Nothing" if everything is done)