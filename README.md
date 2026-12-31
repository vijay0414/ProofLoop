# ProofLoop – Evidence-First Field Task Copilot

ProofLoop is an AI-powered field service management application designed for technicians handling AC repair, washing machine repair, refrigerator service, electrical repair, and customer-care services.

This repository currently contains **Phase 1: Architecture, Design System & Working Foundation**.

---

## Tech Stack

### Frontend (`Frontend/`)
- **React 18** + **Vite**
- **Tailwind CSS** (custom ProofLoop color tokens & class-based dark mode)
- **React Router v6**
- **Axios** (pre-configured API client with auth header & error normalization)
- **React Hook Form** + **Zod** (`@hookform/resolvers`)
- **Lucide React** icons
- **Recharts** data visualization
- **Socket.IO Client**

### Backend (`Backend/`)
- **Node.js** (ES Modules) + **Express.js**
- **MongoDB Atlas** via **Mongoose**
- **Socket.IO** real-time server
- **JWT** (`jsonwebtoken`) & **bcrypt** (middleware scaffolded)
- **Multer** + **Cloudinary** (upload filter & SDK configured)
- **Helmet**, **CORS**, **Morgan**, **Zod** env/error handling

---

## Design System (Minimal White & Green)

- **Typography:** Inter
- **Theme:** Light & Dark mode with user-controlled toggle persisted in `localStorage` (`proofloop-theme`)

| Token | Light | Dark |
| --- | --- | --- |
| Primary Green | `#166534` | `#166534` |
| Accent Green | `#22C55E` | `#22C55E` |
| Background | `#F8FAF9` | `#101713` |
| Sidebar | `#FFFFFF` | `#17221B` |
| Card | `#FFFFFF` | `#1C2921` |
| Primary Text | `#1E293B` | `#F1F5F2` |
| Secondary Text | `#64748B` | `#A3B3A8` |
| Border | `#E2E8E5` | `#304238` |

---

## Folder Structure

```text
.
├── Frontend/                # React + Vite frontend
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   ├── postcss.config.js
│   ├── tailwind.config.js
│   ├── vite.config.js
│   └── src/
│       ├── components/
│       │   ├── layout/      # AppLayout, Sidebar, Topbar
│       │   └── ui/          # Button, Input, Textarea, Select, Card, Badge, Table, Modal, States, ThemeToggle
│       ├── context/         # ThemeContext (light/dark persistence)
│       ├── hooks/           # useHealthCheck
│       ├── lib/             # api.js (Axios), socket.js, utils.js
│       ├── pages/           # DashboardPage, DesignSystemPage, ModulePlaceholderPage, NotFoundPage
│       ├── App.jsx
│       ├── index.css        # Design tokens & Tailwind base
│       └── main.jsx
├── Backend/                 # Express + MongoDB Atlas backend
│   ├── .env.example
│   ├── package.json
│   └── src/
│       ├── config/          # env.js, db.js, cloudinary.js, cors.js
│       ├── middlewares/     # errorHandler.js, auth.js, upload.js
│       ├── routes/          # index.js, health.routes.js
│       ├── sockets/         # index.js (Socket.IO)
│       ├── utils/           # ApiError.js, ApiResponse.js, asyncHandler.js
│       ├── app.js
│       └── server.js
├── .gitignore
├── package.json             # Root workspace scripts
└── README.md
```

---

## Setup Instructions

### 1. Install Dependencies

From the project root:

```bash
npm run install:all
```

Or separately:

```bash
npm install --prefix Backend
npm install --prefix Frontend
```

### 2. Configure Environment Variables

Copy the example environment files and populate your own credentials (no hardcoded secrets are committed):

```bash
# Backend
cp Backend/.env.example Backend/.env

# Frontend
cp Frontend/.env.example Frontend/.env
```

> On Windows PowerShell, use `Copy-Item Backend\.env.example Backend\.env` and `Copy-Item Frontend\.env.example Frontend\.env`.

#### Required `Backend/.env` values for full functionality
- `MONGODB_URI` — MongoDB Atlas connection string
- `JWT_SECRET` — Strong random string for signing JWT tokens
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` — Cloudinary credentials for photos & voice notes

> The server will start cleanly without MongoDB/Cloudinary credentials in development so you can verify `/api/health` immediately; each service reports `unconfigured` / `configured` accurately.

### 3. Run Development Servers

Open two terminals from the project root:

```bash
# Terminal 1 – Backend API (http://localhost:5000)
npm run dev:server

# Terminal 2 – Frontend App (http://localhost:5173)
npm run dev:client
```

### 4. Verify Health Check

Visit or curl:

```text
GET http://localhost:5000/api/health
```

The Overview page in the frontend automatically fetches this live endpoint and displays the real dependency status.

---

## Available Scripts

| Script | Description |
| --- | --- |
| `npm run install:all` | Install dependencies for both `Backend/` and `Frontend/` |
| `npm run dev:server` | Start Express backend with Nodemon |
| `npm run start:server` | Start Express backend in Node |
| `npm run dev:client` | Start Vite frontend dev server |
| `npm run build:client` | Create production Vite build in `Frontend/dist/` |
| `npm run preview:client` | Preview production Vite build locally |

---

## Roadmap

- **Phase 1 (Current):** Architecture, Minimal White & Green design system, light/dark theme, Express + MongoDB Atlas + Socket.IO foundation, health check.
- **Phase 2:** Authentication (JWT + bcrypt), User roles, Service Jobs CRUD, Equipment & Customer models, Multer + Cloudinary Evidence Vault.
- **Phase 3:** AI evidence extraction, contradiction detection, real-time Socket.IO updates, and downloadable Service Reports.
