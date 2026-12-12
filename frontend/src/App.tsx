import { useState } from 'react';
import { useWebSocket } from './hooks/useWebSocket';
import { AIFeatureInspector } from './components/AIFeatureInspector';
import { MotorViewport } from './components/motor/MotorViewport';
import { mapTelemetry, type AlarmLevel } from './components/motor/mapTelemetry';
import type { InjectedFault } from './types/iot';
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
  Info,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

type LedTone = 'emerald' | 'amber' | 'rose' | 'slate';

const FAULT_BUTTONS: Array<{
  type: InjectedFault['type'];
  label: string;
  toneClass: string;
}> = [
  {
    type: 'spike',
    label: 'Spike',
    toneClass:
      'border-sky-400/35 bg-sky-950/55 text-sky-200 hover:bg-sky-800/60 hover:border-sky-300',
  },
  {
    type: 'drift',
    label: 'Drift',
    toneClass:
      'border-amber-400/35 bg-amber-950/55 text-amber-200 hover:bg-amber-800/60 hover:border-amber-300',
  },
  {
    type: 'jam',
    label: 'Jam',
    toneClass:
      'border-orange-400/35 bg-orange-950/55 text-orange-200 hover:bg-orange-800/60 hover:border-orange-300',
  },
  {
    type: 'flatline',
    label: 'Flatline',
    toneClass:
      'border-slate-400/35 bg-slate-900/75 text-slate-200 hover:bg-slate-800 hover:border-slate-300',
  },
  {
    type: 'critical',
    label: 'Critical',
    toneClass:
      'border-rose-500/60 bg-rose-950/75 text-rose-200 hover:bg-rose-800/80 hover:border-rose-400 font-bold',
  },
];

function getReadoutStyles(level: AlarmLevel) {
  if (level === 'critical') {
    return {
      card: 'bg-rose-950/70 border border-rose-500 shadow-[0_0_14px_rgba(244,63,94,0.28)]',
      value: 'text-rose-300',
      icon: 'bg-rose-600 text-white animate-pulse',
      chip: { label: 'CRITICAL', className: 'bg-rose-600 text-white' },
    };
  }
  if (level === 'warning') {
    return {
      card: 'bg-amber-950/55 border border-amber-400/80 shadow-[0_0_12px_rgba(245,158,11,0.2)]',
      value: 'text-amber-300',
      icon: 'bg-amber-500 text-slate-950',
      chip: { label: 'WARNING', className: 'bg-amber-400 text-slate-950' },
    };
  }
  return {
    card: 'bg-[#04112b] border border-cyan-400/20',
    value: 'text-cyan-200',
    icon: 'bg-cyan-500/15 text-cyan-300 border border-cyan-400/25',
    chip: null,
  };
}

function alarmToLed(level: AlarmLevel, active: boolean): { tone: LedTone; text: string } {
  if (!active) return { tone: 'slate', text: 'STANDBY' };
  if (level === 'critical') return { tone: 'rose', text: 'CRITICAL' };
  if (level === 'warning') return { tone: 'amber', text: 'WARNING' };
  return { tone: 'emerald', text: 'NORMAL' };
}

function StatusLed({
  label,
  tone,
  stateText,
}: {
  label: string;
  tone: LedTone;
  stateText: string;
}) {
  const dotClass = {
    emerald:
      'bg-radial from-emerald-300 via-emerald-500 to-emerald-700 shadow-[0_0_10px_rgba(16,185,129,0.85)] border-emerald-300/70',
    amber:
      'bg-radial from-amber-200 via-amber-400 to-amber-600 shadow-[0_0_10px_rgba(245,158,11,0.85)] border-amber-200/70',
    rose:
      'bg-radial from-rose-300 via-rose-500 to-rose-700 shadow-[0_0_12px_rgba(244,63,94,0.95)] border-rose-300/80 animate-pulse',
    slate: 'bg-slate-600 border-slate-500',
  }[tone];

  const textClass = {
    emerald: 'text-emerald-300',
    amber: 'text-amber-300',
    rose: 'text-rose-300 font-bold',
    slate: 'text-slate-400',
  }[tone];

  return (
    <div className="flex items-center justify-between gap-2 py-1.5 border-b border-cyan-400/10 last:border-b-0 text-xs">
      <span className="text-slate-300 font-medium truncate">{label}</span>
      <div className="flex items-center gap-2 shrink-0">
        <span className={`text-[10px] font-mono uppercase ${textClass}`}>{stateText}</span>
        <span className={`h-3.5 w-3.5 rounded-full border ${dotClass}`} />
      </div>
    </div>
  );
}

export default function App() {
  const {
    isConnected,
    devices,
    selectedDeviceId,
    setSelectedDeviceId,
    packetsByDevice,
    latestPacket,
    streamHistory,
    resetSystem,
    injectFault,
  } = useWebSocket();
  const [controlOpen, setControlOpen] = useState<boolean>(false);

  const activeDevice = devices.find((d) => d.id === selectedDeviceId) ?? devices[0];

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
  const details = isAiOnline ? latestPacket.aiDiagnostics?.details : undefined;
  const visual = mapTelemetry(latestPacket);

  const isCritical = visual.criticalAlarm;
  const isWarning = visual.warningAlarm;

  const tempStyle = getReadoutStyles(visual.thermalState);
  const vibStyle = getReadoutStyles(visual.bearingState);
  const currStyle = getReadoutStyles(visual.currentState);
  const rpmStyle = getReadoutStyles(visual.rpmState);

  const gatewayLed: { tone: LedTone; text: string } = isConnected
    ? { tone: 'emerald', text: 'ONLINE' }
    : { tone: 'rose', text: 'OFFLINE' };
  const aiLed: { tone: LedTone; text: string } = isAiOffline
    ? { tone: 'rose', text: 'OFFLINE' }
    : isAiOnline
    ? { tone: 'emerald', text: 'ONLINE' }
    : { tone: 'slate', text: 'STANDBY' };
  const thermalLed = alarmToLed(visual.thermalState, Boolean(metrics));
  const bearingLed = alarmToLed(visual.bearingState, Boolean(metrics));
  const currentLed = alarmToLed(visual.currentState, Boolean(metrics));
  const rpmLed = alarmToLed(visual.rpmState, Boolean(metrics));

  return (
    <div className="min-h-screen scada-bg text-slate-100 flex flex-col font-sans">
      {/* ─── Top Workstation Bar with Trapezoidal Plaque ─────────────────── */}
      <header className="bg-gradient-to-r from-[#04122d] via-[#072152] to-[#04122d] border-b border-cyan-400/35 px-4 xl:px-5 flex flex-col lg:grid lg:grid-cols-[1fr_auto_1fr] items-center gap-2 lg:gap-3">
        {/* Left: Device Identity & Gateway Badges */}
        <div className="flex flex-wrap items-center gap-2 py-2">
          <div className="p-1.5 bg-cyan-500/15 border border-cyan-400/40 rounded-lg text-cyan-300 shadow-[0_0_12px_rgba(34,211,238,0.2)]">
            <Activity className="h-4 w-4" />
          </div>
          <span className="text-xs font-mono font-bold text-cyan-100 tracking-wide whitespace-nowrap">
            {selectedDeviceId}
          </span>
          <div
            className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${
              isConnected
                ? 'bg-emerald-950/70 text-emerald-300 border-emerald-500/50'
                : 'bg-rose-950/80 text-rose-300 border-rose-500/70 animate-pulse'
            }`}
          >
            <Radio className="h-3 w-3" />
            {isConnected ? 'GATEWAY CONNECTED' : 'GATEWAY OFFLINE'}
          </div>
          <div className="hidden sm:flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#04112b] border border-cyan-400/25 text-cyan-200 whitespace-nowrap">
            <Server className="h-3 w-3 text-cyan-400" />
            Port: 3001
          </div>
        </div>

        {/* Center: Signature Trapezoidal Glowing Workstation Title */}
        <div className="scada-trapezoid bg-gradient-to-b from-[#0d3c7e] to-[#051a3f] px-7 xl:px-9 py-2.5 border-b-2 border-cyan-300/70 shadow-[0_6px_24px_rgba(56,189,248,0.3)] text-center shrink-0 lg:self-start">
          <h1 className="text-sm sm:text-base font-extrabold tracking-wide text-cyan-100 whitespace-nowrap">
            3-Phase Motor Monitoring Workstation
          </h1>
        </div>

        {/* Right: AI Risk Status Pill */}
        <div className="flex flex-wrap items-center justify-end gap-2 py-2">
          {isAiOffline ? (
            <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border bg-rose-950/80 text-rose-300 border-rose-500/70 animate-pulse whitespace-nowrap">
              <WifiOff className="h-3.5 w-3.5" />
              AI ENGINE OFFLINE (:8000)
            </div>
          ) : !isAiOnline || score === null ? (
            <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border bg-[#04112b] text-slate-400 border-cyan-400/20 whitespace-nowrap">
              <ShieldCheck className="h-3.5 w-3.5" />
              AI ENGINE: STANDBY
            </div>
          ) : (
            <div
              className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border whitespace-nowrap ${
                score >= 0.85
                  ? 'bg-rose-950/85 text-rose-200 border-rose-500 animate-pulse'
                  : score >= 0.40
                  ? 'bg-amber-950/75 text-amber-200 border-amber-400'
                  : 'bg-emerald-950/75 text-emerald-300 border-emerald-500/50'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              CWRU AI Risk: {(score * 100).toFixed(0)}%
              {latestPacket?.aiDiagnostics?.latencyMs && (
                <span className="text-[10px] opacity-80 font-normal">
                  ({latestPacket.aiDiagnostics.latencyMs}ms)
                </span>
              )}
            </div>
          )}
        </div>
      </header>

      <div className="flex-1 p-4 lg:p-5 pr-11 lg:pr-12 flex flex-col gap-4 max-w-[1800px] w-full mx-auto">
        {/* ─── Multi-Motor Fleet Switcher Bar ──────────────────────────────── */}
        <section aria-label="Multi-Motor Fleet Switcher" className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {devices.map((dev) => {
            const devPacket = packetsByDevice[dev.id] ?? null;
            const devVisual = mapTelemetry(devPacket);
            const isSelected = dev.id === selectedDeviceId;
            const devHasPacket = devPacket !== null;
            const devAiOffline = devHasPacket && devPacket.aiOnline === false;
            const devAiScore =
              devHasPacket && !devAiOffline && typeof devPacket.anomalyScore === 'number'
                ? devPacket.anomalyScore
                : null;

            const statusDotClass = !devHasPacket
              ? 'bg-slate-600 border-slate-500'
              : devVisual.criticalAlarm
              ? 'bg-rose-500 border-rose-300 shadow-[0_0_10px_rgba(244,63,94,0.95)] animate-pulse'
              : devVisual.warningAlarm
              ? 'bg-amber-400 border-amber-200 shadow-[0_0_10px_rgba(245,158,11,0.85)]'
              : 'bg-emerald-400 border-emerald-200 shadow-[0_0_10px_rgba(16,185,129,0.85)]';

            const cardBorderClass = devVisual.criticalAlarm
              ? isSelected
                ? 'border-rose-400 bg-rose-950/55 shadow-[0_0_18px_rgba(244,63,94,0.32)]'
                : 'border-rose-500/75 bg-rose-950/35 hover:bg-rose-950/50'
              : devVisual.warningAlarm
              ? isSelected
                ? 'border-amber-400 bg-amber-950/45 shadow-[0_0_16px_rgba(245,158,11,0.25)]'
                : 'border-amber-400/60 bg-amber-950/25 hover:bg-amber-950/40'
              : isSelected
              ? 'border-cyan-400 bg-[#072152]/90 shadow-[0_0_18px_rgba(34,211,238,0.22)]'
              : 'border-cyan-400/20 bg-[#04112b]/85 hover:border-cyan-400/45 hover:bg-[#06193d]';

            return (
              <button
                key={dev.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setSelectedDeviceId(dev.id)}
                className={`text-left rounded-xl border px-3.5 py-2.5 transition-all cursor-pointer flex items-center justify-between gap-3 ${cardBorderClass}`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className={`h-2.5 w-2.5 rounded-full border shrink-0 ${statusDotClass}`} />
                    <span className="font-mono text-xs font-extrabold text-cyan-100 truncate">
                      {dev.id}
                    </span>
                    {devVisual.criticalAlarm && (
                      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-rose-600 text-white uppercase shrink-0">
                        FAULT
                      </span>
                    )}
                    {!devVisual.criticalAlarm && devVisual.warningAlarm && (
                      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 uppercase shrink-0">
                        WARN
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate mt-0.5">{dev.location}</div>
                </div>

                <div className="text-right font-mono shrink-0">
                  <div
                    className={`text-xs font-bold ${
                      devAiOffline
                        ? 'text-rose-400'
                        : devVisual.criticalAlarm
                        ? 'text-rose-300'
                        : devVisual.warningAlarm
                        ? 'text-amber-300'
                        : 'text-emerald-300'
                    }`}
                  >
                    {devAiOffline
                      ? 'AI OFF'
                      : devAiScore !== null
                      ? `Risk ${(devAiScore * 100).toFixed(0)}%`
                      : 'STANDBY'}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {devHasPacket
                      ? `${devPacket.metrics.temperature.toFixed(1)}°C · ${devPacket.metrics.rpm.toFixed(0)} RPM`
                      : '--°C · ---- RPM'}
                  </div>
                </div>
              </button>
            );
          })}
        </section>

        {/* ─── Explicit AI Engine Offline Banner ──────────────────────────── */}
        {isAiOffline && (
          <div className="bg-amber-950/60 border border-amber-400/75 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-[0_0_20px_rgba(245,158,11,0.14)]">
            <div className="flex items-start sm:items-center gap-3">
              <div className="p-2 bg-amber-500 text-slate-950 rounded-lg shrink-0">
                <WifiOff className="h-4 w-4" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-bold text-amber-100 text-xs sm:text-sm">
                    AI INFERENCE ENGINE OFFLINE (PORT 8000 UNREACHABLE)
                  </h3>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 uppercase">
                    RAW TELEMETRY ONLY
                  </span>
                </div>
                <p className="text-xs text-amber-200/85 mt-0.5">
                  FastAPI ML microservice (Isolation Forest + PyTorch LSTM) is disconnected. Real-time sensor waveforms, 3D/2D motor physics, and physical ISO/electrical threshold alerts remain active without ML anomaly scoring.
                </p>
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="text-xs font-bold text-amber-200">Port 8000 Disconnected</div>
              <div className="text-[11px] text-amber-300/75">Start ai-engine to resume ML</div>
            </div>
          </div>
        )}

        {/* ─── Inline 2-Tier SCADA Alarm Banner ──────────────────────────── */}
        {isCritical ? (
          <div className="bg-rose-950/75 border-2 border-rose-500 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[0_0_24px_rgba(244,63,94,0.28)]">
            <div className="flex items-start sm:items-center gap-3">
              <div className="p-2 bg-rose-600 text-white rounded-lg animate-pulse shrink-0">
                <AlertOctagon className="h-5 w-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-extrabold text-rose-100 text-sm">
                    CRITICAL FAULT DETECTED:{' '}
                    {(latestPacket?.aiDiagnostics?.faultType || fault?.type || 'PHYSICAL THRESHOLD BREACH').toUpperCase()}
                  </h3>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-600 text-white uppercase">
                    CRITICAL
                  </span>
                  <span className="text-xs font-bold text-rose-300">
                    {isAiOnline && score !== null
                      ? `AI Risk: ${(score * 100).toFixed(0)}%`
                      : 'AI Offline · Physical Threshold Trigger'}
                  </span>
                </div>
                <p className="text-xs text-rose-200/90 mt-1 font-medium">
                  {latestPacket?.aiDiagnostics?.rootCause ||
                    (isAiOffline
                      ? 'AI Engine (:8000) is offline — critical alarm triggered by raw physical sensor threshold breach.'
                      : 'Sensor readings breached critical operational thresholds.')}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
              <div className="text-right hidden md:block">
                <div className="text-xs font-bold text-rose-100">
                  {isAiOnline ? 'Isolation Forest + LSTM' : 'Physical ISO / Electrical Limits'}
                </div>
                <div className="text-[11px] text-rose-300/80">
                  {isAiOnline ? 'Trained on CWRU Benchmark' : 'AI Engine (:8000) Disconnected'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => resetSystem()}
                className="inline-flex items-center gap-1.5 bg-rose-600 hover:bg-rose-500 text-white px-4 py-2 rounded-lg text-xs font-bold shadow-[0_0_12px_rgba(244,63,94,0.45)] cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Acknowledge &amp; Reset
              </button>
            </div>
          </div>
        ) : isWarning ? (
          <div className="bg-amber-950/60 border border-amber-400 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[0_0_20px_rgba(245,158,11,0.18)]">
            <div className="flex items-start sm:items-center gap-3">
              <div className="p-2 bg-amber-500 text-slate-950 rounded-lg shrink-0">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-bold text-amber-100 text-sm">
                    {latestPacket?.aiDiagnostics?.isAnomaly
                      ? `AI EARLY WARNING: ${(latestPacket.aiDiagnostics.faultType || 'ANOMALY DETECTED').toUpperCase()}`
                      : `ACTIVE FAULT INJECTED: ${(fault?.type || 'ANOMALY').toUpperCase()}`}
                  </h3>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 uppercase">
                    {latestPacket?.aiDiagnostics?.severity ?? fault?.severity ?? 'WARNING'}
                  </span>
                </div>
                <p className="text-xs text-amber-200/90 mt-1">
                  {latestPacket?.aiDiagnostics?.rootCause ||
                    'Telemetry signals exhibiting mechanical stress. Tracking deviation via raw threshold limits.'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
              <div className="text-right hidden md:block">
                <div className="text-xs font-bold text-amber-100">
                  {isAiOnline ? 'Isolation Forest + LSTM' : 'Physical Threshold Monitor'}
                </div>
                <div className="text-[11px] text-amber-300/80">
                  {isAiOnline ? 'Trained on CWRU Benchmark' : 'AI Engine (:8000) Disconnected'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => resetSystem()}
                className="inline-flex items-center gap-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 px-4 py-2 rounded-lg text-xs font-bold shadow-sm cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Fault
              </button>
            </div>
          </div>
        ) : null}

        {/* ─── 3-Column Dark SCADA Workstation Cockpit ─────────────────────── */}
        <main id="cockpit" className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
          {/* LEFT COLUMN: Real-Time Telemetry Waveforms */}
          <div className="xl:col-span-3 flex flex-col gap-4">
            {/* Panel 1: Tri-Axial Vibration */}
            <section className="scada-panel rounded-xl overflow-hidden flex flex-col flex-1">
              <div className="scada-header-bar px-4 py-2.5 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-xs font-bold text-cyan-200 tracking-wide uppercase">
                    Tri-Axial Bearing Vibration
                  </h2>
                  <p className="text-[10px] text-slate-400">X, Y, Z orthogonal velocity (mm/s)</p>
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#030e26] text-cyan-300 border border-cyan-400/30">
                  500ms
                </span>
              </div>
              <div className="p-3 h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#12305e" />
                    <XAxis dataKey="name" stroke="#7dd3fc" tick={{ fontSize: 9, fill: '#94a3b8' }} />
                    <YAxis stroke="#7dd3fc" domain={[0, 'auto']} tick={{ fontSize: 9, fill: '#94a3b8' }} width={30} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#04122d',
                        borderColor: '#22d3ee',
                        borderRadius: '8px',
                        color: '#e2e8f0',
                        fontSize: '11px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '10px', paddingTop: '4px' }} />
                    <Line
                      type="monotone"
                      dataKey="vibX"
                      name="Vib X"
                      stroke="#38bdf8"
                      dot={false}
                      strokeWidth={2}
                      isAnimationActive={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="vibY"
                      name="Vib Y"
                      stroke="#fbbf24"
                      dot={false}
                      strokeWidth={2}
                      isAnimationActive={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="vibZ"
                      name="Vib Z"
                      stroke="#a78bfa"
                      dot={false}
                      strokeWidth={2}
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* Panel 2: Thermal & Current Correlation */}
            <section className="scada-panel rounded-xl overflow-hidden flex flex-col flex-1">
              <div className="scada-header-bar px-4 py-2.5 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-xs font-bold text-cyan-200 tracking-wide uppercase">
                    Thermal &amp; Load Correlation
                  </h2>
                  <p className="text-[10px] text-slate-400">Stator heat vs phase current draw</p>
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-950/70 text-amber-300 border border-amber-400/35">
                  Dual Axis
                </span>
              </div>
              <div className="p-3 h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#12305e" />
                    <XAxis dataKey="name" stroke="#7dd3fc" tick={{ fontSize: 9, fill: '#94a3b8' }} />
                    <YAxis
                      yAxisId="left"
                      stroke="#fb923c"
                      domain={[50, 'auto']}
                      tick={{ fontSize: 9, fill: '#fb923c' }}
                      width={30}
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      stroke="#38bdf8"
                      domain={[0, 'auto']}
                      tick={{ fontSize: 9, fill: '#38bdf8' }}
                      width={28}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#04122d',
                        borderColor: '#22d3ee',
                        borderRadius: '8px',
                        color: '#e2e8f0',
                        fontSize: '11px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '10px', paddingTop: '4px' }} />
                    <Line
                      yAxisId="left"
                      type="monotone"
                      dataKey="temperature"
                      name="Temp (°C)"
                      stroke="#fb923c"
                      dot={false}
                      strokeWidth={2}
                      isAnimationActive={false}
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="current"
                      name="Current (A)"
                      stroke="#38bdf8"
                      dot={false}
                      strokeWidth={2}
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          {/* CENTER STAGE: 3D / 2D Digital Twin */}
          <div className="xl:col-span-6 flex flex-col">
            <MotorViewport
              packet={latestPacket}
              connected={isConnected}
              deviceId={selectedDeviceId}
              deviceName={activeDevice?.name}
            />
          </div>

          {/* RIGHT COLUMN: Live Readouts + Motor & AI Info Matrix */}
          <div className="xl:col-span-3 flex flex-col gap-4">
            {/* Live Telemetry Readouts */}
            <section className="scada-panel rounded-xl overflow-hidden flex flex-col">
              <div className="scada-header-bar px-3.5 py-2">
                <h2 className="text-xs font-bold text-cyan-200 uppercase tracking-wide">
                  Live Telemetry Readouts
                </h2>
              </div>

              <div className="p-3 flex flex-col gap-2.5 flex-1 justify-between">
                {/* Card 1: Stator Temp */}
                <div className={`rounded-lg p-2.5 transition-all ${tempStyle.card}`}>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Stator Temp
                      </span>
                      {tempStyle.chip && (
                        <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${tempStyle.chip.className}`}>
                          {tempStyle.chip.label}
                        </span>
                      )}
                    </div>
                    <div className={`p-1.5 rounded ${tempStyle.icon}`}>
                      <Thermometer className="h-3.5 w-3.5" />
                    </div>
                  </div>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className={`text-2xl font-extrabold font-mono ${tempStyle.value}`}>
                      {metrics ? metrics.temperature.toFixed(1) : '--.-'}
                    </span>
                    <span className="text-xs text-slate-400">°C</span>
                  </div>
                  <div className="text-[10px] text-slate-400">Baseline: ~68.0 °C</div>
                </div>

                  {/* Card 2: Vibration X / Peak XYZ */}
                  <div className={`rounded-lg p-2.5 transition-all ${vibStyle.card}`}>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Vibration (X)
                        </span>
                        {vibStyle.chip && (
                          <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${vibStyle.chip.className}`}>
                            {vibStyle.chip.label}
                          </span>
                        )}
                      </div>
                      <div className={`p-1.5 rounded ${vibStyle.icon}`}>
                        <Gauge className="h-3.5 w-3.5" />
                      </div>
                    </div>
                    <div className="mt-1 flex items-baseline gap-1.5">
                      <span className={`text-2xl font-extrabold font-mono ${vibStyle.value}`}>
                        {metrics ? metrics.vibration_x.toFixed(2) : '--.--'}
                      </span>
                      <span className="text-xs text-slate-400">mm/s</span>
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {metrics
                        ? `Peak XYZ: ${visual.vibration.toFixed(2)} mm/s · ISO: 2.8`
                        : 'ISO 10816 Limit: 2.8 mm/s'}
                    </div>
                  </div>

                  {/* Card 3: Motor Current */}
                  <div className={`rounded-lg p-2.5 transition-all ${currStyle.card}`}>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Motor Current
                        </span>
                        {currStyle.chip && (
                          <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${currStyle.chip.className}`}>
                            {currStyle.chip.label}
                          </span>
                        )}
                      </div>
                      <div className={`p-1.5 rounded ${currStyle.icon}`}>
                        <Zap className="h-3.5 w-3.5" />
                      </div>
                    </div>
                    <div className="mt-1 flex items-baseline gap-1.5">
                      <span className={`text-2xl font-extrabold font-mono ${currStyle.value}`}>
                        {metrics ? metrics.current.toFixed(1) : '--.-'}
                      </span>
                      <span className="text-xs text-slate-400">A</span>
                    </div>
                    <div className="text-[10px] text-slate-400">Rated FLC: 15.0 A</div>
                  </div>

                  {/* Card 4: Shaft Velocity */}
                  <div className={`rounded-lg p-2.5 transition-all ${rpmStyle.card}`}>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Shaft Velocity
                        </span>
                        {rpmStyle.chip && (
                          <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${rpmStyle.chip.className}`}>
                            {rpmStyle.chip.label}
                          </span>
                        )}
                      </div>
                      <div className={`p-1.5 rounded ${rpmStyle.icon}`}>
                        <RotateCw className="h-3.5 w-3.5" />
                      </div>
                    </div>
                    <div className="mt-1 flex items-baseline gap-1.5">
                      <span className={`text-2xl font-extrabold font-mono ${rpmStyle.value}`}>
                        {metrics ? metrics.rpm.toFixed(0) : '----'}
                      </span>
                      <span className="text-xs text-slate-400">RPM</span>
                    </div>
                    <div className="text-[10px] text-slate-400">Synchronous: 1800 RPM (60 Hz)</div>
                  </div>
                </div>
              </section>

            {/* Bottom Sub-panel: Motor & AI Info Matrix */}
            <section className="scada-panel rounded-xl overflow-hidden">
              <div className="scada-header-bar px-4 py-2 flex items-center justify-between">
                <h2 className="text-xs font-bold text-cyan-200 uppercase tracking-wide">
                  Motor &amp; AI Info.
                </h2>
                <span className="text-[10px] font-mono text-cyan-300/80">CWRU 2HP 4-POLE</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[11px] font-mono">
                  <thead className="bg-[#061c44]/70 text-cyan-300 border-b border-cyan-400/20 font-sans">
                    <tr>
                      <th className="py-2 px-3">Channel Group</th>
                      <th className="py-2 px-3">Param A</th>
                      <th className="py-2 px-3">Param B</th>
                      <th className="py-2 px-3">Param C</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-cyan-950/80 text-slate-200">
                    <tr>
                      <td className="py-2 px-3 font-sans text-slate-400">AI Inference</td>
                      <td className="py-2 px-3">
                        <span className="text-slate-400 font-sans">Risk: </span>
                        <span className={isAiOffline ? 'text-rose-400 font-bold' : 'text-cyan-200 font-bold'}>
                          {isAiOffline ? 'OFFLINE' : score !== null ? `${(score * 100).toFixed(0)}%` : '--'}
                        </span>
                      </td>
                      <td className="py-2 px-3">
                        <span className="text-slate-400 font-sans">IF: </span>
                        <span className={isAiOffline ? 'text-rose-400 font-bold' : 'text-cyan-200'}>
                          {isAiOffline
                            ? 'OFF'
                            : details?.iso_anomaly_score !== undefined
                            ? `${(details.iso_anomaly_score * 100).toFixed(0)}%`
                            : '--'}
                        </span>
                      </td>
                      <td className="py-2 px-3">
                        <span className="text-slate-400 font-sans">MSE: </span>
                        <span className={isAiOffline ? 'text-rose-400 font-bold' : 'text-amber-300'}>
                          {isAiOffline
                            ? 'OFF'
                            : details?.lstm_reconstruction_error !== undefined
                            ? details.lstm_reconstruction_error.toFixed(2)
                            : '--'}
                        </span>
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-sans text-slate-400">Vibration (mm/s)</td>
                      <td className="py-2 px-3 text-sky-300">
                        X: {metrics ? metrics.vibration_x.toFixed(2) : '--'}
                      </td>
                      <td className="py-2 px-3 text-amber-300">
                        Y: {metrics ? metrics.vibration_y.toFixed(2) : '--'}
                      </td>
                      <td className="py-2 px-3 text-violet-300">
                        Z: {metrics ? metrics.vibration_z.toFixed(2) : '--'}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-sans text-slate-400">Rated Specs</td>
                      <td className="py-2 px-3 text-slate-300">
                        {activeDevice?.ratedPower ?? 1.5} kW · 460V
                      </td>
                      <td className="py-2 px-3 text-slate-300">
                        {activeDevice?.ratedRpm ?? 1797} RPM · 60Hz
                      </td>
                      <td className="py-2 px-3 text-cyan-300 truncate max-w-[110px]" title={selectedDeviceId}>
                        {selectedDeviceId}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </main>

        {/* ─── AI Neural Pipeline & Feature Extraction Inspector ───────────── */}
        <AIFeatureInspector packet={latestPacket} deviceId={selectedDeviceId} />

        {/* ─── Footer ────────────────────────────────────────────────────── */}
        <footer className="pt-2 pb-1 border-t border-cyan-400/20 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-400 gap-2">
          <div className="flex items-center gap-2">
            <Info className="h-3.5 w-3.5 text-cyan-400" />
            <span>
              Device: {selectedDeviceId} | Zone: {activeDevice?.location || 'Factory Floor A'}
            </span>
          </div>
          <div className="text-cyan-200/70">Machine Learning Anomaly Detection for Industrial IoT Systems</div>
        </footer>
      </div>

      {/* ─── Collapsible Right-Edge Tab & Drawer: Motor Status & Control ─── */}
      <aside className="fixed right-0 top-1/2 -translate-y-1/2 z-40 flex items-center">
        <button
          type="button"
          aria-expanded={controlOpen}
          aria-label="Toggle Motor Status & Control"
          onClick={() => setControlOpen((prev) => !prev)}
          className={`rounded-l-xl border border-r-0 px-2 py-3.5 flex flex-col items-center gap-2 cursor-pointer transition-all bg-[#05183b]/95 backdrop-blur-md hover:bg-[#082659] ${
            isCritical
              ? 'border-rose-500 shadow-[0_0_18px_rgba(244,63,94,0.45)]'
              : isWarning
              ? 'border-amber-400 shadow-[0_0_16px_rgba(245,158,11,0.35)]'
              : 'border-cyan-400/45 shadow-[-4px_0_18px_rgba(14,165,233,0.22)]'
          }`}
        >
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              isCritical
                ? 'bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.9)] animate-pulse'
                : isWarning
                ? 'bg-amber-400 shadow-[0_0_8px_rgba(245,158,11,0.9)]'
                : 'bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.9)]'
            }`}
          />
          <SlidersHorizontal className="h-4 w-4 text-cyan-300" />
          <span className="[writing-mode:vertical-rl] text-[10px] font-bold tracking-widest uppercase text-cyan-200">
            CONTROL
          </span>
          {controlOpen ? (
            <ChevronRight className="h-3.5 w-3.5 text-cyan-300" />
          ) : (
            <ChevronLeft className="h-3.5 w-3.5 text-cyan-300" />
          )}
        </button>

        {controlOpen && (
          <section className="w-[290px] sm:w-[310px] max-h-[85vh] overflow-y-auto scada-panel !bg-[#04122d]/98 backdrop-blur-md rounded-l-xl rounded-r-none border-r-0 shadow-[-10px_0_32px_rgba(2,9,27,0.92)] flex flex-col justify-between">
            <div className="scada-header-bar px-3.5 py-2.5 flex items-center justify-between">
              <h2 className="text-xs font-bold text-cyan-200 uppercase tracking-wide flex items-center gap-1.5">
                <SlidersHorizontal className="h-3.5 w-3.5 text-cyan-300" />
                Motor Status &amp; Control
              </h2>
              <button
                type="button"
                aria-label="Close control drawer"
                onClick={() => setControlOpen(false)}
                className="p-1 rounded hover:bg-cyan-500/20 text-cyan-200 cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="p-3.5 flex flex-col gap-3">
              <div>
                <StatusLed label="Gateway (:3001)" tone={gatewayLed.tone} stateText={gatewayLed.text} />
                <StatusLed label="AI Engine (:8000)" tone={aiLed.tone} stateText={aiLed.text} />
                <StatusLed label="Stator Thermal" tone={thermalLed.tone} stateText={thermalLed.text} />
                <StatusLed label="Bearing Health" tone={bearingLed.tone} stateText={bearingLed.text} />
                <StatusLed label="Phase Current" tone={currentLed.tone} stateText={currentLed.text} />
                <StatusLed label="Rotor Velocity" tone={rpmLed.tone} stateText={rpmLed.text} />
              </div>

              <div className="pt-2.5 border-t border-cyan-400/20 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-300/80">
                    Fault Injection (12s)
                  </span>
                  <span className="text-[10px] font-mono font-bold text-cyan-200 truncate">
                    Target: {selectedDeviceId}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {FAULT_BUTTONS.map((btn) => (
                    <button
                      key={btn.type}
                      type="button"
                      disabled={!isConnected}
                      onClick={() => injectFault(btn.type, 12, selectedDeviceId)}
                      className={`px-2 py-1.5 rounded border text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${btn.toneClass}`}
                    >
                      {btn.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={!isConnected}
                  onClick={() => resetSystem(selectedDeviceId)}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-[11px] font-extrabold whitespace-nowrap shadow-[0_0_12px_rgba(34,211,238,0.3)] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                  Acknowledge &amp; Reset ({selectedDeviceId.replace('MOTOR_INDUCTION_', 'M').replace('PUMP_MOTOR_', 'P')})
                </button>
                <button
                  type="button"
                  disabled={!isConnected}
                  onClick={() => resetSystem('ALL')}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-cyan-400/35 bg-[#06193d] hover:bg-[#0b275c] text-cyan-200 text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Reset All Fleet Motors
                </button>
              </div>
            </div>
          </section>
        )}
      </aside>
    </div>
  );
}
