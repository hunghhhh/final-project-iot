# AGENTS.md — Workspace Guide & Project Handoff

> **Primary Onboarding File for Coding Agents (GrokBuild / Codex / Cursor / Antigravity)**
> Repository: `D:\IOT\iot-motor-monitoring` (`https://github.com/hunghhhh/final-project-iot`)
> Thesis Title: *"Smart Predictive Maintenance System for Industrial Motors Using Machine Learning and Real-Time Telemetry"*

---

## 1. Mandatory Reading Order for New Agents

Read these documents before making architectural or thesis-related changes:
1. [`.specify/constitution.md`](.specify/constitution.md) — Core Spec-Driven Development rules, physical thresholds, and safety priorities.
2. [`.specify/specs/001-core-telemetry-and-interlock.md`](.specify/specs/001-core-telemetry-and-interlock.md) — Core telemetry JSON contract & emergency interlock rules.
3. [`docs/adr/decisions.md`](docs/adr/decisions.md) — Architectural Decision Records (`ADR-001` through `ADR-004`).
4. [`docs/benchmark/BENCHMARK_REPORT.md`](docs/benchmark/BENCHMARK_REPORT.md) — Official CWRU evaluation results.
5. [`docs/thesis_writing_guidelines.md`](docs/thesis_writing_guidelines.md) — **Required thesis structure (Industry-Oriented 7-Chapter Track)** and notes for writing the report.
6. [`README.md`](README.md), [`docs/agents/project.md`](docs/agents/project.md), and [`docs/research_gap_analysis.md`](docs/research_gap_analysis.md).

---

## 2. Environment, Language & Coding Constraints

* **OS & Shell:** Windows (`PowerShell 5.1`). **NEVER** use `&&` or `||` in shell commands — use `;` instead.
* **Runtime Versions:** Python `3.11`, Node.js `v24`, TypeScript strict mode (`tsc -b` / `tsc --noEmit`).
* **Language Rule:**
  * All UI text, code comments, docstrings, API contracts, architecture diagrams, and thesis prose **MUST be in English**.
  * Converse/explain to the user in **Vietnamese** when the user prompts in Vietnamese.
* **UI Palette Rule:** Dark Navy Control-Room SCADA Workstation theme (`#02091b` navy backdrop, translucent `.scada-panel` cards with glowing cyan borders, emerald nominal LEDs, amber `#fbbf24` warnings, and rose `#f43f5e` critical alarms). Follows ANSI/ISA-101 inline alarm presentation (keep operator on main dashboard instead of redirecting to a full-screen blocker).
* **React 19 Warning:** `frontend/package.json` uses **`react@^19.0.0`** and **`vite@^6.1.0`**. Avoid `@react-three/fiber` v8 peer dependency conflicts if building 3D visuals; prefer **vanilla `three` mounted to a `<canvas>` ref**.
* **One-Command Launcher:** `start_all.bat` cleans stale listeners on `:8000`/`:3001`/`:5173`, waits for `:8000/health`, and launches all 4 processes (AI Engine `:8000`, Backend `:3001`, Frontend `:5173`, Simulator); `stop_all.bat` cleanly shuts down all 4 components.
* **Do NOT auto-inject faults in `simulator/main.py`:** Faults must remain strictly CLI-triggered via `simulator/inject_fault.py`.

---

## 3. Current Implemented System State (Verified)

### A. Edge Simulator (`simulator/`)
* `simulator/main.py`: Python 3.11 + `python-socketio`. Streams raw physical telemetry for all 3 seeded industrial fleet motors (`MOTOR_INDUCTION_01`, `MOTOR_INDUCTION_02`, `PUMP_MOTOR_01`) at `0.5s` (`2 Hz` per motor, **zero simulated `anomalyScore`**) to `http://localhost:3001` (`/ws`, event `sensor:data`) calibrated within `<= ±0.35σ` of the CWRU 4-pole healthy baseline (`temperature ~68.01`, `vibration_x ~0.735`, `vibration_y ~0.674`, `vibration_z ~1.331`, `current ~12.39`, `rpm ~1796.9`). Supports isolated per-device or `ALL` fault injection & reset.
* `simulator/inject_fault.py`: CLI tool (`--type spike|drift|jam|flatline|critical --device MOTOR_INDUCTION_01|MOTOR_INDUCTION_02|PUMP_MOTOR_01|ALL --duration 12`) emitting `simulator:fault_command` with a `0.35s` post-emit flush delay before disconnect.

### B. AI Inference Engine (`ai-engine/`)
* **Dataset:** `ai-engine/data/` contains CWRU `.mat` files (`normal.mat` / 97.mat @ 1797 RPM, `inner_race_fault.mat` / 105.mat @ 1772 RPM, `outer_race_fault.mat` / 130.mat @ 1750 RPM) processed by `extract_full_cwru.py` into `cwru_full_dataset.csv` (`1,892` samples: `949` normal, `473` outer_race_fault, `470` inner_race_fault).
* **Trained Models (`ai-engine/models/`):** Trained via `ai-engine/training/train_cwru.py`:
  * `scaler.joblib` (`StandardScaler`)
  * `isolation_forest.joblib` (`scikit-learn`, 150 trees — evaluates `1x6` current vector)
  * `lstm_autoencoder.pt` (`PyTorch`, `seq_len=10`, `n_features=6`, `embedding_dim=16`, saved threshold `0.95665`)
* **Inference API (`ai-engine/api/main.py`):** FastAPI + Uvicorn on port **`8000`**.
  * `GET /health`
  * `GET /api/model-info` — returns serialized artifact sizes, `StandardScaler` fit stats (`759` rows), `IsolationForest` (`150` trees, `9,383` split nodes, split shares, sample root thresholds, `offset_ = -0.5509`), PyTorch LSTM Autoencoder (`10` tensors / `3,814` params, 16-bin weight histogram, `6 × 16` `output_layer.weight` matrix), and loaded `benchmark_summary.json`.
  * `POST /api/predict` — maintains a 10-step `deque` per `deviceId`, computes Z-scores + Isolation Forest (`iso_threshold = iso_model.offset_ = -0.5509`) + LSTM MSE score, applies physical safety bounds (`max_vib > 4.5 mm/s -> >= 0.92`, `temperature > 85°C -> >= 0.90`), returns `anomalyScore`, `isAnomaly`, `severity`, `faultType`, `rootCause`, `latencyMs` (`~11 ms` mean / `< 13 ms` P95), `features` (6 Z-score items), and `details` (including `iso_threshold`).
  * `POST /api/reset` — clears `device_buffers`.
* **Benchmark (`ai-engine/training/benchmark.py` -> `docs/benchmark/BENCHMARK_REPORT.md` & `ai-engine/models/benchmark_summary.json`):**
  * Evaluated using exact production scoring logic from `ai-engine/api/main.py` (calibrated IF `offset_ = -0.5509`, LSTM `threshold = 0.9567`) across `1,133` contiguous CWRU samples (`190` unseen Normal + `470` Inner Race + `473` Outer Race) plus 6 simulated scenarios (`spike`, `drift`, `jam`, `flatline`, `critical`, plus `Transient Micro-Shock (1-frame)`):
  * Isolation Forest: `99.91%` Acc / `99.89%` Prec / `100.00%` Rec / `99.95%` F1 & `0.53%` FPR on CWRU (`9.12 ms` mean / `10.87 ms` P95); `100.0%` F1 on `spike` and `Transient Micro-Shock (1-frame)`, `62.1%` F1 on `drift`.
  * LSTM Autoencoder: `100.00%` Acc/Prec/Rec/F1 & `0.00%` FPR on contiguous CWRU (`0.53 ms` mean / `0.70 ms` P95), `100.0%` F1 on `spike`, `93.3%` F1 on `drift`, `0.0%` F1 on `Transient Micro-Shock (1-frame)` (10-frame MSE dilution).
  * Dual-Tier Ensemble (Production): `99.91%` Acc / `99.89%` Prec / `100.00%` Rec / `99.95%` F1 & `0.53%` FPR on CWRU (`10.89 ms` mean / `12.90 ms` P95); `100.0%` F1 on `spike`, `jam`, `flatline`, `critical`, `Transient Micro-Shock (1-frame)` (`Step 1 / 0.5 s` delay), `99.9%` F1 on CWRU Inner/Outer Race, and **`96.1%` F1 on `drift` (`Step 3 / 1.5 s`)** — beating both standalone models.

### C. Backend Gateway (`backend/`)
* `backend/src/index.ts`: Node.js + TypeScript + Fastify + Socket.IO (`/ws`, port **`3001`**) + Prisma ORM (`prisma/schema.prisma` -> SQLite `prisma/dev.db`).
* Note: Socket.IO attaches directly to `fastify.server` (do NOT wrap with `http.createServer(fastify.server)`, which previously broke HTTP `/api/*` routes).
* On `sensor:data`: validates finite 6-channel telemetry, strips any client AI fields, queries `POST http://127.0.0.1:8000/api/predict` (`400ms` timeout), sets `packet.aiOnline = true` (with real `anomalyScore` + `aiDiagnostics`) or `packet.aiOnline = false` when unreachable (zero fallback score), broadcasts `dashboard:update` immediately, asynchronously persists `SensorReading` (pruning older rows beyond `5,000` entries every `100` writes), and stores `Alert` when `isAnomaly && anomalyScore >= 0.80` (rate-limited `1 / 3s`).
* `backend/src/security.ts`: Zero-dependency OT Security Lite module (`SCADA_API_TOKEN`, `timingSafeEqual` token check, sliding-window rate limiter, and high-precision SQLi/XSS/path-traversal WAF inspection).
* HTTP routes: `/health` (probes AI `:8000` health, reports `aiOnline` and `securityEnabled`), `/api/devices` (ordered by `id` asc), `/api/alerts` (optional `?deviceId=` filter, latest 50 alerts), `/api/ai/model-info` (proxies FastAPI `:8000/api/model-info`), `/api/security/events` (latest 50 blocked/flagged `SecurityEvent` rows + threat summary), `/api/emergency/reset` (requires `x-scada-token`, optional `deviceId` param/body).
* Fastify hooks enforce HTTP rate-limiting (`60 req / 10s` per IP -> `429`) and URL/JSON WAF inspection (`403`), persisting blocked attempts into SQLite `security_events`. Socket.IO control commands (`simulator:fault_command`, `system:reset_request`) require a valid token and obey WS rate-limiting (`10 cmds / 10s`), emitting `security:rejected` otherwise.
* On `system:reset_request` / `POST /api/emergency/reset`: calls `POST /api/reset` on AI Engine (`?device_id=` query parity) and emits per-device or fleet-wide `simulator:reset` + `system:reset`. Clean `SIGINT`/`SIGTERM` shutdown closes Socket.IO, Fastify, and Prisma.
* Seeded DB (`backend/src/seed.ts`): 3 CWRU-calibrated devices (`MOTOR_INDUCTION_01`, `MOTOR_INDUCTION_02`, `PUMP_MOTOR_01` at `1.5 kW`, `1797 RPM`).

### D. Frontend SCADA Dashboard (`frontend/`)
* `frontend/src/hooks/useWebSocket.ts`: Fetches `/api/devices`, maintains isolated per-motor `packetsByDevice` and `historyByDevice` (40 points per motor) over Socket.IO (`http://localhost:3001/ws`), and exposes `selectedDeviceId`, `setSelectedDeviceId`, per-device `injectFault`, and per-device / `'ALL'` `resetSystem`.
* `frontend/src/App.tsx`: Dark Navy SCADA Workstation cockpit with trapezoidal top header (`3-Phase Motor Monitoring Workstation`), a 3-card **Multi-Motor Fleet Switcher Bar** with cross-fleet live LED/fault badges, `3 / 6 / 3` column workstation grid (Left: dual dark Recharts streams | Center: live `MotorViewport` | Right: `Live Telemetry Readouts` + `Motor & AI Info.` matrix), collapsible right-edge **`CONTROL`** drawer (per-motor fault buttons + single-motor & fleet-wide reset), and `AIFeatureInspector` below (`Selected Motor` / `All Fleet` alert filter). Handles explicit `AI ENGINE OFFLINE (:8000)` banners/badges alongside inline 2-tier Warning/Critical alarms.
* `frontend/src/components/motor/`: Live interactive motor visualization modules:
  * `MotorViewport.tsx`: Card wrapper with **`3D Model` | `2D Cutaway (Eco)`** view toggle, dynamic Critical/Warning frame border, component-level status pills (`CRITICAL FAULT ACTIVE`, `STATOR OVERHEAT`, `BEARING SHOCK ALERT`, `STATOR OVERCURRENT`, `CURRENT / SENSOR LOSS`, `ROTOR JAM / STALL`), and color-coded live numeric overlay.
  * `useMotorScene.ts`: Vanilla `three` (`0.187.0`, low-power WebGL, disabled shadow maps, DPR capped at `1.5`, auto-pauses when tab hidden or in 2D Eco mode) cutaway motor with coaxial 8-blade pitched cooling fan inside a solid rear guard torus & struts, pulsing red/amber bearings, terminal-box front nameplate (`1.5 kW 460 V 60 Hz / 1797 RPM 12.4 A`), rotor, and 3-phase U/V/W windings that flash red on overcurrent or go dark slate on phase/sensor loss.
  * `MotorCutaway2D.tsx`: Zero-GPU animated SVG cross-section schematic reacting identically to bearing shockwaves, thermal housing colors, overcurrent leads/coils, and speed drops.
  * `mapTelemetry.ts`: Translates live telemetry (`rpm`, `temperature`, `current`, `vibration_x/y/z`, `anomalyScore`) into physical states (`shaftOmega`, `shake`, `housingColor`, `thermalState`, `bearingState`, `currentState`, `rpmState`, `criticalAlarm`, `warningAlarm`) without freezing shaft rotation or vibration shake on high anomaly scores.
* `frontend/src/components/AIFeatureInspector.tsx`: 5-tab inspector (`Feature Vectors` with live Z-score status `NOMINAL <= 2σ` / `WARNING 2–3.5σ` / `CRITICAL > 3.5σ`, `Dual-Model State`, `Model & Weights` via `ModelWeightsPanel.tsx` fetched from `/api/ai/model-info`, `Alert History` fetched via `GET /api/alerts` with `Selected Motor`/`All Fleet` toggle, and `Security Log` fetched via `GET /api/security/events`). (Unused legacy `EmergencyPage.tsx` and `ai-engine/training/train.py` removed.)

---

## 4. Technical Discussions, Audits & Pending Decisions (Carry-Over Context)

### Priority 1 — Advisor Request: Live 3-Phase Induction Motor Visualization (`Implemented`)
* **Requirement:** The academic advisor requested adding a live visual **3-Phase Induction Motor** directly on the Web UI (`App.tsx`) so non-specialists can *see* the motor operating rather than only reading charts/numbers.
* **Implemented Design (`frontend/src/components/motor/`):**
  * Embedded directly on the **same page** (`http://localhost:5173`) inside `MotorViewport.tsx` with a view toggle: **`3D Model` (vanilla Three.js)** | **`2D Cutaway (Eco)` (Zero-GPU SVG)**.
  * **Live WebSocket telemetry (`latestPacket` via `mapTelemetry.ts`):**
    * Shaft & coaxial cooling fan rotation speed proportional to `rpm`.
    * Mechanical vibration shake amplitude & red bearing highlight driven by `vibration_x/y/z` (e.g., `spike`).
    * Stator housing / winding thermal gradient driven by `temperature` (`drift` -> warm/red).
    * Heavy stall + overcurrent indicator on `jam` (`rpm` drop, `current` surge).
    * Stopped shaft / tripped breaker state on `Emergency` (`anomalyScore >= 0.85`).
  * **Laptop Battery Protection:** Lightweight procedural geometry (`three` `powerPreference: 'low-power'`, no `.glb` assets, no dynamic `ShadowMap`, `devicePixelRatio <= 1.5`, pauses on `document.hidden`, unmounts WebGL cleanly when switched to `2D Cutaway (Eco)`).

### Priority 2 — Audited Technical Gaps (Wait for User Confirmation Before Changing Remaining Items)
1. **Hybrid Dataset Disclosure:** `vibration_x/y/z` come from real CWRU `.mat` accelerometer files, whereas `temperature`, `current`, and `rpm` in `extract_full_cwru.py` are physically correlated synthetic values (CWRU lacks thermal/current sensors). Must be stated transparently in thesis Ch. 5/6.
2. **RPM Baseline Alignment (`Fixed`):** `frontend/src/App.tsx` displays **`Synchronous: 1800 RPM (60 Hz)`** and `useMotorScene.ts` nameplate reflects `1.5 kW 460 V 60 Hz / 1797 RPM 12.4 A`, matching Simulator & CWRU `StandardScaler` (`1796.9 / 1797 RPM`), and legacy synthetic `train.py` (`1450 RPM`) has been removed.
3. **Simulator `anomalyScore` Fallback Risk (`Fixed`):** Removed synthetic `anomalyScore` generation from `simulator/main.py`. `backend/src/index.ts` strips any client AI fields and explicitly emits `aiOnline: false` when `:8000` is offline/times out; `App.tsx` and `AIFeatureInspector.tsx` display explicit `AI ENGINE OFFLINE (:8000)` badges/banners while keeping physical sensor monitoring operational.
4. **Hardware Interlock Scope:** Emergency shutdown is currently **software/UI + simulator reset only** (no physical PLC/relay hardware — documented as Future Work in Ch. 6/7).
5. **Per-Fault-Type Evaluation & IF Calibration (`Fixed`):** Calibrated Isolation Forest threshold to `iso_model.offset_` (`-0.5509`) in both `ai-engine/api/main.py` and `ai-engine/training/benchmark.py`, and evaluated Isolation Forest, LSTM Autoencoder, and Dual-Tier Ensemble across all 8 fault scenarios (`inner_race_fault`, `outer_race_fault`, `spike`, `drift`, `jam`, `flatline`, `critical`, `Transient Micro-Shock (1-frame)`) with latency (`mean` & `P95`) and detection delay metrics.

### Priority 3 — Optional Backlog Ideas Discussed
* **Health Index (%) & RUL (Remaining Useful Life):** Derive health score & estimated remaining hours from Z-score / LSTM MSE.
* **Multi-Motor Fleet Switcher (`Implemented`):** Live 3-motor fleet (`MOTOR_INDUCTION_01`, `MOTOR_INDUCTION_02`, `PUMP_MOTOR_01`) with per-device telemetry history, per-motor fault injection & reset, fleet status bar, and `Selected Motor` / `All Fleet` alert filtering.
* **Maintenance Work Order PDF Export** on fault/emergency events.
* **OT Security Lite (`Implemented`, `backend/src/security.ts`):** Constant-time OT token auth on `POST /api/emergency/reset` and Socket.IO control commands (`simulator:fault_command`, `system:reset_request`), sliding-window HTTP/WS rate-limiting, SQLi/XSS/path-traversal WAF preHandler logging to SQLite `security_events`, `GET /api/security/events`, and live `Security Log` tab in `AIFeatureInspector.tsx` (optional ML-based WAF upgrade documented in `ADR-004`).
* **Edge 1kHz+ FFT Simulation / Docker Compose / PostgreSQL Migration.**

---

## 5. Current Git / Workspace State Notes
* Last confirmed push on `main`: `99f35b2` (plus user commits `637285c`, `a1ddff7`).
* Currently in working tree:
* `docs/images/kien truc du an.png` is tracked in git (`0befb5d`) and linked in `README.md` using percent-encoded spacing (`docs/images/kien%20truc%20du%20an.png`) for GitHub CommonMark rendering.
  * `PROJECT_EXPLANATION.txt` deleted in working tree.
  * `docs/thesis_writing_guidelines.md` created and untracked.
