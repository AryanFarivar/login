# login

A modern full-stack **login / authentication** demo built as an npm workspaces monorepo.

- **`client/`** — React 18 + Vite single-page app with a polished login / register UI.
- **`server/`** — Express API backed by SQLite (`better-sqlite3`) with `bcrypt` password
  hashing and JWT session cookies.

## Features

- Register with name, email, and password (server-side validation).
- Passwords hashed with bcrypt; never stored in plain text.
- Login issues an `httpOnly` JWT cookie; `/api/me` returns the current user.
- Logout clears the session cookie.
- A protected dashboard shown after authentication.

## Requirements

- Node.js >= 20 (developed on Node 22)
- npm >= 10

## Getting started

```bash
npm install        # installs client + server workspaces
npm run dev        # runs the API (:4000) and the Vite dev server (:5173)
```

Then open http://localhost:5173. The Vite dev server proxies `/api/*` to the
backend on port `4000`.

### Run the pieces individually

```bash
npm run dev:server   # Express API on http://localhost:4000
npm run dev:client   # Vite dev server on http://localhost:5173
```

### Tests

```bash
npm test             # runs the server auth test suite (node:test)
```

### Production build

```bash
npm run build        # builds the client into client/dist
npm start            # runs the API server
```

## API

| Method | Route            | Description                          |
| ------ | ---------------- | ------------------------------------ |
| GET    | `/api/health`    | Health check.                        |
| POST   | `/api/register`  | Create an account, sets auth cookie. |
| POST   | `/api/login`     | Authenticate, sets auth cookie.      |
| GET    | `/api/me`        | Current user (requires auth cookie). |
| POST   | `/api/logout`    | Clear the auth cookie.               |

## Configuration

| Variable         | Default                     | Used by |
| ---------------- | --------------------------- | ------- |
| `PORT`           | `4000`                      | server  |
| `DB_PATH`        | `server/data/app.db`        | server  |
| `JWT_SECRET`     | dev-only insecure default   | server  |
| `VITE_API_TARGET`| `http://localhost:4000`     | client  |
