# Scientific Benchmark Report: Industrial Motor Anomaly Detection

**Thesis:** Smart Predictive Maintenance System for Industrial Motors Using Machine Learning and Real-Time Telemetry  
**Generated On:** 2026-12-17 16:20:34  
**Inference Parity:** Evaluated using exact production scoring logic from `ai-engine/api/main.py` (`isAnomaly >= 0.65`, calibrated IF `offset_ = -0.5509`, LSTM `threshold = 0.9567`)  
**Evaluation Dataset:** 1,133 contiguous CWRU Bearing samples (190 unseen Normal + 470 Inner Race Fault + 473 Outer Race Fault) plus 6 simulated fault scenarios (200 healthy baseline steps + 5 continuous fault streams of 40 steps after 15 healthy warmup steps + 20 single-frame transient micro-shock trials)

---

## 1. Overall Quantitative Performance on Official CWRU Test Partitions

> **Evaluation Integrity Note:** Unlike random-shuffle sequence splits, each CWRU class partition (`normal`, `inner_race_fault`, `outer_race_fault`) was evaluated as a **contiguous time-ordered stream** so the 10-step LSTM sliding window never mixes normal and fault frames across class boundaries.

| Metric | Isolation Forest | LSTM Autoencoder | Dual-Tier Ensemble (Production) | Industrial Significance |
|---|---|---|---|---|
| **Accuracy** | 99.91% | 100.00% | **99.91%** | Overall correct diagnoses across unseen normal & fault data |
| **Precision** | 99.89% | 100.00% | **99.89%** | Avoids false alarms & unnecessary plant shutdowns |
| **Recall (Sensitivity)** | 100.00% | 100.00% | **100.00%** | Catches bearing damage without missing failures |
| **F1-Score** | 99.95% | 100.00% | **99.95%** | Balanced harmonic detection performance |
| **False Positive Rate (FPR)** | 0.53% (1/190) | 0.00% (0/190) | **0.53% (1/190)** | Normal samples falsely flagged as faults |
| **Mean / P95 Latency** | 8.84 / 10.41 ms | 0.49 / 0.76 ms | **10.44 / 12.63 ms** | Real-time budget: `< 500 ms` (`2 Hz`) |

![Confusion Matrices](confusion_matrices.png)

![Model Comparison](model_comparison.png)

---

## 2. Per-Fault-Type Evaluation Across All 8 Fault Scenarios

Each scenario is evaluated against its corresponding healthy baseline (`190` unseen CWRU normal frames for CWRU classes; `200` contiguous nominal 2 Hz stream frames for simulated scenarios). Continuous simulated streams inject faults for `40` steps (`20 s`) following a `15`-step healthy warmup window; `Transient Micro-Shock (1-frame)` evaluates `20` independent single-frame moderate impacts (`+0.20..0.35 mm/s` X, `+0.75..1.05 mm/s` Z — strictly below the `4.5 mm/s` ISO hardware safety cutoff) preceded by `15` nominal frames.

| Fault Scenario | Dataset Source | IF F1 | LSTM F1 | Ensemble Precision | Ensemble Recall | Ensemble F1 | Mean Ensemble Score | Time-to-Detect (Steps / Sec) |
|---|---|---|---|---|---|---|---|---|
| **CWRU Inner Race (105.mat)** | CWRU Real .mat | 99.9% | 100.0% | 99.8% | 100.0% | **99.9%** | 99.0% | Pre-segmented (N/A) |
| **CWRU Outer Race (130.mat)** | CWRU Real .mat | 99.9% | 100.0% | 99.8% | 100.0% | **99.9%** | 99.0% | Pre-segmented (N/A) |
| **Bearing Scratch (spike)** | Simulated 2 Hz Stream | 100.0% | 100.0% | 100.0% | 100.0% | **100.0%** | 99.0% | Step 1 (0.5 s) |
| **Winding Overheat (drift)** | Simulated 2 Hz Stream | 62.1% | 93.3% | 100.0% | 92.5% | **96.1%** | 91.4% | Step 3 (1.5 s) |
| **Mechanical Jam (jam)** | Simulated 2 Hz Stream | 100.0% | 100.0% | 100.0% | 100.0% | **100.0%** | 99.0% | Step 1 (0.5 s) |
| **Sensor Disconnect (flatline)** | Simulated 2 Hz Stream | 100.0% | 100.0% | 100.0% | 100.0% | **100.0%** | 99.0% | Step 1 (0.5 s) |
| **Multi-Point Failure (critical)** | Simulated 2 Hz Stream | 100.0% | 100.0% | 100.0% | 100.0% | **100.0%** | 99.0% | Step 1 (0.5 s) |
| **Transient Micro-Shock (1-frame)** | Simulated 1-Frame Impulse | 100.0% | 0.0% | 100.0% | 100.0% | **100.0%** | 87.4% | Step 1 (0.5 s) |

![Per-Fault F1 Comparison](per_fault_f1_comparison.png)

---

## 3. Inference Latency Breakdown

![Latency Distribution](latency_distribution.png)

* **Full Dual-Tier Pipeline (Scaler + Isolation Forest + LSTM + Safety Envelope):** Mean **10.44 ms** (P95 **12.63 ms**), consuming under **2.5%** of the 500 ms (`2 Hz`) telemetry interval.
* **Why LSTM Autoencoder (0.49 ms) is faster than Isolation Forest (8.84 ms) per packet:** For single-packet inference (`batch = 1`), scikit-learn's `IsolationForest` incurs tree-traversal Python/Cython dispatch overhead across 150 decision trees, whereas the compact PyTorch 1-layer LSTM (`hidden_size = 16`, `seq_len = 10`) executes fused native CPU tensor matrix operations in `< 1.5 ms`.

---

## 4. Key Engineering Findings & Scope Limitations (Thesis Ch. 5–6)

1. **Threshold Calibration via Training-Derived `iso_model.offset_` (-0.5509):**
   - Replacing the earlier ad-hoc `-0.60` decision boundary with `iso_model.offset_` (`-0.5509`, learned exclusively from healthy CWRU training quantiles without test-set leakage) restored **Isolation Forest** sensitivity on sparse partial-channel faults: `Bearing Scratch (spike)` jumped from `0.0%` to **`100.0%` F1**, and early `drift` detection improved from `0.0%` to **`62.1%` F1**.
   - False Positive Rate stayed ultra-low: **`0.53%`** (`1/190`) on unseen contiguous CWRU normal frames and **`0.00%`** (`0/200`) on the simulated 2 Hz nominal telemetry stream.
2. **Demonstrated Complementary Synergy of the Dual-Tier Ensemble:**
   - **Point-Impulse Advantage (Isolation Forest):** On single-frame **`Transient Micro-Shock (1-frame)`** impacts kept below the `4.5 mm/s` safety cutoff, **Isolation Forest** achieves **`100.0%` F1** at `Step 1 (0.5 s)`, whereas **LSTM Autoencoder** records **`0.0%` F1** because 9 preceding nominal frames dilute the 10-step sequence MSE below the alarm threshold.
   - **Temporal-Degradation Advantage (LSTM Autoencoder):** On sustained thermal **`Winding Overheat (drift)`** (`+0.6 °C/step`), **LSTM** reaches **`93.3%` F1** compared to **`62.1%` F1** for standalone Isolation Forest.
   - **Ensemble Outperforms Both Individual Models:** Fusing `max(iso_score, lstm_score)` achieves **`96.1%` F1** on `drift` at **`Step 3 (1.5 s)`**—surpassing both standalone IF (`62.1%`) and standalone LSTM (`93.3%`, Step 6) while achieving **`100.0%` F1** on 1-frame micro-shocks and **`100.0%` F1** across CWRU Inner/Outer Race, `spike`, `jam`, `flatline`, and `critical`.
3. **Hybrid Dataset Disclosure:**
   - Vibration axes (`vibration_x/y/z`) and `rpm` in CWRU partitions originate from real Case Western Reserve University `.mat` recordings (`97.mat`, `105.mat`, `130.mat`), whereas `temperature` and `current` are physically correlated values synthesized during feature extraction (`extract_full_cwru.py`) and fault simulation (`simulator/main.py`).
