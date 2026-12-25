<div align="center">
  <img src="docs/assets/hero-wordmark.svg" alt="Query Pilot: Schema-aware SQL generation, execution, and self-healing debugging" width="100%" />
</div>

<br/>

## Overview

**Query Pilot** is a full-stack database workspace and AI SQL assistant powered by a FastAPI backend, a React + Vite editor (`db-llm/`), and local LLM inference via Ollama (Llama 3.2). Write natural language, inspect schema-aware SQL diffs side-by-side, execute queries concurrently across SQL and NoSQL engines, and let the fix-and-retry debugger resolve errors automatically.

<div align="center">
  <img src="docs/assets/pillars.svg" alt="Schema-Aware SQL, Fix-and-Retry, Concurrent Cells, Side-by-Side Diff" width="100%" />
</div>

## Screenshots

### Workspace & SQL Editor

| Database Selection | SQL Editor & Results |
| :---: | :---: |
| <img src="docs/assets/screenshots/home.png" alt="Select Your Database and recent workspaces" width="100%" /> | <img src="docs/assets/screenshots/editor.png" alt="SQL Editor with CTE query and results table" width="100%" /> |

### Query Pilot Modes (Inline · Float · Dock)

| Inline | Float | Dock |
| :---: | :---: | :---: |
| <img src="docs/assets/screenshots/qp-inline.png" alt="Query Pilot Inline mode" width="100%" /> | <img src="docs/assets/screenshots/qp-float-v2.png" alt="Query Pilot Floating panel mode" width="100%" /> | <img src="docs/assets/screenshots/qp-dock.png" alt="Query Pilot Docked sidebar mode" width="100%" /> |

### Query Pilot Thinking & Stop Control

| Inline Thinking | Floating Thinking |
| :---: | :---: |
| <img src="docs/assets/screenshots/qp-thinking.png" alt="Query Pilot inline thinking skeleton with stop button" width="100%" /> | <img src="docs/assets/screenshots/qp-thinking-float.png" alt="Query Pilot floating thinking skeleton with stop button" width="100%" /> |

### AI Suggestion Diff View

| Inline Diff | Float Diff | Dock Diff |
| :---: | :---: | :---: |
| <img src="docs/assets/screenshots/qp-diff-inline.png" alt="AI Suggestion diff in Inline mode" width="100%" /> | <img src="docs/assets/screenshots/qp-diff-float.png" alt="AI Suggestion diff in Float mode" width="100%" /> | <img src="docs/assets/screenshots/qp-diff-dock.png" alt="AI Suggestion diff in Dock mode" width="100%" /> |

### Notebook View

<div align="center">
  <img src="docs/assets/screenshots/notebook.png" alt="Multi-cell SQL Notebook view" width="100%" />
</div>

## Architecture

<div align="center">
  <img src="docs/assets/flow.svg" alt="React UI to FastAPI to Local LLM to DB Pool to Results" width="100%" />
</div>

- **Multi-Threaded & Async Execution:** FastAPI `asyncio` endpoints offload heavy queries to background worker threads so the workspace stays responsive across concurrent notebook cells.
- **Signature-Based Caching:** Caches frequent query results with adaptive TTL policies and optimized connection pooling.
- **Fix-and-Retry Debugging:** Captures database execution errors and unknown-column failures, then proposes corrected SQL in a side-by-side diff view.

## Quick start

```bash
# 1. Install Python venv + backend requirements and frontend node_modules
./setup.sh

# 2. Start Ollama (Llama 3.2), FastAPI backend, and React frontend
./start.sh
```

## Supported databases

Ready out of the box for **MySQL**, **PostgreSQL**, **SQLite**, and **MongoDB**.

<details>
<summary><b>Full SQL &amp; NoSQL compatibility matrix</b></summary>

<br/>

| SQL Databases | Status | NoSQL Databases | Status |
| :--- | :--- | :--- | :--- |
| MySQL | Ready | MongoDB | Ready |
| PostgreSQL | Ready | Neo4j | Coming soon |
| SQLite | Ready | Redis | Coming soon |
| Databricks | Coming soon | Amazon DynamoDB | Coming soon |
| Snowflake | Coming soon | Apache Cassandra | Coming soon |
| BigQuery | Coming soon | -- | -- |

</details>

## Backend API

<details>
<summary><b>API endpoints &amp; project structure</b></summary>

<br/>

### Test Database Connection

```http
POST /api/test-connection/{engine}
Content-Type: application/json

{
  "host": "localhost",
  "port": 5432,
  "database": "mydb",
  "username": "user",
  "password": "pass"
}
```

### Generate SQL from Natural Language

```http
POST /api/ai/generate-sql
Content-Type: application/json

{
  "natural_language": "Find all customers from New York",
  "schema": "customers(id, name, city, country)"
}
```

### Project layout

```text
Query-Pilot/
  backend/
    main.py              FastAPI application with async/concurrent handling
    requirements.txt     Python dependencies
  db-llm/
    src/                 React + Vite frontend (Workspace, QueryPilot, CodeDiffView, themes)
    package.json         Frontend dependencies
  setup.sh               Full backend + frontend environment setup
  start.sh               Starts Ollama, FastAPI backend, and Vite dev server
```

</details>

## License

MIT License — see `LICENSE` for details.

<br/>

<div align="center">
  <img src="docs/assets/footer.svg" alt="Natural language to verified SQL, locally." width="100%" />
</div>
