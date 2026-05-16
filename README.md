# Where to Sit

Real-time seat occupancy management for events. Uses AI vision to detect occupied and available seats via RTSP cameras, with a live front-desk dashboard updated in real time.

## How it works

1. **Setup** — An admin creates an event and adds RTSP cameras pointed at the venue seating area.
2. **Grid generation** — The AI grabs a frame from each camera and detects seats automatically. The admin reviews and adjusts the grid on screen.
3. **Monitoring** — When the event is activated, the Python vision service starts analyzing frames every few seconds using YOLO person detection, sending occupancy updates to the web app.
4. **Front desk** — Operators watch a live seat grid that updates in real time via Server-Sent Events. Offline cameras show grey seats and an alert banner.

## Architecture

```
┌─────────────────────┐        HTTP POST        ┌──────────────────────┐
│   Python Vision     │ ──── seat state ───────▶ │   Next.js / Node     │
│   (FastAPI + YOLO)  │        webhook           │   (App + API)        │
│                     │                          │                      │
│  • RTSP per camera  │                          │  • Admin UI          │
│  • YOLOv8n detect   │◀─── start/stop ───────── │  • Operator UI       │
│  • 3s frame loop    │     camera workers        │  • SSE broadcast     │
└─────────────────────┘                          └──────────┬───────────┘
                                                            │
                                                     PostgreSQL
```

**Stack**: Next.js 14 · FastAPI · YOLOv8 · PostgreSQL · Prisma · Docker Compose

## Requirements

- Docker + Docker Compose
- Cameras accessible over the local network via RTSP

> The entire stack runs on-premise. RTSP streams never leave the local network.

## Running it

### 1. Configure environment

```bash
cp .env.example .env
```

Open `.env` and set two required secrets:

```env
NEXTAUTH_SECRET=any-long-random-string
VISION_WEBHOOK_SECRET=another-long-random-string
```

Everything else has sensible defaults.

### 2. Start the stack

```bash
docker compose up --build
```

First build takes a few minutes — the Python image pre-downloads the YOLO model (~6 MB).

### 3. Seed the database

In a separate terminal, after the stack is up:

```bash
docker compose exec web npx prisma db seed
```

This creates two default users:

| Role     | Email                         | Password      |
|----------|-------------------------------|---------------|
| Admin    | admin@wheretosit.local        | admin123      |
| Operator | operator@wheretosit.local     | operator123   |

Change these passwords after first login in the database directly, or add a password-change endpoint.

### 4. Open the app

- **App**: http://localhost:3000
- Log in as admin to set up an event, or as operator to watch the seat grid.

---

## Admin workflow

### Create an event
1. Go to **Event** → click **New event**
2. Fill in name, venue, and date → **Create**

### Add cameras
1. Go to **Cameras** → select your event → click **Add camera**
2. Enter a name and the RTSP URL (e.g. `rtsp://192.168.1.100:554/stream`)
3. Repeat for each camera, positioning them so zones don't overlap

### Generate and validate the seat grid
1. Go to **Grid** → select event and camera → click **Detect seats**
2. The AI grabs a live frame and detects seats automatically
3. Review the overlay:
   - **Click a seat** to remove it (false positive)
   - **Click an empty area** to add a missed seat
4. Click **Confirm grid** to save

Repeat for each camera.

### Activate the event
1. Go to **Event** → find your event → click **Activate**
2. All camera workers start immediately
3. Share `http://localhost:3000/operator/seats` with your front-desk team

### End the event
Go to **Event** → click **End event**. Camera workers stop and the grid freezes.

---

## Operator view

The operator view (`/operator/seats`) shows:

- **Green** — seat is available
- **Red** — seat is occupied
- **Grey** — camera offline, last known state shown
- **Alert banner** — appears when a camera goes offline, listing which cameras are affected
- **Live indicator** — top-right dot shows connection status

The view reconnects automatically if the SSE connection drops.

---

## Configuration

All AI parameters are adjustable in **Settings** (admin only) or via environment variables:

| Setting                  | Env var                    | Default | Description                                      |
|--------------------------|----------------------------|---------|--------------------------------------------------|
| Frame interval           | `FRAME_INTERVAL_SECONDS`   | `3`     | Seconds between frame analyses per camera        |
| Confidence threshold     | `CONFIDENCE_THRESHOLD`     | `0.6`   | Minimum YOLO confidence to count a detection     |
| Consecutive frames       | `CONSECUTIVE_FRAMES`       | `2`     | Detections in a row before confirming state      |

Settings saved in the UI take effect on the next event activation. Currently running camera workers use the values they were started with.

---

## Multiple cameras

Each camera should cover a **non-overlapping zone** of seats. The operator view merges all zones into a single grid. If camera 1 goes offline, only its zone goes grey — other zones remain live.

Position cameras so each has a clear line of sight to its seats. Diagonal angles are fine; perspective correction is applied automatically.

---

## Development

### Run locally (without Docker)

**PostgreSQL**: spin up a local instance or use `docker compose up postgres`.

**Web app**:
```bash
cd web
npm install
cp ../.env.example .env.local
# Set DATABASE_URL, NEXTAUTH_SECRET, VISION_WEBHOOK_SECRET, VISION_SERVICE_URL
npx prisma migrate dev
npx prisma db seed
npm run dev
```

**Vision service**:
```bash
cd vision
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
WEBHOOK_URL=http://localhost:3000/api/seat-state/webhook \
VISION_WEBHOOK_SECRET=your-secret \
uvicorn main:app --reload --port 8000
```

### Database

```bash
# Open Prisma Studio (postgres is exposed on host port 5433)
cd web && DATABASE_URL=postgresql://postgres:postgres@localhost:5433/wheretosit npm run db:studio

# Create a new migration after schema changes
cd web && npm run db:migrate
```
