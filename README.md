# Machine Learning in Anomaly Detection for Data Streams of Industrial IoT Systems

> **Graduation Thesis** — Faculty of Information Technology  
> An End-to-End Industrial IoT (IIoT) Condition Monitoring & Predictive Maintenance Platform applying Machine Learning models to detect anomalies and trigger automated safety interlocks in real-time.

---

## Problem Statement

In industrial manufacturing environments, continuous rotating machinery (specifically 3-phase AC induction motors) powers critical equipment such as pumps, fans, and compressors. Mechanical degradation (bearing wear, winding overheating, rotor lock) leads to catastrophic failures and severe downtime costs. This project builds a complete, real-time IIoT platform that monitors physical sensor streams, isolates multivariate anomalies with ML models, and actuates automatic protective interlocks.

---

## System Architecture: Three-Stage Node Architecture

![System Architecture](docs/images/kien%20truc%20du%20an.png)

### Architecture Breakdown & Data Flow

The system is organized into a formal **3-Stage Node Pipeline** representing an enterprise IIoT control loop:

#### 1. Stage 1: Light Node (IoT Edge Telemetry)
* **Role & Responsibility:** Edge-level data acquisition, physical sampling, and local telemetry pre-processing.
* **Implementation:** Built with **Python 3.11** (`simulator/main.py` & `simulator/inject_fault.py`) simulating an edge industrial microcontroller mounted on a 3-Phase Induction Motor.
* **Mechanism:**
  * **Initialization & Validation:** Configures baseline device identity (`MOTOR_INDUCTION_01`) and CWRU-aligned healthy baseline parameters (`1796.9 RPM`, `68.01°C`, `12.39 A`, vibration `X=0.735 / Y=0.674 / Z=1.331 mm/s`).
  * **Core Telemetry Sampling:** Continuous 2 Hz (500ms) multi-channel sampling of 4 physical parameter groups (6 telemetry fields):
    * Tri-axial vibration RMS/peak (`vibration_x`, `vibration_y`, `vibration_z` in mm/s) with natural Gaussian noise `N(0, sigma^2)`.
    * Stator winding temperature (`temperature` in °C).
    * Phase current consumption (`current` in A).
    * Shaft rotational velocity (`rpm`).
  * **CLI Anomaly Injection:** On-demand induction of physical fault profiles (`spike`, `drift`, `jam`, `flatline`, `critical`) for live evaluation.
  * **Outbound Transmission:** Emits serialized JSON sensor packets via full-duplex WebSocket (`sensor:data`) to Stage 2.

#### 2. Stage 2: Sync Node / Full Domain (Ingestion Gateway, Storage & AI Inference)
* **Role & Responsibility:** High-throughput streaming ingestion, real-time AI inference orchestration, time-series persistence, and bidirectional control dispatch.
* **Implementation:** Built with **Node.js (TypeScript)**, **Fastify**, **Socket.IO Hub**, and **Prisma ORM** (`backend/src/index.ts`), connected to the decoupled **Python FastAPI AI Engine** (`ai-engine/api/main.py`, port `8000`).
* **Mechanism:**
  * **Receive & Query AI:** Ingests live telemetry streams from Stage 1 over WebSocket (`/ws` path) and sends readings via HTTP `POST /api/predict` (`250ms` timeout) to the AI Engine.
  * **Dual-Tier ML Inference:** Evaluates instantaneous anomalies (**Isolation Forest**) and 10-step temporal drift (**PyTorch LSTM Autoencoder**) trained on the **CWRU Bearing Dataset**, returning `anomalyScore`, normalized Z-scores, `faultType`, and `rootCause` in `< 10 ms`.
  * **Time-Series & Alert Storage:** Persists sensor readings (`SensorReading`) and critical alerts (`Alert`, rate-limited when `anomalyScore >= 0.80`) into **SQLite** (`prisma/dev.db`) via Prisma ORM.
  * **Push Alerts & Broadcast:** Immediately broadcasts enriched telemetry packets (`dashboard:update`) to Stage 3 and exposes `GET /api/alerts` for historical review.

#### 3. Stage 3: Action Node (Response, SCADA Visualization & Inline Safety Control)
* **Role & Responsibility:** Real-time operator SCADA interface, interactive 3D/2D motor state visualization, AI feature explainability, and inline alarm acknowledgement/reset control.
* **Implementation:** Built with **React 19**, **TypeScript**, **Three.js**, **TailwindCSS v4**, **Recharts**, and **Lucide React** (`frontend/src/`).
* **Mechanism:**
  * **Live SCADA Workstation & 3D/2D Motor Twin:** Renders a Dark Navy Control-Room SCADA Workstation (`#02091b` navy surfaces, glowing cyan frames, trapezoidal workstation header) featuring a 3-column cockpit (Left: real-time Recharts vibration & thermal/load waveforms; Center: live **3-Phase Induction Motor** `3D Model` Three.js studio + `2D Cutaway (Eco)` SVG schematic; Right: `Motor Status & Control` LEDs + 1-click UI fault triggers + 4 KPI readouts + `Motor & AI Info.` matrix) with the full **AI Neural Pipeline & Feature Extraction Inspector** (`AIFeatureInspector.tsx`) below.
  * **ISA-101 Inline Alarm Presentation:** Keeps the dashboard, trends, and live motor model visible during anomalies instead of hijacking the screen. Warning/Critical states trigger a persistent 2-tier alarm banner at the top, tint affected KPI cards & LEDs (`WARNING` Amber / `CRITICAL` Red), and highlight faulted motor components directly on both 3D and 2D models (pulsing red bearings on shock, thermal housing color gradient on overheat, blazing gold coils/pulses on overcurrent, real-time RPM drop on jam).
  * **Bidirectional Downlink Control:** Supports both CLI fault injection (`simulator/inject_fault.py`) and 1-click UI fault buttons (`Spike`, `Drift`, `Jam`, `Flatline`, `Critical`), plus **"Acknowledge & Reset"** controls. Clicking Reset emits `system:reset_request` back to Stage 2, clearing the AI 10-step sliding buffer (`POST /api/reset`) and commanding Stage 1 (`simulator:reset`) to restore healthy baseline operation.

---

## Technology Stack & Implementation Mapping

| Stage / Component | Technologies & Tools | Specific Role in System |
|---|---|---|
| **Stage 1 (Light Node)** | **Python 3.11**, `python-socketio` | Emulates edge microcontroller (2 Hz); models CWRU baseline + Gaussian noise and injects CLI faults. |
| **Stage 2 (Sync Node)** | **Node.js**, **Fastify**, **Prisma ORM**, **Socket.IO**, **SQLite** | Ingestion gateway; handles bidirectional WebSocket routing, AI orchestration, and time-series/alert persistence. |
| **Stage 3 (Action Node)** | **React 19**, **TypeScript**, **Vite**, **Three.js**, **TailwindCSS v4**, **Recharts** | Dark Navy SCADA Workstation UI; 3-column cockpit with live 3D/2D motor twin, LED status & fault control pad, real-time waveforms, AI Feature Inspector (`Z-Score`), and ISA-101 inline alarm banners. |
| **AI Subsystem (Engine)** | **Python 3.11**, **FastAPI**, **Uvicorn**, `scikit-learn`, **PyTorch** | Multivariate anomaly scoring using Isolation Forest (transient spikes) and LSTM Autoencoder (10-step temporal drift). |
| **Engineering Standards** | **GitHub Spec-Kit (SDD)**, **Matt Pocock Skills** | Spec-Driven Development via `.specify/constitution.md`, ADRs, and `AGENTS.md`. |

---

## AI / ML Models

| # | Model | Target Layer | Status | Task & Methodology |
|---|-------|-------------|--------|---------------------|
| 1 | **Isolation Forest** | IoT Sensor Stream | Deployed (`:8000`) | Unsupervised tree-based outlier isolation (150 trees); detects sudden vibration spikes in `< 10 ms`. |
| 2 | **LSTM Autoencoder** | IoT Sensor Stream | Deployed (`:8000`) | PyTorch sequence reconstruction (`seq_len=10`, `embedding_dim=16`); high MSE flags thermal drift and wear. |
| 3 | **Traffic Anomaly Detector** | Gateway API | Planned (`ADR-004`) | Evaluates HTTP request frequencies and metadata patterns to mitigate brute-force and DoS attempts. |
| 4 | **TF-IDF + Logistic Regression** | Gateway API | Planned (`ADR-004`) | Lightweight NLP payload inspector to detect SQL Injection and XSS attacks on control endpoints. |

---

## Fault Profiles & Ground Truth

| Fault Profile | Physical Sensor Channel | Signature Pattern | Industrial Meaning |
|---|---|---|---|
| **Bearing Scratch (`spike`)** | Vibration (X, Z) | Rapid instantaneous pulse > 5.5 mm/s | Roller element striking a raceway fissure |
| **Winding Overheat (`drift`)** | Stator Temperature | Steady +0.5°C/step cumulative rise | Thermal runaway, cooling fan failure, dry friction |
| **Mechanical Jam (`jam`)** | Current & RPM | Current > 25A, RPM collapses < 1000 | Rotor obstruction, seized impeller, heavy overload |
| **Catastrophic (`critical`)** | All Channels | Vibration > 10 mm/s, Temp > 95°C, Current > 30A | Multi-point structural failure triggering Emergency Interlock |

---

## Project Structure

```
iot-motor-monitoring/
├── AGENTS.md                  # Root handoff guide & engineering context for AI coding agents
├── start_all.bat              # 1-click Windows launcher for all 4 system components
├── .specify/                  # Spec-Driven Development (github/spec-kit)
│   ├── constitution.md        # Fundamental project constraints and safety rules
│   └── specs/                 # SPEC-001 Core Telemetry & Safety Interlock
├── ai-engine/                 # AI Subsystem (Python 3.11 + FastAPI)
│   ├── api/main.py            # Real-time Dual-Tier Inference HTTP microservice (port 8000)
│   ├── data/                  # Official CWRU .mat datasets & feature extractor scripts
│   ├── models/                # Serialized scaler.joblib, isolation_forest.joblib, lstm_autoencoder.pt
│   └── training/              # train_cwru.py & benchmark.py suite
├── frontend/                  # Stage 3: Action Node (React 19 + Vite + TailwindCSS)
│   └── src/
│       ├── components/        # motor/ (MotorViewport, useMotorScene, MotorCutaway2D, mapTelemetry), AIFeatureInspector.tsx
│       ├── hooks/             # useWebSocket.ts (bidirectional streaming & reset)
│       ├── types/             # iot.ts (Data contracts)
│       └── App.tsx            # Main SCADA operational dashboard
├── backend/                   # Stage 2: Sync Node (Fastify + Prisma Gateway)
│   ├── prisma/
│   │   ├── schema.prisma      # SQLite schema: Device, SensorReading, Alert, SecurityEvent
│   │   └── dev.db             # Local time-series database
│   └── src/
│       ├── index.ts           # Fastify server (port 3001) & Socket.IO WebSocket Hub
│       └── seed.ts            # Seed script for 3 motor assets
├── simulator/                 # Stage 1: Light Node (Python IoT Edge)
│   ├── main.py                # CWRU-calibrated physics engine & 2 Hz packet stream
│   ├── inject_fault.py        # CLI fault injection tool for live demos
│   └── requirements.txt       # Python client dependencies
└── docs/                      # Architecture diagrams, ADRs, benchmarks & thesis guidelines
    ├── images/                # Architecture diagrams
    ├── benchmark/             # BENCHMARK_REPORT.md, confusion_matrices.png, model_comparison.png
    ├── adr/decisions.md       # ADR-001 through ADR-004
    ├── agents/project.md      # Domain glossary and agent configurations
    └── thesis_writing_guidelines.md # Industry-Oriented 7-chapter thesis template & rules
```

---

## Quick Start & Verification

### Prerequisites
* Node.js v20+ / v24+
* Python 3.11+
* Git

### Option A: 1-Click Launch (Windows)
Double-click `start_all.bat` in the project root to launch AI Engine (`:8000`), Backend (`:3001`), Frontend (`:5173`), and Simulator simultaneously.

### Option B: Manual Terminal Startup

#### 1. Start AI Inference Engine (Port 8000)
```powershell
cd ai-engine/api
pip install -r ../requirements.txt
python -m uvicorn main:app --host 127.0.0.1 --port 8000
```

#### 2. Start Ingestion Gateway (Stage 2)
```powershell
cd backend
npm install
npm run db:push
npm run dev
# Server active at http://localhost:3001 (WebSocket hub: ws://localhost:3001/ws)
```

#### 3. Start SCADA Web Dashboard (Stage 3)
```powershell
cd frontend
npm install
npm run dev
# Open browser at http://localhost:5173
```

#### 4. Start IoT Edge Telemetry Node (Stage 1)
```powershell
cd simulator
pip install -r requirements.txt
python main.py
# Streaming starts at 2 packets/second
```

### 5. Trigger Live Anomaly Injection (Evaluation Demo)
Open an additional terminal to dispatch fault commands into the running loop:
```powershell
cd simulator

# Trigger mechanical bearing spike
python inject_fault.py --type spike

# Trigger gradual overheating drift
python inject_fault.py --type drift

# Trigger catastrophic multi-point failure (highlights all KPI cards & 3D/2D motor components in Critical Red)
python inject_fault.py --type critical
```

---

## Roadmap & Status Tracking

### Completed Milestones
- [x] **1. Standalone AI Engine Deployment (`ai-engine/api/main.py`):** Python 3.11 + FastAPI microservice on port `8000` with `/api/predict` and `/api/reset`.
- [x] **2. CWRU Model Training & Serialization (`ai-engine/training/train_cwru.py`):** Trained `IsolationForest`, `LSTMAutoencoder` (PyTorch), and `StandardScaler` on CWRU Bearing Dataset (`cwru_full_dataset.csv`).
- [x] **3. Gateway-to-AI Integration (`backend/src/index.ts`):** Connected Fastify to forward live telemetry to FastAPI and broadcast real AI scores, Z-scores, and root causes.
- [x] **4. Web Audit, AI Inspector & Alert History (`frontend/src/components/AIFeatureInspector.tsx`):** Added 6-channel Z-score Feature Vector table, Dual-Model State view, and SQLite Alert History tab (`GET /api/alerts`).
- [x] **5. Quantitative & Per-Fault-Type Benchmark (`docs/benchmark/BENCHMARK_REPORT.md`):** Evaluated IF (calibrated `offset_ = -0.5509`), LSTM Autoencoder, and Dual-Tier Ensemble using exact production scoring across contiguous CWRU (`99.91%` Acc, `99.95%` F1, `0.53%` FPR, `10.89 ms` mean latency) and all 8 fault scenarios (`100.0%` Ensemble F1 on `spike`/`jam`/`flatline`/`critical`/`Transient Micro-Shock`, `99.9%` on CWRU Inner/Outer Race, and `96.1%` F1 on gradual `drift`).

- [x] **6. Live 3-Phase Induction Motor Visualization & ISA-101 Inline SCADA Alarms:** Interactive `3D Model` (`three`) + zero-GPU `2D Cutaway (Eco)` SVG toggle with inline Critical/Warning banners, dynamic Red/Amber KPI cards, and real-time component-level fault visualization.

- [x] **7. Strict AI Inference & Explicit `AI OFFLINE` Mode (`simulator/main.py`, `backend/src/index.ts`, `frontend/`):** Removed synthetic `anomalyScore` from Edge simulator; Gateway sets `aiOnline: false` with zero fallback when FastAPI (`:8000`) is offline, and Dashboard displays explicit `AI ENGINE OFFLINE (:8000)` banners and badges.

- [x] **8. Multi-Motor Fleet Switcher (`simulator/`, `backend/`, `frontend/`):** Simultaneous `2 Hz` streaming for 3 CWRU-calibrated motors (`MOTOR_INDUCTION_01`, `MOTOR_INDUCTION_02`, `PUMP_MOTOR_01`) with isolated per-motor chart buffers, per-device CLI/UI fault injection & reset (`--device`), live cross-fleet health switcher cards, and `Selected Motor` / `All Fleet` Alert History filtering.
- [x] **9. OT Security Lite & WAF Audit Layer (`backend/src/security.ts`, `Security Log` tab):** Constant-time token authentication on OT reset & fault injection commands, HTTP/WebSocket sliding-window rate limiting, SQLi/XSS/path-traversal WAF inspection persisting blocked attempts to SQLite `security_events` (`GET /api/security/events`), and live `Security Log` tab in SCADA UI.
- [x] **10. Trained Model Weights & Benchmark Inspector (`Model & Weights` tab):** Exposes live in-memory model inspection (`GET /api/ai/model-info`) on the SCADA Web UI: serialized artifact cards, 16-bin LSTM weight histogram (`3,814` params), `6 × 16` `output_layer.weight` heatmap, 10-layer tensor stats, Isolation Forest feature split share (`9,383` splits across `150` trees), and CWRU + 8-scenario benchmark tables.

### Next Planned Enhancements & Fixes
- [ ] **Predictive Extensions (Optional):** Health Index (`%`) & RUL estimation and PDF Maintenance Work Order export.
- [ ] **ML WAF Upgrade (Optional, `ADR-004`):** Extend rule-based WAF with Model 3 (Isolation Forest traffic anomaly) and Model 4 (TF-IDF + Logistic Regression payload classifier).

---

## License

MIT License — Academic Graduation Thesis
