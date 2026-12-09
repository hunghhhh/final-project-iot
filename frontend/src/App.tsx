import { useWebSocket } from './hooks/useWebSocket';
import { AIFeatureInspector } from './components/AIFeatureInspector';
import { MotorViewport } from './components/motor/MotorViewport';
import { mapTelemetry, type AlarmLevel } from './components/motor/mapTelemetry';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import {
  Activity,
  Gauge,
  Thermometer,
  Zap,
  RotateCw,
  AlertTriangle,
  AlertOctagon,
  RotateCcw,
  Radio,
  Server,
  ShieldCheck,
  WifiOff,
  Terminal,
  Info,
} from 'lucide-react';

function getKpiCardStyles(level: AlarmLevel, normalIconClass: string) {
  if (level === 'critical') {
    return {
      card: 'bg-rose-50/95 border-2 border-rose-500 ring-2 ring-rose-500/20 shadow-sm',
      value: 'text-rose-700',
      icon: 'bg-rose-600 text-white animate-pulse',
      chip: { label: 'CRITICAL', className: 'bg-rose-600 text-white' },
    };
  }
  if (level === 'warning') {
    return {
      card: 'bg-amber-50/90 border border-amber-400 ring-1 ring-amber-300/60 shadow-sm',
      value: 'text-amber-700',
      icon: 'bg-amber-500 text-white',
      chip: { label: 'WARNING', className: 'bg-amber-200 text-amber-900' },
    };
  }
  return {
    card: 'bg-white border border-slate-200/80 shadow-sm',
    value: 'text-slate-900',
    icon: normalIconClass,
    chip: null,
  };
}

export default function App() {
  const { isConnected, latestPacket, streamHistory, resetSystem } = useWebSocket();

  // Transform stream history into Recharts data points
  const chartData = streamHistory.map((packet, idx) => ({
    name: new Date(packet.timestamp).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }),
    index: idx,
    temperature: packet.metrics.temperature,
    vibX: packet.metrics.vibration_x,
    vibY: packet.metrics.vibration_y,
    vibZ: packet.metrics.vibration_z,
    current: packet.metrics.current,
    rpm: packet.metrics.rpm,
    score: typeof packet.anomalyScore === 'number' ? packet.anomalyScore * 100 : 0,
  }));

  const metrics = latestPacket?.metrics;
  const fault = latestPacket?.fault;
  const hasPacket = latestPacket !== null;
  const isAiOffline = hasPacket && latestPacket.aiOnline === false;
  const isAiOnline = hasPacket && !isAiOffline && typeof latestPacket.anomalyScore === 'number';
  const score = isAiOnline ? (latestPacket.anomalyScore ?? 0) : null;
  const visual = mapTelemetry(latestPacket);

  const isCritical = visual.criticalAlarm;
  const isWarning = visual.warningAlarm;

  const tempStyle = getKpiCardStyles(visual.thermalState, 'bg-amber-100 text-amber-600');
  const vibStyle = getKpiCardStyles(visual.bearingState, 'bg-blue-100 text-blue-600');
  const currStyle = getKpiCardStyles(visual.currentState, 'bg-blue-100 text-blue-600');
  const rpmStyle = getKpiCardStyles(visual.rpmState, 'bg-amber-100 text-amber-600');

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 p-6 flex flex-col gap-6 font-sans">
      {/* ─── Header: Crisp White Background with Blue & Yellow Accents ──── */}
      <header className="flex flex-col md:flex-row justify-between items-start md:items-center bg-white border border-slate-200 shadow-sm rounded-2xl p-5 gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-blue-600 rounded-xl text-white shadow-md shadow-blue-500/20">
              <Activity className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900">
                IIoT Anomaly Detection SCADA Platform
              </h1>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                Real-Time Condition Monitoring for Industrial Induction Motors
              </p>
            </div>
          </div>
        </div>

        {/* System Status Badges */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div
            className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold border ${
              isConnected
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-rose-50 text-rose-700 border-rose-200 animate-pulse'
            }`}
          >
            <Radio className="h-3.5 w-3.5" />
            {isConnected ? 'GATEWAY CONNECTED' : 'GATEWAY OFFLINE'}
          </div>

          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium bg-slate-100 border border-slate-200 text-slate-700">
            <Server className="h-3.5 w-3.5 text-blue-600" />
            Port: 3001
          </div>

          {isAiOffline ? (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold border bg-rose-50 text-rose-700 border-rose-300 animate-pulse">
              <WifiOff className="h-3.5 w-3.5" />
              AI ENGINE OFFLINE (:8000)
            </div>
          ) : !isAiOnline || score === null ? (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold border bg-slate-100 text-slate-600 border-slate-200">
              <ShieldCheck className="h-3.5 w-3.5" />
              AI ENGINE: STANDBY
            </div>
          ) : (
            <div
              className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold border ${
                score >= 0.85
                  ? 'bg-rose-50 text-rose-700 border-rose-300 animate-pulse'
                  : score >= 0.40
                  ? 'bg-amber-50 text-amber-800 border-amber-300'
                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              CWRU AI Risk: {(score * 100).toFixed(0)}%
              {latestPacket?.aiDiagnostics?.latencyMs && (
                <span className="text-[10px] opacity-75 font-normal">
                  ({latestPacket.aiDiagnostics.latencyMs}ms)
                </span>
              )}
            </div>
          )}
        </div>
      </header>

      {/* ─── Explicit AI Engine Offline Banner (Zero Fake Fallback) ────────── */}
      {isAiOffline && (
        <div className="bg-amber-50 border border-amber-400 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
          <div className="flex items-start sm:items-center gap-3">
            <div className="p-2.5 bg-amber-500 text-white rounded-xl shrink-0">
              <WifiOff className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-bold text-amber-950 text-sm">
                  AI INFERENCE ENGINE OFFLINE (PORT 8000 UNREACHABLE)
                </h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-200 text-amber-900 uppercase">
                  RAW TELEMETRY ONLY
                </span>
              </div>
              <p className="text-xs text-amber-800 mt-1">
                FastAPI ML microservice (Isolation Forest + PyTorch LSTM) is disconnected. Real-time sensor waveforms, 3D/2D motor physics, and physical ISO/electrical threshold alerts remain active without ML anomaly scoring.
              </p>
            </div>
          </div>
          <div className="text-right shrink-0">
            <div className="text-xs font-bold text-amber-900">Port 8000 Disconnected</div>
            <div className="text-[11px] text-amber-700">Start ai-engine to resume ML</div>
          </div>
        </div>
      )}

      {/* ─── Inline 2-Tier SCADA Alarm Banner (Keeps 3D/2D & Trends Visible) ── */}
      {isCritical ? (
        <div className="bg-rose-50 border-2 border-rose-500 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
          <div className="flex items-start sm:items-center gap-3">
            <div className="p-2.5 bg-rose-600 text-white rounded-xl animate-pulse shrink-0">
              <AlertOctagon className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-extrabold text-rose-950 text-sm">
                  CRITICAL FAULT DETECTED:{' '}
                  {(latestPacket?.aiDiagnostics?.faultType || fault?.type || 'PHYSICAL THRESHOLD BREACH').toUpperCase()}
                </h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-600 text-white uppercase">
                  CRITICAL
                </span>
                <span className="text-xs font-bold text-rose-700">
                  {isAiOnline && score !== null
                    ? `AI Risk: ${(score * 100).toFixed(0)}%`
                    : 'AI Offline · Physical Threshold Trigger'}
                </span>
              </div>
              <p className="text-xs text-rose-800 mt-1 font-medium">
                {latestPacket?.aiDiagnostics?.rootCause ||
                  (isAiOffline
                    ? 'AI Engine (:8000) is offline — critical alarm triggered by raw physical sensor threshold breach.'
                    : 'Sensor readings breached critical operational thresholds.')}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
            <div className="text-right hidden md:block">
              <div className="text-xs font-bold text-rose-900">
                {isAiOnline ? 'Isolation Forest + LSTM' : 'Physical ISO / Electrical Limits'}
              </div>
              <div className="text-[11px] text-rose-700">
                {isAiOnline ? 'Trained on CWRU Benchmark' : 'AI Engine (:8000) Disconnected'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => resetSystem()}
              className="inline-flex items-center gap-1.5 bg-rose-600 hover:bg-rose-700 text-white px-4 py-2 rounded-xl text-xs font-bold shadow-sm cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Acknowledge &amp; Reset
            </button>
          </div>
        </div>
      ) : isWarning ? (
        <div className="bg-amber-50 border border-amber-400 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
          <div className="flex items-start sm:items-center gap-3">
            <div className="p-2.5 bg-amber-500 text-white rounded-xl shrink-0">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-bold text-amber-950 text-sm">
                  {latestPacket?.aiDiagnostics?.isAnomaly
                    ? `AI EARLY WARNING: ${(latestPacket.aiDiagnostics.faultType || 'ANOMALY DETECTED').toUpperCase()}`
                    : `ACTIVE FAULT INJECTED: ${(fault?.type || 'ANOMALY').toUpperCase()}`}
                </h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-200 text-amber-900 uppercase">
                  {latestPacket?.aiDiagnostics?.severity ?? fault?.severity ?? 'WARNING'}
                </span>
              </div>
              <p className="text-xs text-amber-800 mt-1">
                {latestPacket?.aiDiagnostics?.rootCause ||
                  'Telemetry signals exhibiting mechanical stress. Tracking deviation via raw threshold limits.'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
            <div className="text-right hidden md:block">
              <div className="text-xs font-bold text-amber-900">
                {isAiOnline ? 'Isolation Forest + LSTM' : 'Physical Threshold Monitor'}
              </div>
              <div className="text-[11px] text-amber-700">
                {isAiOnline ? 'Trained on CWRU Benchmark' : 'AI Engine (:8000) Disconnected'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => resetSystem()}
              className="inline-flex items-center gap-1.5 bg-amber-600 hover:bg-amber-700 text-white px-4 py-2 rounded-xl text-xs font-bold shadow-sm cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Fault
            </button>
          </div>
        </div>
      ) : null}

      {/* ─── KPI Metric Cards: Dynamic Normal / Warning / Critical States ── */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Temperature */}
        <div className={`rounded-2xl p-5 flex flex-col justify-between transition-all ${tempStyle.card}`}>
          <div className="flex items-center justify-between text-slate-500">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider">Stator Temp</span>
              {tempStyle.chip && (
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${tempStyle.chip.className}`}>
                  {tempStyle.chip.label}
                </span>
              )}
            </div>
            <div className={`p-2 rounded-lg ${tempStyle.icon}`}>
              <Thermometer className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className={`text-3xl font-extrabold ${tempStyle.value}`}>
              {metrics ? metrics.temperature.toFixed(1) : '--.-'}
            </span>
            <span className="text-sm font-semibold text-slate-500">°C</span>
          </div>
          <div className="mt-2 text-xs text-slate-500">Nominal baseline: ~68.0 °C</div>
        </div>

        {/* Card 2: Vibration X */}
        <div className={`rounded-2xl p-5 flex flex-col justify-between transition-all ${vibStyle.card}`}>
          <div className="flex items-center justify-between text-slate-500">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider">Vibration (X-Axis)</span>
              {vibStyle.chip && (
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${vibStyle.chip.className}`}>
                  {vibStyle.chip.label}
                </span>
              )}
            </div>
            <div className={`p-2 rounded-lg ${vibStyle.icon}`}>
              <Gauge className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className={`text-3xl font-extrabold ${vibStyle.value}`}>
              {metrics ? metrics.vibration_x.toFixed(2) : '--.--'}
            </span>
            <span className="text-sm font-semibold text-slate-500">mm/s</span>
          </div>
          <div className="mt-2 text-xs text-slate-500">
            {metrics
              ? `Peak XYZ: ${visual.vibration.toFixed(2)} mm/s · ISO Limit: 2.8 mm/s`
              : 'ISO 10816 Limit: 2.8 mm/s'}
          </div>
        </div>

        {/* Card 3: Motor Current */}
        <div className={`rounded-2xl p-5 flex flex-col justify-between transition-all ${currStyle.card}`}>
          <div className="flex items-center justify-between text-slate-500">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider">Motor Current</span>
              {currStyle.chip && (
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${currStyle.chip.className}`}>
                  {currStyle.chip.label}
                </span>
              )}
            </div>
            <div className={`p-2 rounded-lg ${currStyle.icon}`}>
              <Zap className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className={`text-3xl font-extrabold ${currStyle.value}`}>
              {metrics ? metrics.current.toFixed(1) : '--.-'}
            </span>
            <span className="text-sm font-semibold text-slate-500">A</span>
          </div>
          <div className="mt-2 text-xs text-slate-500">Rated FLC: 15.0 A</div>
        </div>

        {/* Card 4: Shaft RPM */}
        <div className={`rounded-2xl p-5 flex flex-col justify-between transition-all ${rpmStyle.card}`}>
          <div className="flex items-center justify-between text-slate-500">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider">Shaft Velocity</span>
              {rpmStyle.chip && (
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${rpmStyle.chip.className}`}>
                  {rpmStyle.chip.label}
                </span>
              )}
            </div>
            <div className={`p-2 rounded-lg ${rpmStyle.icon}`}>
              <RotateCw className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className={`text-3xl font-extrabold ${rpmStyle.value}`}>
              {metrics ? metrics.rpm.toFixed(0) : '----'}
            </span>
            <span className="text-sm font-semibold text-slate-500">RPM</span>
          </div>
          <div className="mt-2 text-xs text-slate-500">Synchronous: 1800 RPM (60 Hz)</div>
        </div>
      </section>

      <MotorViewport packet={latestPacket} connected={isConnected} />

      {/* ─── Real-time Charts: Clean White Surfaces ───────────────────────── */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Chart 1: Tri-Axial Vibration */}
        <div className="bg-white border border-slate-200/80 shadow-sm rounded-2xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Tri-Axial Bearing Vibration Stream
              </h2>
              <p className="text-xs text-slate-500">
                Continuous mechanical oscillations along X, Y, and Z orthogonal vectors
              </p>
            </div>
            <span className="text-xs font-medium px-2.5 py-1 bg-blue-50 text-blue-700 border border-blue-200 rounded-md">
              Sampling: 500ms
            </span>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="name" stroke="#94a3b8" tick={{ fontSize: 10 }} />
                <YAxis stroke="#94a3b8" domain={[0, 'auto']} tick={{ fontSize: 10 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#ffffff',
                    borderColor: '#cbd5e1',
                    borderRadius: '8px',
                    boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                <Line
                  type="monotone"
                  dataKey="vibX"
                  name="Vib X (Horizontal)"
                  stroke="#2563eb"
                  dot={false}
                  strokeWidth={2}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="vibY"
                  name="Vib Y (Vertical)"
                  stroke="#d97706"
                  dot={false}
                  strokeWidth={2}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="vibZ"
                  name="Vib Z (Axial)"
                  stroke="#0284c7"
                  dot={false}
                  strokeWidth={2}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2: Temperature & Current */}
        <div className="bg-white border border-slate-200/80 shadow-sm rounded-2xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Thermal &amp; Electrical Load Correlation
              </h2>
              <p className="text-xs text-slate-500">
                Stator winding heat dissipation versus phase current consumption
              </p>
            </div>
            <span className="text-xs font-medium px-2.5 py-1 bg-amber-50 text-amber-700 border border-amber-200 rounded-md">
              Dual Axis
            </span>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="name" stroke="#94a3b8" tick={{ fontSize: 10 }} />
                <YAxis
                  yAxisId="left"
                  stroke="#d97706"
                  domain={[50, 'auto']}
                  tick={{ fontSize: 10 }}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  stroke="#2563eb"
                  domain={[0, 'auto']}
                  tick={{ fontSize: 10 }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#ffffff',
                    borderColor: '#cbd5e1',
                    borderRadius: '8px',
                    boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="temperature"
                  name="Temperature (°C)"
                  stroke="#d97706"
                  dot={false}
                  strokeWidth={2}
                  isAnimationActive={false}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="current"
                  name="Current (A)"
                  stroke="#2563eb"
                  dot={false}
                  strokeWidth={2}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* ─── AI Neural Pipeline & Feature Extraction Inspector ──────────── */}
      <AIFeatureInspector packet={latestPacket} />

      {/* ─── Interactive CLI Cheat-sheet for Thesis Defense ───────────────── */}
      <section className="bg-white border border-slate-200 shadow-sm rounded-2xl p-5">
        <div className="flex items-center gap-2 text-slate-900 font-bold text-sm mb-2">
          <Terminal className="h-4 w-4 text-blue-600" />
          Thesis Defense Demo: Trigger Anomaly Commands via Terminal
        </div>
        <p className="text-xs text-slate-500 mb-3">
          Run these CLI commands in your terminal to demonstrate how the AI detects various mechanical faults and triggers safety procedures:
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs font-mono">
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
            <div className="text-slate-400 font-sans text-[11px] mb-1">1. Bearing Scratch (Spike)</div>
            <code className="text-blue-600">python inject_fault.py --type spike</code>
          </div>
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
            <div className="text-slate-400 font-sans text-[11px] mb-1">2. Overheating (Drift)</div>
            <code className="text-amber-600">python inject_fault.py --type drift</code>
          </div>
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
            <div className="text-slate-400 font-sans text-[11px] mb-1">3. Mechanical Jam (Load)</div>
            <code className="text-blue-600">python inject_fault.py --type jam</code>
          </div>
          <div className="p-3 bg-slate-50 border border-rose-200 rounded-xl">
            <div className="text-rose-600 font-sans text-[11px] mb-1">4. Critical Multi-Fault (All Red)</div>
            <code className="text-rose-600 font-bold">python inject_fault.py --type critical</code>
          </div>
        </div>
      </section>

      {/* ─── Footer ──────────────────────────────────────────────────────── */}
      <footer className="mt-auto pt-3 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500 gap-2">
        <div className="flex items-center gap-2">
          <Info className="h-3.5 w-3.5 text-blue-600" />
          <span>Device: MOTOR_INDUCTION_01 | Zone: Factory Floor A</span>
        </div>
        <div>Machine Learning Anomaly Detection for Industrial IoT Systems</div>
      </footer>
    </div>
  );
}
