<div align="center">

# CloseLine Web (`Closeline_FE`)

**A real-time B2B sales call co-pilot frontend.**

[![Angular](https://img.shields.io/badge/Angular-DD0031?style=flat-square&logo=angular&logoColor=white)](https://angular.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)

Built with **Angular** (standalone components, signals, `NgZone`-aware speech callbacks) and **Tailwind CSS**.

</div>

---

## Tech Stack

- **Framework:** Angular (Standalone Components & Signals)
- **Styling:** Tailwind CSS
- **Real-Time & Audio:** Resilient WebSockets & `NgZone`-aware speech callbacks
- **Architecture:** Feature-sliced (`core`, `features`, `layout`, `shared`)

---

## Project Structure

```text
Closeline_FE/
└── src/
    ├── environments/
    │   ├── environment.ts
    │   └── environment.production.ts
    └── app/
        ├── app.ts
        ├── app.html
        ├── core/
        │   ├── auth/
        │   ├── billing/
        │   ├── config/              # Models & API contracts (closeline.models.ts)
        │   └── http/
        ├── features/
        │   ├── billing/
        │   ├── history/
        │   ├── live-call/
        │   │   ├── components/
        │   │   └── data-access/     # CloseLineService (REST + resilient WS)
        │   └── playbooks/
        ├── layout/
        │   └── shell/
        └── shared/
            ├── directives/
            ├── pipes/
            └── ui/
```

---

## Architecture Overview

| Directory | Responsibility |
| :--- | :--- |
| **`core/`** | Singleton services, auth, billing guards/services, HTTP interceptors, and API contracts (`closeline.models.ts`). |
| **`features/`** | Domain-specific feature modules (`live-call`, `playbooks`, `history`, `billing`) with isolated data access and UI components. |
| **`layout/shell/`** | Application chrome, navigation, and responsive page framing. |
| **`shared/`** | Reusable presentational UI components, directives, and pipes. |

---

## Environment Variables

Environment configuration lives in `src/environments/environment.ts` (development) and `src/environments/environment.production.ts` (production). Update these keys to match your deployment targets:

| Key | Type | Example / Default | Description |
| :--- | :--- | :--- | :--- |
| **`production`** | `boolean` | `false` / `true` | Enables Angular production optimizations when `true`. |
| **`apiBaseUrl`** | `string` | `http://localhost:8080/api` | Base URL for `Closeline_BE` REST endpoints. |
| **`wsBaseUrl`** | `string` | `ws://localhost:8080/ws` | Base WebSocket URL (`wss://` in production) for live call streaming. |
| **`speechLocale`** | `string` | `en-US` | Default BCP-47 locale tag passed to browser speech recognition callbacks. |
| **`wsReconnectMaxAttempts`** | `number` | `5` | Maximum automatic reconnection attempts after an unexpected socket drop. |

> **Security Note:** Never commit secret keys, private API tokens, or billing secrets into Angular environment files—anything bundled into `Closeline_FE` is publicly readable in the browser.

---

## WebSocket Connection Lifecycle

Live call transcription and AI rebuttal streaming are managed by `CloseLineService` (`src/app/features/live-call/data-access/`).

1. **Session Init (REST):** Before opening a socket, the client creates or joins a call session via `POST /sessions` and receives a `session_id`.
2. **Connect & Handshake:** Opens a WebSocket connection to `${wsBaseUrl}/sessions/{session_id}` (passing auth credentials if configured).
3. **Active Streaming:**
   - **Outbound (FE → BE):** `NgZone`-aware speech callbacks emit finalized or interim transcript turn events.
   - **Inbound (BE → FE):** Streams persisted turn acknowledgments, playbook-grounded rebuttal cards, and status/error events. Signals update UI state reactively without redundant change detection cycles.
4. **Resilient Reconnect:** On unexpected closure (`code !== 1000`), the service applies bounded backoff retries up to `wsReconnectMaxAttempts` and surfaces a connection state indicator to the UI.
5. **Graceful Teardown:** When a call ends, the client calls the end/grade REST endpoint, closes the socket cleanly (`1000 Normal Closure`), clears local buffers, and transitions to the post-call scorecard view.

---

## Getting Started

### Prerequisites

- **Node.js** (LTS recommended)
- **Angular CLI** (`npm install -g @angular/cli`)

### Installation & Local Development

```bash
# 1. Install dependencies
npm install

# 2. Start the development server
ng serve
```

Navigate to `http://localhost:4200/`. The app automatically reloads when you modify any source files.

### Build

```bash
# Production build
ng build --configuration production
```

Build artifacts are stored in the `dist/` directory.

---

## Contributing

1. **Branch from `main`** using a descriptive name:
   - `feat/<short-name>` for new features
   - `fix/<short-name>` for bug fixes
   - `chore/<short-name>` for tooling, deps, or docs
2. **Follow project conventions:**
   - Use **standalone components** and **Angular signals** for reactive state.
   - Keep API DTOs and WebSocket contracts centralized in `src/app/core/config/closeline.models.ts`.
   - Wrap external speech/audio callbacks carefully with `NgZone` so state updates stay predictable.
   - Use Tailwind utility classes rather than ad-hoc global CSS.
3. **Verify before opening a PR:**
   ```bash
   ng build --configuration production
   ```
4. **Open a Pull Request** summarizing what changed, how you tested it (especially live-call/WS changes), and attach screenshots or clips for UI updates.
