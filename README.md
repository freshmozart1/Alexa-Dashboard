# Alexa Dashboard

A personal smart-home dashboard for the devices you normally control through Alexa —
lamps, sockets, LED strips. It talks to the vendors **directly** (no Amazon APIs, which
don't exist publicly anyway), so everything keeps working with voice *and* gets a fast
visual control surface:

- **Vue 3 + Vite + TypeScript** PWA — installable on your phone, dark mode, glass cards
- **On/off, dimming, color and color temperature** depending on device capabilities
- **Rooms** — group devices, rename them, hide clutter; all editable in Settings
- **Live state** — turn a lamp on by voice and watch its card flip within seconds (WebSocket push)
- **Animated weather background** — a three.js scene driven by live [Open-Meteo](https://open-meteo.com/) data: sun, drifting clouds, rain, snow, fog, thunderstorms, and trees that sway when it's windy
- **Docker** deployment for a Pi / NAS / home server

Supported vendors in v1: **TP-Link Kasa**, **TP-Link Tapo**, **Tuya / Smart Life**
(plus a built-in `mock` adapter for development). TVs are on the roadmap — the device
model already reserves the type.

## Quick start (development)

```bash
npm install
npm run dev          # starts API server (:3123) + Vite dev server (:5173)
```

Open http://localhost:5173. With the default `ADAPTERS=mock` you get eight simulated
devices that also mutate on their own every ~20 s — handy for watching live updates.

```bash
npm test             # server unit tests (vitest)
npm run build        # production build (shared + server + web)
npm start            # serve the production build on :3000
```

## Configuration

Everything is configured through environment variables (see `.env.example`):

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `3000` | HTTP + WebSocket port |
| `ADAPTERS` | `mock` | Comma-separated: `mock`, `kasa`, `tapo`, `tuya` |
| `TAPO_EMAIL` / `TAPO_PASSWORD` | — | TP-Link account credentials (required for `tapo`, even for LAN control) |
| `KASA_HOSTS` | — | Optional static IPs when UDP broadcast discovery can't work |
| `TAPO_HOSTS` | — | Optional static IPs when the TP-Link cloud doesn't report LAN IPs |
| `DATA_DIR` | `./data` | Where `db.json` (rooms, names, Tuya credentials) lives |

## Vendor setup

### Kasa

Zero configuration on a normal flat home network: devices are found via UDP broadcast
and re-scanned every 30 s. In Docker on macOS/Windows or across VLANs, set
`KASA_HOSTS=192.168.1.40,192.168.1.41`.

### Tapo

Set `TAPO_EMAIL` and `TAPO_PASSWORD` (the TP-Link/Tapo app account). Device IPs come
from the TP-Link cloud device list; if it doesn't report them, pin them with
`TAPO_HOSTS`. Note: the library speaks the newer KLAP protocol; a future firmware
update could require a library update (the adapter isolates the blast radius).
Color-temperature control snaps to warm/neutral/daylight presets — a library limitation.

### Tuya / Smart Life (one-time credential extraction)

Tuya devices need a **device ID + local key**. This is the highest-friction step, but
it's one-time (per pairing) and afterwards all control is local — no cloud latency:

1. Create a free account at [iot.tuya.com](https://iot.tuya.com) → Cloud → Create
   project (pick the data center matching your Smart Life app region).
2. In the project: *Devices → Link Tuya App Account* → scan the QR code with the
   Smart Life app. Your devices appear in the console.
3. For each device, grab the `local_key`: *Cloud → API Explorer →
   Device Management → Query Device Details* (`GET /v1.0/devices/{device_id}`), or use
   the [`tuya-cli wizard`](https://github.com/TuyaAPI/cli).
4. Put them into `data/db.json`:

```json
{
  "tuyaDevices": [
    { "id": "bf1234…", "key": "a1b2c3…", "ip": "192.168.1.50", "version": "3.3", "name": "Sideboard Lamp", "type": "light" }
  ]
}
```

`ip` is optional (UDP discovery finds it on a flat network); `version` is the Tuya
protocol version (`3.3` default, newer devices may need `3.4`/`3.5`); `type` is
`plug` (default) or `light`.

**Caveats:** the free cloud project's API subscription expires after a few months —
that only blocks *re-extracting* keys, local control keeps working. Local keys rotate
if you re-pair a device (you'll need to extract them again).

## Docker

```bash
cp .env.example .env    # fill in TAPO_* etc.
docker compose up -d --build
```

The compose file uses `network_mode: host`, which Kasa broadcast discovery and Tuya
UDP lookup need — **this only works on a Linux Docker host** (Pi, NAS, NUC…).
Docker Desktop on macOS/Windows runs containers in a VM that doesn't forward UDP
broadcasts. There, either develop natively (`npm run dev`) or run the container with
a published port and static IPs:

```bash
docker run -d -p 3000:3000 \
  -e ADAPTERS=kasa,tapo,tuya -e KASA_HOSTS=192.168.1.40 -e TAPO_HOSTS=192.168.1.41 \
  -e TAPO_EMAIL=… -e TAPO_PASSWORD=… \
  -v ./data:/data alexa-dashboard
```

(Tuya works without host networking when each device has its `ip` set in `db.json`.)

## HTTPS, geolocation and PWA install

Browser geolocation (for the weather) and PWA installation require a **secure
context** — `https://` or `localhost`. Over plain `http://<lan-ip>:3000`:

- weather: enter your coordinates manually under *Settings → Weather location*
- PWA install: put a reverse proxy with a certificate in front (Caddy makes this a
  two-line config with its internal CA), or use the dashboard in a normal tab

## Verifying real devices

After enabling a vendor adapter, run through this checklist per device:

1. Device appears on the dashboard (trigger *Settings → Scan for new devices* if not).
2. Toggle from the UI — the device switches and the card shows the confirmed state.
3. Say *"Alexa, turn on \<device\>"* — the card flips within ~5 s (Tuya: near-instant).
4. Unplug the device — the card grays out within ~15 s; the server keeps running.
5. Plug it back in — it recovers automatically.
6. Restart the server — names/rooms survive (they live in `data/db.json`).

## Forcing weather scenes

Append `?scene=<kind>` to the URL to preview the background without waiting for the
sky to cooperate: `clear`, `partly`, `overcast`, `fog`, `drizzle`, `rain`, `snow`,
`thunder` — plus `&wind=0.8` and `&night=1`. With *reduce motion* enabled in the OS,
the 3D scene is replaced by a static gradient.

## Architecture

npm-workspaces monorepo:

```
packages/
├── shared/   types + zod schemas + WS message contracts (compile-time checked on both sides)
├── server/   Fastify: REST commands, WS push, device registry, vendor adapters, lowdb persistence
└── web/      Vue 3 PWA: Pinia stores, reconnecting WS client, three.js weather scene
```

- Commands go over REST (each action gets a real HTTP status: `409` offline,
  `422` unsupported); state flows back over the WebSocket to every client.
- Every (re)connect gets a full snapshot — no gap-filling logic anywhere.
- A vendor adapter implements `start/stop/discover/getDevices/set*` and emits
  `found/state/lost`; the registry merges live devices with persisted metadata.
  Adding a new vendor (or TVs) touches nothing outside `devices/adapters/`.
