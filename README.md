# Game 14 🃏

A production-ready full-stack implementation of the Lebanese card game **"14"** (similar to Rummy) with real-time multiplayer.

## Tech Stack

| Layer | Technology |
|---|---|
| Runtime | Bun ≥ 1.0 |
| Backend | Bun native HTTP server + WebSockets (`ws`) |
| Frontend | React 18 + Vite + TypeScript + TailwindCSS |
| Database | PostgreSQL via Prisma ORM |
| Auth | JWT (registered users) + UUID guest sessions (in-memory) |

## Project Structure

```
/
├── apps/
│   ├── backend/
│   │   ├── src/
│   │   │   ├── index.ts          # HTTP + WS server entry
│   │   │   ├── types.ts          # Shared type definitions
│   │   │   ├── gameEngine.ts     # Pure game logic (no WS)
│   │   │   ├── wsHandler.ts      # WebSocket message dispatcher
│   │   │   ├── roomManager.ts    # In-memory room management
│   │   │   ├── guestSessions.ts  # Guest session management
│   │   │   ├── auth.ts           # JWT auth REST endpoints
│   │   │   └── seed.ts           # Database seeder
│   │   └── prisma/schema.prisma
│   └── frontend/
│       └── src/
│           ├── pages/            # LandingPage, LobbyPage, GamePage
│           ├── components/       # auth/, lobby/, game/
│           ├── hooks/            # useWebSocket, useGameState
│           └── context/          # AuthContext
└── package.json                  # Monorepo root
```

## Prerequisites

- [Bun](https://bun.sh) ≥ 1.0
- PostgreSQL running locally (or use Docker below)

## Quick Start

### 1. Install dependencies

```bash
# Backend
cd apps/backend && bun install

# Frontend
cd apps/frontend && bun install
```

### 2. Configure environment

```bash
cp apps/backend/.env.example apps/backend/.env
```

Edit `apps/backend/.env`:

```env
DATABASE_URL=postgresql://postgres:password@localhost:5432/game14
JWT_SECRET=your-long-random-secret
PORT=3001
WS_PORT=3002
```

### 3. Database setup

```bash
cd apps/backend
bunx prisma db push      # create schema
bunx prisma generate     # generate client
bun run db:seed          # (optional) create test users
```

### 4. Run

**Backend** (port 3001 HTTP · 3002 WebSocket):
```bash
cd apps/backend && bun run dev
```

**Frontend** (port 5173):
```bash
cd apps/frontend && bun run dev
```

Open **http://localhost:5173**

## Docker (optional)

```bash
docker compose up
```

## Game Rules

### Objective
Be the first player to empty your hand by playing all cards as melds.

### Card Values
| Card | Points |
|---|---|
| Ace | 1 |
| 2–10 | Face value |
| J, Q, K | 10 |
| Joker (optional) | Wild / 0 |

### Melds
- **Set**: 3–4 cards of the same value, each from a different suit (e.g., 7♥ 7♦ 7♣)
- **Sequence**: 3+ cards of the same suit in consecutive order (e.g., 5♥ 6♥ 7♥)

### Opening Rule (Variant A)
On your very first meld turn, the total value of all cards across all melds played in that turn must be **≥ 51 points**. If less than 51, the entire move is rejected.

### Turn Structure
1. **Draw** — take from deck or discard pile
2. **Play** (optional) — play new melds, or add to existing melds
3. **Discard** — discard one card

## API

### REST (port 3001)

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/register` | Create account |
| POST | `/api/auth/login` | Login, get JWT |
| GET | `/api/auth/me` | Current user (Bearer token) |
| GET | `/api/rooms` | Public room list |
| GET | `/health` | Health check |

## Test Accounts (after seeding)

| Email | Password |
|---|---|
| alice@example.com | password123 |
| bob@example.com | password123 |