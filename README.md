# Game 14 (Lebanese Rummy) 🃏

A full-stack, real-time multiplayer implementation of the Lebanese card game **"14"**, built with a server-authoritative architecture and a complete **9-round** scoring system.

This project focuses on engineering quality: deterministic game logic, typed WebSocket events, strict server-side validation, and a polished React game table with drag-and-drop card interactions.

## Portfolio Highlights

- **Real-time multiplayer** (2-6 players) with room lifecycle, readiness checks, and host-controlled start
- **Dual identity model**: guest sessions for instant play + JWT auth for registered users
- **Authoritative backend game engine** that validates turns, melds, draw/discard constraints, and scoring
- **State privacy by design**: opponents receive hand counts, not private card data
- **Round/match flow**: round winner resolution, per-round breakdown, final ranking after 9 rounds
- **Interactive UX**: drag-to-meld, drag-to-discard, active drawn-card insertion, table/meld drop zones, in-room chat

## Project Description

The goal is to recreate Lebanese "14" as a competitive multiplayer web experience where game integrity is enforced on the server and the UI remains responsive and intuitive for players.

Gameplay supports public and private rooms, optional jokers, two-deck play, and complete scoring through the end of a match.

## Tech Stack

| Layer | Technology |
|---|---|
| Runtime | **Bun** |
| Backend | **Bun server** + **WebSockets (`ws`)** |
| Frontend | **React** + **Vite** + **TypeScript** + **TailwindCSS** + **Framer Motion** |
| Database | **PostgreSQL** + **Prisma** |
| Auth | **JWT** + **guest sessions** |
| Deployment | **Docker Compose** |

## Core Features

- Real-time multiplayer gameplay
- Public lobby + private room-code join
- Guest mode (no account required)
- Account registration/login
- Drag-and-drop card interactions
- Insertable active drawn-card flow
- Visual meld detection (sets/sequences + meld points in hand)
- Two-deck game setup with optional jokers
- Enforced 51-point opening rule
- Nine-round scoring and winner ranking
- In-room live chat

## Game Rules (Implemented)

- **Deal:** 14 cards per player each round
- **Opening:** first meld action must total **>= 51 points** (multiple melds allowed in the same turn)
- **Sequence rule:** same suit, consecutive values (order-agnostic payload validation; UI supports asc/desc arrangement)
- **Set rule:** same value, no duplicate suits (enforced even with two decks)
- **Discard pickup constraints:**
  - Unopened players who draw from discard must use that exact card immediately in the opening meld action
  - If the active discard pickup is returned to discard, the player is forced to draw from deck next
- **Round scoring:**
  - Winner: **-20**
  - Full-hand finish (opening + going out same turn): **-40**
  - Player who never opened: **+100**
  - Opened non-winner: remaining hand value
- **Match:** 9 rounds, lowest total score wins (ties supported)

## Architecture Overview

### Server Authority

The server is the single source of truth. Clients send intents (draw, play meld, add to meld, discard), and the backend accepts/rejects each action based on the current game state.

### State Model

- Room, connection, and active match state are held in memory
- Public game snapshots are sanitized before broadcast (no opponent hand leakage)
- Round history and cumulative scores are preserved across the 9-round match lifecycle

### Transport vs Logic Separation

- `gameEngine.ts` contains pure gameplay/scoring rules
- WS handlers manage messaging, rooms, reconnection flow, and broadcasting
- HTTP API is focused on auth and room discovery

## Project Structure

```text
apps/
  backend/
    src/
      gameEngine.ts        # deterministic game rules + round scoring
      wsHandler.ts         # connection lifecycle
      ws/handlers/         # auth, lobby, and game message handling
      roomManager.ts       # in-memory rooms/player index
      guestSessions.ts     # guest session store + cleanup
      auth.ts              # JWT + register/login/me endpoints
    prisma/
      schema.prisma        # PostgreSQL schema
  frontend/
    src/
      pages/               # landing, lobby, game
      components/game/     # game table, hand, meld area, chat, drag logic
      hooks/               # websocket and game state hooks
      context/             # auth/session context
```

### Key Files

- `apps/backend/src/gameEngine.ts`
- `apps/backend/src/wsHandler.ts`
- `apps/frontend/src/components/game/LinearHand.tsx`
- `apps/frontend/src/components/game/GameTable.tsx`

## Run Locally

### 1) Install dependencies

```bash
bun install
```

### 2) Environment variables

Backend (`apps/backend/.env`):

```env
DATABASE_URL=postgresql://postgres:password@localhost:5432/game14
JWT_SECRET=change-this-to-a-long-random-secret
PORT=3001
WS_PORT=3002
```

Frontend (optional, `apps/frontend/.env`):

```env
VITE_API_URL=http://localhost:3001
VITE_WS_URL=http://localhost:3002
```

### 3) Start services

**Docker Compose**

```bash
docker compose up --build
```

**Local dev**

```bash
# Terminal 1
bun run dev:backend

# Terminal 2
bun run dev:frontend
```

### 4) Access

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:3001`
- Backend WS: `ws://localhost:3002`

## API Surface

### HTTP

- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/auth/me`
- `GET /api/rooms`
- `GET /api/health`

### WebSocket Event Families

- **Auth:** `GUEST_CONNECT`, `AUTH_CONNECT`, `RECONNECT`
- **Lobby:** `GET_PUBLIC_ROOMS`, `CREATE_ROOM`, `JOIN_ROOM`, `LEAVE_ROOM`, `PLAYER_READY`, `START_GAME`
- **Game:** `DRAW_CARD`, `PLAY_MELD`, `ADD_TO_MELD`, `DISCARD`, `CHAT_MESSAGE`

## Current Limitations

- In-memory state only (active games are not persistent across restarts)
- Reconnection is partial (not full durable session restoration)
- No matchmaking/ranking system yet
- Mobile UX is usable but not fully optimized for gameplay ergonomics

## Future Improvements

- Move shared TS contracts into a dedicated package
- Add durable match persistence and resume support
- Implement matchmaking and leaderboard/rating systems
- Improve drag-and-drop/touch interactions for smaller screens
- Expand mobile-first layout and controls
