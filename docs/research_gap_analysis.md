# Research Benchmark & Project Gap Analysis
## Machine Learning Anomaly Detection for Industrial IoT Sensor Data Streams

---

## 1. Global Benchmark Projects & Industry Standards
Survey of open-source repositories (GitHub), academic publications (IEEE/NeurIPS), and engineering forums (Zhihu/CSDN China, Qiita/Zenn Japan):

### Key Projects Found:
1. **`Ankitnotnani/Smart-Industrial-Machine-Monitoring`**: ESP32 edge processing with hardware FFT for vibration frequency analysis, Isolation Forest for unsupervised anomaly detection, and React Three Fiber 3D Digital Twin.
2. **`Leosuziqi/Fault-Prediction-for-Industrial-Motors`**: Induction motor anomaly detection with Autoencoders for reconstruction loss and CNNs for bearing fault classification.
3. **`Mejri-Mehdi/PredictiveMotorAI`**: TinyML deployed on STM32 microcontrollers for real-time edge vibration anomaly scoring.

### Standard Datasets Used in Top Theses:
* **CWRU Bearing Dataset (Case Western Reserve University)**: Gold standard benchmark for motor bearing faults (ball, inner race, outer race).
* **NASA CMAPSS**: Turbofan engine degradation and Remaining Useful Life (RUL) estimation.
* **SWaT (Secure Water Treatment)**: Industrial ICS/SCADA cyber-physical attack dataset.

---

## 2. Project Gap Analysis: Implementation Status & Remaining Gaps

| Component | Updated Current State | Remaining Gaps / Optional Upgrades |
|---|---|---|
| **AI Engine** | **DONE:** Standalone Python FastAPI (`:8000`) serving `isolation_forest.joblib` + `lstm_autoencoder.pt` + `scaler.joblib` trained on CWRU data; strict `aiOnline` status & explicit `AI OFFLINE` UI with zero simulator score fallback | Keep FastAPI inference latency `< 10 ms` under multi-motor load |
| **Vibration Analysis** | Time-series RMS/Peak telemetry (mm/s) + Z-score feature breakdown in `AIFeatureInspector` | Optional Fast Fourier Transform (FFT) spectrum chart (`1x`, `2x` harmonics) + 1kHz edge simulation |
| **Motor Visual Twin** | Real-time Recharts curves + numeric KPIs | **Pending (Advisor Request):** Live 3D (`three`) + 2D SVG Cutaway 3-phase motor view on SCADA UI |
| **Incident Logging** | **DONE:** Saved in SQLite (`alerts` table) and viewable in Web UI `Alert History` tab (`GET /api/alerts`) | Optional PDF Maintenance Work Order export |
| **Scientific Validation** | **DONE:** CWRU binary benchmark (`BENCHMARK_REPORT.md` — Precision, Recall, F1, Confusion Matrix, latency) | Per-fault-type breakdown (`inner_race`, `outer_race`, `spike`, `drift`, `jam`, `flatline`) |
| **Security Layer** | Architecture specified in `ADR-004` + `security_events` table in Prisma | Fastify WAF middleware (Models 3 & 4) + WebSocket auth/rate-limiting |

---

## 3. Implementation Phases Status
1. **Phase 1 (AI Brain):** **COMPLETED** — Implemented FastAPI in `ai-engine/api/main.py` with Scikit-Learn Isolation Forest and PyTorch LSTM Autoencoder trained on CWRU data.
2. **Phase 2 (Frontend History & Inspector):** **COMPLETED** — Added `AIFeatureInspector.tsx` with Feature Vectors (Z-scores), Dual-Model State, and SQLite Alert History tab.
3. **Phase 3 (Evaluation & Metrics):** **COMPLETED (Binary)** — Generated `docs/benchmark/BENCHMARK_REPORT.md`, `confusion_matrices.png`, and `model_comparison.png`.
4. **Phase 4 (Next Work):** Implement live 3D/2D 3-Phase Motor view (advisor requirement), address audit items (RPM label consistency, explicit `AI OFFLINE` handling, per-fault benchmark), and optionally add Health Index/RUL, Multi-Motor Switcher, and AI WAF Security.
