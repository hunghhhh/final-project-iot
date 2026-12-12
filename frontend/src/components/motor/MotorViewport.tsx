import { useRef, useState } from 'react';
import type { SensorPacket } from '../../types/iot';
import { mapTelemetry, type AlarmLevel } from './mapTelemetry';
import { useMotorScene } from './useMotorScene';
import { MotorCutaway2D } from './MotorCutaway2D';

interface MotorViewportProps {
  packet: SensorPacket | null;
  connected: boolean;
  deviceId?: string;
  deviceName?: string;
}

const PHASES = [
  { label: 'Phase U', className: 'bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.6)]' },
  { label: 'Phase V', className: 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.6)]' },
  { label: 'Phase W', className: 'bg-teal-400 shadow-[0_0_8px_rgba(45,212,191,0.6)]' },
];

export function MotorViewport({ packet, connected, deviceId, deviceName }: MotorViewportProps) {
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
  const containerRef = useRef<HTMLDivElement>(null);
  const packetRef = useRef<SensorPacket | null>(packet);
  packetRef.current = packet;
  useMotorScene(containerRef, packetRef, viewMode === '3d');

  const visual = mapTelemetry(packet);
  const hasTelemetry = packet !== null;
  const panelAlarm = visual.criticalAlarm
    ? '!border-rose-500 shadow-[0_0_28px_rgba(244,63,94,0.3)]'
    : visual.warningAlarm
    ? '!border-amber-400 shadow-[0_0_22px_rgba(245,158,11,0.22)]'
    : '';
  const metricColor = (level: AlarmLevel) =>
    level === 'critical'
      ? 'text-rose-400 font-extrabold'
      : level === 'warning'
      ? 'text-amber-400 font-bold'
      : 'font-semibold text-cyan-200';

  return (
    <section className={`scada-panel rounded-xl overflow-hidden flex flex-col h-full transition-all ${panelAlarm}`}>
      <div className="scada-header-bar px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-cyan-200 tracking-wide">
            3-Phase Induction Motor &mdash; {deviceId || 'MOTOR_INDUCTION_01'}
          </h2>
          <p className="text-[11px] text-slate-400">
            {deviceName || 'Live shaft velocity, stator thermal state, bearing shock, and 3-phase current flow'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            {PHASES.map((phase) => (
              <span key={phase.label} className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-300">
                <span className={`h-2 w-2 rounded-full ${phase.className}`} />
                {phase.label}
              </span>
            ))}
          </div>

          <div className="flex bg-[#030e26] p-0.5 rounded-lg border border-cyan-400/30 text-[11px] font-semibold">
            <button
              type="button"
              aria-pressed={viewMode === '3d'}
              onClick={() => setViewMode('3d')}
              className={`px-2.5 py-1 rounded-md cursor-pointer ${
                viewMode === '3d'
                  ? 'bg-cyan-500 text-slate-950 font-bold shadow-[0_0_12px_rgba(34,211,238,0.45)]'
                  : 'text-cyan-200/75 hover:text-white'
              }`}
            >
              3D Model
            </button>
            <button
              type="button"
              aria-pressed={viewMode === '2d'}
              onClick={() => setViewMode('2d')}
              className={`px-2.5 py-1 rounded-md cursor-pointer ${
                viewMode === '2d'
                  ? 'bg-cyan-500 text-slate-950 font-bold shadow-[0_0_12px_rgba(34,211,238,0.45)]'
                  : 'text-cyan-200/75 hover:text-white'
              }`}
            >
              2D Cutaway (Eco)
            </button>
          </div>
        </div>
      </div>

      <div className="relative flex-1 min-h-[380px] xl:min-h-[430px] w-full overflow-hidden bg-[radial-gradient(circle_at_center,_#0b295e_0%,_#030d24_72%)]">
        {viewMode === '3d' ? (
          <div ref={containerRef} className="absolute inset-0" />
        ) : (
          <MotorCutaway2D visual={visual} hasTelemetry={hasTelemetry} />
        )}

        <div className="pointer-events-none absolute left-3 top-3 flex flex-col gap-1.5">
          <StatusPill
            label={connected && hasTelemetry ? 'LIVE TELEMETRY' : 'WAITING FOR TELEMETRY'}
            tone={connected && hasTelemetry ? 'blue' : 'slate'}
          />
          {visual.criticalAlarm && <StatusPill label="CRITICAL FAULT ACTIVE" tone="red" />}
          {visual.thermalState !== 'normal' && (
            <StatusPill
              label={visual.thermalState === 'critical' ? 'STATOR OVERHEAT' : 'TEMP ELEVATED'}
              tone={visual.thermalState === 'critical' ? 'red' : 'amber'}
            />
          )}
          {visual.bearingState !== 'normal' && (
            <StatusPill
              label={visual.bearingState === 'critical' ? 'BEARING SHOCK ALERT' : 'VIBRATION WARNING'}
              tone={visual.bearingState === 'critical' ? 'red' : 'amber'}
            />
          )}
          {visual.overcurrent && <StatusPill label="STATOR OVERCURRENT" tone="red" />}
          {visual.phaseLoss && <StatusPill label="CURRENT / SENSOR LOSS" tone="red" />}
          {visual.rpmState !== 'normal' && (
            <StatusPill
              label={visual.rpmState === 'critical' ? 'ROTOR JAM / STALL' : 'SHAFT UNDER LOAD'}
              tone={visual.rpmState === 'critical' ? 'red' : 'amber'}
            />
          )}
        </div>

        <dl className="pointer-events-none absolute bottom-3 right-3 grid grid-cols-2 gap-x-4 gap-y-1 rounded-lg border border-cyan-400/30 bg-[#030e26]/85 px-3 py-2 text-[11px] text-slate-300 backdrop-blur-sm">
          <dt>Shaft</dt>
          <dd className={`text-right font-mono ${metricColor(visual.rpmState)}`}>
            {hasTelemetry ? `${visual.rpm.toFixed(0)} RPM` : '----'}
          </dd>
          <dt>Stator</dt>
          <dd className={`text-right font-mono ${metricColor(visual.thermalState)}`}>
            {hasTelemetry ? `${visual.temperature.toFixed(1)} °C` : '--.-'}
          </dd>
          <dt>Current</dt>
          <dd className={`text-right font-mono ${metricColor(visual.currentState)}`}>
            {hasTelemetry ? `${visual.current.toFixed(1)} A` : '--.-'}
          </dd>
          <dt>Vibration</dt>
          <dd className={`text-right font-mono ${metricColor(visual.bearingState)}`}>
            {hasTelemetry ? `${visual.vibration.toFixed(2)} mm/s` : '--.--'}
          </dd>
        </dl>
      </div>

      <p className="px-4 py-2 text-[11px] text-cyan-200/70 border-t border-cyan-400/15 bg-[#030e26]/70">
        {viewMode === '3d'
          ? 'Drag to orbit, scroll to zoom. Live physics: U/V/W feeder pulses accelerate & blaze gold-white on current surge; fan drags/stutters on overload RPM drop; housing turns red on overheat; bearings flash red on shock.'
          : '2D Cutaway (Eco): Zero-GPU schematic showing live animated U/V/W current flow, stator temperature, bearing shockwaves, and fan/shaft RPM.'}
      </p>
    </section>
  );
}

function StatusPill({ label, tone }: { label: string; tone: 'blue' | 'amber' | 'red' | 'slate' }) {
  const toneClass = {
    blue: 'bg-cyan-500/90 text-slate-950',
    amber: 'bg-amber-500 text-slate-950',
    red: 'bg-rose-600 text-white shadow-[0_0_12px_rgba(244,63,94,0.5)]',
    slate: 'bg-slate-800/90 text-slate-300 border border-slate-600',
  }[tone];

  return (
    <span className={`w-fit rounded-full px-2.5 py-0.5 text-[10px] font-bold tracking-wide ${toneClass}`}>
      {label}
    </span>
  );
}
