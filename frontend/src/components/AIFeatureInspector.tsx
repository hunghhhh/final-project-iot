import React, { useState, useEffect } from 'react';
import {
  Cpu,
  Layers,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Database,
  RefreshCw,
  Sliders,
  WifiOff,
  ShieldAlert,
  ShieldCheck,
  BarChart3,
} from 'lucide-react';
import type { SensorPacket, AlertRecord, SecurityEventRecord } from '../types/iot';
import { ModelWeightsPanel } from './ModelWeightsPanel';

interface AIFeatureInspectorProps {
  packet: SensorPacket | null;
  deviceId?: string;
}

export const AIFeatureInspector: React.FC<AIFeatureInspectorProps> = ({ packet, deviceId }) => {
  const [activeTab, setActiveTab] = useState<'features' | 'models' | 'weights' | 'history' | 'security'>('features');
  const [alerts, setAlerts] = useState<AlertRecord[]>([]);
  const [loadingAlerts, setLoadingAlerts] = useState<boolean>(false);
  const [filterScope, setFilterScope] = useState<'selected' | 'all'>('selected');
  const [securityEvents, setSecurityEvents] = useState<SecurityEventRecord[]>([]);
  const [blockedTotal, setBlockedTotal] = useState<number>(0);
  const [loadingSecurity, setLoadingSecurity] = useState<boolean>(false);

  const isAiOffline = packet !== null && packet.aiOnline === false;
  const diag = isAiOffline ? undefined : packet?.aiDiagnostics;
  const features = diag?.features || [];
  const details = diag?.details || {};

  // Fetch recent alerts from backend (scoped to active device or full fleet)
  const fetchAlerts = async () => {
    setLoadingAlerts(true);
    try {
      const qs =
        filterScope === 'selected' && deviceId
          ? `?deviceId=${encodeURIComponent(deviceId)}`
          : '';
      const res = await fetch(`http://localhost:3001/api/alerts${qs}`);
      if (res.ok) {
        const data = await res.json();
        setAlerts(data);
      }
    } catch {
      // Backend might be offline
    } finally {
      setLoadingAlerts(false);
    }
  };

  // Fetch recent security events from WAF & OT control guard
  const fetchSecurityEvents = async () => {
    setLoadingSecurity(true);
    try {
      const res = await fetch('http://localhost:3001/api/security/events');
      if (res.ok) {
        const data = await res.json();
        setSecurityEvents(Array.isArray(data?.events) ? data.events : []);
        setBlockedTotal(typeof data?.summary?.totalBlocked === 'number' ? data.summary.totalBlocked : 0);
      }
    } catch {
      // Backend might be offline
    } finally {
      setLoadingSecurity(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'history') {
      fetchAlerts();
    } else if (activeTab === 'security') {
      fetchSecurityEvents();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, deviceId, filterScope]);

  return (
    <div id="ai-inspector" className="scada-panel rounded-xl overflow-hidden flex flex-col">
      {/* ─── Header: AI Inspector ────────────────────────────────────────── */}
      <div className="scada-header-bar px-5 py-3.5 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-cyan-500/15 text-cyan-300 rounded-lg border border-cyan-400/30">
            <Cpu className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-cyan-100 tracking-wide">
              AI Neural Pipeline &amp; Feature Extraction Inspector
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Real-time decomposition of 500ms sensor telemetry into normalized Z-scores and dual-model inference
            </p>
          </div>
        </div>

        {/* Tabs & AI Engine Status Badge */}
        <div className="flex flex-wrap items-center gap-2.5">
          {isAiOffline ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-950/80 text-rose-300 border border-rose-500/70 animate-pulse">
              <WifiOff className="h-3 w-3" />
              AI OFFLINE (:8000)
            </span>
          ) : diag ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-950/70 text-emerald-300 border border-emerald-500/50">
              <CheckCircle2 className="h-3 w-3" />
              AI ONLINE ({diag.latencyMs}ms)
            </span>
          ) : null}

          <div className="flex bg-[#030e26] p-1 rounded-lg border border-cyan-400/25 text-xs font-semibold text-slate-400">
            <button
              type="button"
              onClick={() => setActiveTab('features')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-md transition-all cursor-pointer ${
                activeTab === 'features'
                  ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/50 shadow-[0_0_10px_rgba(34,211,238,0.18)]'
                  : 'hover:text-slate-200 border border-transparent'
              }`}
            >
              <Sliders className="h-3.5 w-3.5" />
              Feature Vectors
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('models')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-md transition-all cursor-pointer ${
                activeTab === 'models'
                  ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/50 shadow-[0_0_10px_rgba(34,211,238,0.18)]'
                  : 'hover:text-slate-200 border border-transparent'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              Dual-Model State
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('weights')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-md transition-all cursor-pointer ${
                activeTab === 'weights'
                  ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/50 shadow-[0_0_10px_rgba(34,211,238,0.18)]'
                  : 'hover:text-slate-200 border border-transparent'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              Model &amp; Weights
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-md transition-all cursor-pointer ${
                activeTab === 'history'
                  ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/50 shadow-[0_0_10px_rgba(34,211,238,0.18)]'
                  : 'hover:text-slate-200 border border-transparent'
              }`}
            >
              <Database className="h-3.5 w-3.5" />
              Alert History
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('security')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-md transition-all cursor-pointer ${
                activeTab === 'security'
                  ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/50 shadow-[0_0_10px_rgba(34,211,238,0.18)]'
                  : 'hover:text-slate-200 border border-transparent'
              }`}
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              Security Log
              {blockedTotal > 0 && (
                <span className="ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-rose-600 text-white">
                  {blockedTotal}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>

      <div className="p-5 flex flex-col gap-4">
        {/* ─── TAB 1: Feature Extraction Table ───────────────────────────── */}
        {activeTab === 'features' && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
              <span>
                Showing <strong className="text-cyan-200">6 extracted physical dimensions</strong> normalized against official CWRU baseline (StandardScaler)
              </span>
              <div className="flex items-center gap-3">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" /> Nominal (&le;2&sigma;)
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-400" /> Elevated (2&ndash;3.5&sigma;)
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-rose-500" /> Critical (&gt;3.5&sigma;)
                </span>
              </div>
            </div>

            <div className="overflow-x-auto rounded-lg border border-cyan-400/20 bg-[#04112b]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#061c44] text-cyan-300 font-semibold uppercase tracking-wider text-[11px] border-b border-cyan-400/25">
                  <tr>
                    <th className="py-3 px-4">Physical Dimension</th>
                    <th className="py-3 px-4">Sensor Source</th>
                    <th className="py-3 px-4">Real-Time Reading</th>
                    <th className="py-3 px-4">CWRU Baseline (&mu; &plusmn; &sigma;)</th>
                    <th className="py-3 px-4">Normalized Z-Score</th>
                    <th className="py-3 px-4 text-center">Safety Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cyan-950/80 font-mono text-slate-200">
                  {features.length > 0 ? (
                    features.map((item, idx) => {
                      const isCritical = item.status === 'CRITICAL';
                      const isWarning = item.status === 'WARNING';

                      return (
                        <tr
                          key={idx}
                          className={`transition-colors ${
                            isCritical
                              ? 'bg-rose-950/45 font-semibold'
                              : isWarning
                              ? 'bg-amber-950/35'
                              : 'hover:bg-cyan-950/35'
                          }`}
                        >
                          <td className="py-2.5 px-4 font-sans font-bold text-slate-100">
                            {item.name}
                          </td>
                          <td className="py-2.5 px-4 text-slate-400 font-sans">
                            {item.sensor}
                          </td>
                          <td className="py-2.5 px-4 font-extrabold text-cyan-200">
                            {item.raw.toFixed(item.unit === 'mm/s' ? 3 : 2)}{' '}
                            <span className="text-[10px] text-slate-400 font-normal font-sans">
                              {item.unit}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-slate-400">
                            {item.mean.toFixed(item.unit === 'mm/s' ? 3 : 2)} &plusmn;{' '}
                            {item.std.toFixed(3)}
                          </td>
                          <td className="py-2.5 px-4">
                            <span
                              className={`px-2 py-0.5 rounded font-bold text-xs ${
                                isCritical
                                  ? 'bg-rose-600 text-white'
                                  : isWarning
                                  ? 'bg-amber-500 text-slate-950'
                                  : 'bg-cyan-950/80 text-cyan-200 border border-cyan-500/30'
                              }`}
                            >
                              {item.zScore > 0 ? `+${item.zScore.toFixed(2)}` : item.zScore.toFixed(2)}&sigma;
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-center font-sans">
                            {isCritical ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-950/90 text-rose-300 border border-rose-500/70 animate-pulse">
                                <XCircle className="h-3.5 w-3.5 text-rose-400" />
                                CRITICAL SPIKE
                              </span>
                            ) : isWarning ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-950/80 text-amber-300 border border-amber-500/60">
                                <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                                ELEVATED
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-950/70 text-emerald-300 border border-emerald-500/45">
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                                NOMINAL
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  ) : isAiOffline ? (
                    <tr>
                      <td colSpan={6} className="py-8 px-4 text-center font-sans">
                        <div className="inline-flex items-center gap-2 text-rose-300 font-semibold text-xs bg-rose-950/70 border border-rose-500/60 rounded-xl px-4 py-2.5">
                          <WifiOff className="h-4 w-4 shrink-0 text-rose-400" />
                          <span>
                            AI Inference Engine Offline (http://127.0.0.1:8000) &mdash; CWRU StandardScaler Z-scores and feature vectors are unavailable while the FastAPI microservice is stopped.
                          </span>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400 font-sans">
                        Waiting for AI telemetry stream packet...
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ─── TAB 2: Dual-Model State Decomposition ────────────────────── */}
        {activeTab === 'models' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Card 1: Isolation Forest */}
            <div className="bg-[#04112b] rounded-xl p-5 border border-cyan-400/20 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between pb-3 border-b border-cyan-400/20">
                  <div className="flex items-center gap-2">
                    <div className="w-2.5 h-2.5 rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.8)]" />
                    <h3 className="font-bold text-cyan-100 text-sm">
                      Model 1: Isolation Forest
                    </h3>
                  </div>
                  <span className="text-[11px] px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-200 border border-cyan-400/30 font-semibold">
                    Point Shock Detector
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-2.5 leading-relaxed">
                  Constructs 150 randomized decision isolation trees to measure path length of the current 6D vector. Point anomalies require significantly fewer splits.
                </p>

                <div className="mt-4 space-y-2 text-xs">
                  <div className="flex justify-between py-1.5 border-b border-cyan-950 font-mono">
                    <span className="text-slate-400 font-sans">Raw Tree Decision Score:</span>
                    <span className={`font-bold ${isAiOffline ? 'text-rose-400' : 'text-slate-100'}`}>
                      {isAiOffline
                        ? 'OFFLINE'
                        : details.iso_raw_score !== undefined
                        ? details.iso_raw_score.toFixed(4)
                        : '--'}
                    </span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-cyan-950 font-mono">
                    <span className="text-slate-400 font-sans">Isolation Threshold:</span>
                    <span className="text-slate-400">
                      {details.iso_threshold !== undefined ? details.iso_threshold.toFixed(4) : '-0.5509'} (CWRU offset_)
                    </span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-cyan-950 font-mono">
                    <span className="text-slate-400 font-sans">Normalized Risk Index:</span>
                    <span className={`font-bold ${isAiOffline ? 'text-rose-400' : 'text-cyan-300'}`}>
                      {isAiOffline
                        ? 'OFFLINE'
                        : details.iso_anomaly_score !== undefined
                        ? `${(details.iso_anomaly_score * 100).toFixed(1)}%`
                        : '--'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-cyan-400/15 text-xs flex items-center justify-between text-slate-400">
                <span>150 Trees (Single-Point)</span>
                <span className="font-semibold text-emerald-300">Specialty: Bearing Crack Spikes</span>
              </div>
            </div>

            {/* Card 2: PyTorch LSTM Autoencoder */}
            <div className="bg-[#04112b] rounded-xl p-5 border border-cyan-400/20 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between pb-3 border-b border-cyan-400/20">
                  <div className="flex items-center gap-2">
                    <div className="w-2.5 h-2.5 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.8)]" />
                    <h3 className="font-bold text-amber-100 text-sm">
                      Model 2: PyTorch LSTM Autoencoder
                    </h3>
                  </div>
                  <span className="text-[11px] px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 border border-amber-400/30 font-semibold">
                    Temporal Sequence Reconstruction
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-2.5 leading-relaxed">
                  Compresses a sliding sequence of 10 consecutive vectors into 16 latent dimensions and measures Mean Squared Error (MSE) during waveform reconstruction.
                </p>

                <div className="mt-4 space-y-2 text-xs">
                  <div className="flex justify-between py-1.5 border-b border-cyan-950 font-mono">
                    <span className="text-slate-400 font-sans">Reconstruction MSE Error:</span>
                    <span className={`font-bold ${isAiOffline ? 'text-rose-400' : 'text-slate-100'}`}>
                      {isAiOffline
                        ? 'OFFLINE'
                        : details.lstm_reconstruction_error !== undefined
                        ? details.lstm_reconstruction_error.toFixed(4)
                        : '--'}
                    </span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-cyan-950 font-mono">
                    <span className="text-slate-400 font-sans">MSE Damage Threshold:</span>
                    <span className="text-slate-400">
                      {details.lstm_threshold !== undefined ? details.lstm_threshold.toFixed(4) : '5.000'} (CWRU 95th %ile)
                    </span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-cyan-950 font-mono">
                    <span className="text-slate-400 font-sans">Sequential Anomaly Score:</span>
                    <span className={`font-bold ${isAiOffline ? 'text-rose-400' : 'text-amber-300'}`}>
                      {isAiOffline
                        ? 'OFFLINE'
                        : details.lstm_anomaly_score !== undefined
                        ? `${(details.lstm_anomaly_score * 100).toFixed(1)}%`
                        : '--'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-cyan-400/15 text-xs flex items-center justify-between text-slate-400">
                <span>Sliding Window: 10 frames</span>
                <span className="font-semibold text-amber-300">Specialty: Thermal &amp; Rotor Drift</span>
              </div>
            </div>
          </div>
        )}

        {/* ─── TAB 3: Model & Weights + Benchmark Evaluation ───────────── */}
        {activeTab === 'weights' && <ModelWeightsPanel isAiOffline={isAiOffline} />}

        {/* ─── TAB 4: Recent AI Alert History Log ───────────────────────── */}
        {activeTab === 'history' && (
          <div id="alert-history" className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
              <span>
                Real-time audit log of critical faults captured by the AI interlock and persisted into SQLite
              </span>
              <div className="flex items-center gap-3">
                <div className="flex bg-[#030e26] p-0.5 rounded-md border border-cyan-400/25 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setFilterScope('selected')}
                    className={`px-2 py-0.5 rounded cursor-pointer transition-colors ${
                      filterScope === 'selected'
                        ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/40'
                        : 'text-slate-400 hover:text-slate-200 border border-transparent'
                    }`}
                  >
                    Selected Motor
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterScope('all')}
                    className={`px-2 py-0.5 rounded cursor-pointer transition-colors ${
                      filterScope === 'all'
                        ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/40'
                        : 'text-slate-400 hover:text-slate-200 border border-transparent'
                    }`}
                  >
                    All Fleet
                  </button>
                </div>
                <button
                  type="button"
                  onClick={fetchAlerts}
                  className="flex items-center gap-1.5 text-cyan-300 hover:text-cyan-200 font-semibold cursor-pointer"
                >
                  <RefreshCw className={`h-3 w-3 ${loadingAlerts ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              </div>
            </div>

            <div className="overflow-x-auto rounded-lg border border-cyan-400/20 bg-[#04112b] max-h-72">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#061c44] text-cyan-300 font-semibold uppercase tracking-wider text-[11px] border-b border-cyan-400/25 sticky top-0">
                  <tr>
                    <th className="py-2.5 px-4">Timestamp</th>
                    <th className="py-2.5 px-4">Device</th>
                    <th className="py-2.5 px-4">Severity</th>
                    <th className="py-2.5 px-4">AI Model</th>
                    <th className="py-2.5 px-4">Anomaly Score</th>
                    <th className="py-2.5 px-4">Fault Classification</th>
                    <th className="py-2.5 px-4">Root Cause Diagnostic</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cyan-950/80 font-mono text-slate-200">
                  {alerts.length > 0 ? (
                    alerts.map((alert) => (
                      <tr key={alert.id} className="hover:bg-cyan-950/35">
                        <td className="py-2.5 px-4 text-slate-400 font-sans whitespace-nowrap">
                          {new Date(alert.createdAt).toLocaleTimeString()}
                        </td>
                        <td className="py-2.5 px-4 text-cyan-200 font-semibold whitespace-nowrap">
                          {alert.deviceId}
                        </td>
                        <td className="py-2.5 px-4 font-sans">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              alert.severity === 'CRITICAL'
                                ? 'bg-rose-950 text-rose-300 border border-rose-500/60'
                                : 'bg-amber-950 text-amber-300 border border-amber-500/60'
                            }`}
                          >
                            {alert.severity}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 font-sans text-slate-300">
                          {alert.modelName}
                        </td>
                        <td className="py-2.5 px-4 font-bold text-cyan-200">
                          {(alert.anomalyScore * 100).toFixed(1)}%
                        </td>
                        <td className="py-2.5 px-4 font-sans font-bold text-slate-100">
                          {alert.faultType || 'unspecified'}
                        </td>
                        <td className="py-2.5 px-4 font-sans text-slate-400 truncate max-w-xs">
                          {alert.message}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400 font-sans">
                        {loadingAlerts
                          ? 'Fetching alert records...'
                          : 'No critical anomaly alerts logged yet. System operating within nominal bounds.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ─── TAB 4: OT Security & WAF Audit Log ──────────────────────── */}
        {activeTab === 'security' && (
          <div id="security-log" className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-950/70 text-emerald-300 border border-emerald-500/45">
                  <ShieldCheck className="h-3 w-3" />
                  Token Auth: Active
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#04112b] text-cyan-200 border border-cyan-400/30">
                  HTTP Rate Limit: 60/10s
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#04112b] text-cyan-200 border border-cyan-400/30">
                  WAF: SQLi / XSS / Traversal
                </span>
              </div>
              <button
                type="button"
                onClick={fetchSecurityEvents}
                className="flex items-center gap-1.5 text-cyan-300 hover:text-cyan-200 font-semibold cursor-pointer"
              >
                <RefreshCw className={`h-3 w-3 ${loadingSecurity ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>

            <div className="overflow-x-auto rounded-lg border border-cyan-400/20 bg-[#04112b] max-h-72">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#061c44] text-cyan-300 font-semibold uppercase tracking-wider text-[11px] border-b border-cyan-400/25 sticky top-0">
                  <tr>
                    <th className="py-2.5 px-4">Timestamp</th>
                    <th className="py-2.5 px-4">Source IP</th>
                    <th className="py-2.5 px-4">Channel / Endpoint</th>
                    <th className="py-2.5 px-4">Threat Type</th>
                    <th className="py-2.5 px-4">Risk Score</th>
                    <th className="py-2.5 px-4">Action</th>
                    <th className="py-2.5 px-4">Payload Snippet</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cyan-950/80 font-mono text-slate-200">
                  {securityEvents.length > 0 ? (
                    securityEvents.map((ev) => (
                      <tr key={ev.id} className="hover:bg-cyan-950/35">
                        <td className="py-2.5 px-4 text-slate-400 font-sans whitespace-nowrap">
                          {new Date(ev.createdAt).toLocaleTimeString()}
                        </td>
                        <td className="py-2.5 px-4 text-slate-300 whitespace-nowrap">{ev.ip}</td>
                        <td className="py-2.5 px-4 text-cyan-200 whitespace-nowrap">
                          {ev.method} {ev.endpoint}
                        </td>
                        <td className="py-2.5 px-4 font-sans">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              ev.threat === 'sql_injection' || ev.threat === 'xss'
                                ? 'bg-rose-950 text-rose-300 border border-rose-500/60'
                                : 'bg-amber-950 text-amber-300 border border-amber-500/60'
                            }`}
                          >
                            {ev.threat}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 font-bold text-rose-300">
                          {(ev.riskScore * 100).toFixed(0)}%
                        </td>
                        <td className="py-2.5 px-4 font-sans">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-600 text-white">
                            {ev.blocked ? 'BLOCKED' : 'LOGGED'}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 font-mono text-[11px] text-slate-400 truncate max-w-xs" title={ev.payload || ''}>
                          {ev.payload || '--'}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400 font-sans">
                        {loadingSecurity
                          ? 'Fetching security audit records...'
                          : 'No security violations or blocked requests logged yet. OT perimeter nominal.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
