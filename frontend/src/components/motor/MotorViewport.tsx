import { useRef, useState } from 'react';
import type { SensorPacket } from '../../types/iot';
import { mapTelemetry, type AlarmLevel } from './mapTelemetry';
import { useMotorScene } from './useMotorScene';
import { MotorCutaway2D } from './MotorCutaway2D';

interface MotorViewportProps {
  packet: SensorPacket | null;
  connected: boolean;
}

const PHASES = [
  { label: 'Phase U', className: 'bg-blue-600' },
  { label: 'Phase V', className: 'bg-amber-600' },
  { label: 'Phase W', className: 'bg-teal-700' },
];

export function MotorViewport({ packet, connected }: MotorViewportProps) {
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
  const containerRef = useRef<HTMLDivElement>(null);
  const packetRef = useRef<SensorPacket | null>(packet);
  packetRef.current = packet;
  useMotorScene(containerRef, packetRef, viewMode === '3d');

  const visual = mapTelemetry(packet);
  const hasTelemetry = packet !== null;
  const sectionFrame = visual.criticalAlarm
    ? 'border-rose-500 ring-2 ring-rose-500/20'
    : visual.warningAlarm
    ? 'border-amber-400 ring-1 ring-amber-400/25'
    : 'border-slate-200/80';
  const viewportFrame = visual.criticalAlarm
    ? 'border-rose-400'
    : visual.warningAlarm
    ? 'border-amber-300'
    : 'border-slate-200';
  const metricColor = (level: AlarmLevel) =>
    level === 'critical'
      ? 'text-rose-600 font-extrabold'
      : level === 'warning'
      ? 'text-amber-600 font-bold'
      : 'font-semibold text-slate-900';

  return (
    <section className={`bg-white border shadow-sm rounded-2xl p-5 transition-colors ${sectionFrame}`}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between mb-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">3-Phase Induction Motor</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Live shaft, housing temperature, bearing vibration, and stator current from the telemetry stream
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            {PHASES.map((phase) => (
              <span key={phase.label} className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                <span className={`h-2.5 w-2.5 rounded-full ${phase.className}`} />
                {phase.label}
              </span>
            ))}
          </div>

          <div className="flex bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-xs font-semibold">
            <button
              type="button"
              aria-pressed={viewMode === '3d'}
              onClick={() => setViewMode('3d')}
              className={`px-2.5 py-1 rounded-md cursor-pointer ${
                viewMode === '3d' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              3D Model
            </button>
            <button
              type="button"
              aria-pressed={viewMode === '2d'}
              onClick={() => setViewMode('2d')}
              className={`px-2.5 py-1 rounded-md cursor-pointer ${
                viewMode === '2d' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              2D Cutaway (Eco)
            </button>
          </div>
        </div>
      </div>

      <div className={`relative h-[420px] w-full overflow-hidden rounded-xl border bg-slate-50 ${viewportFrame}`}>
        {viewMode === '3d' ? (
          <div ref={containerRef} className="absolute inset-0" />
        ) : (
          <MotorCutaway2D visual={visual} hasTelemetry={hasTelemetry} />
        )}

        <div className="pointer-events-none absolute left-3 top-3 flex flex-col gap-2">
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

        <dl className="pointer-events-none absolute bottom-3 right-3 grid grid-cols-2 gap-x-4 gap-y-1 rounded-xl border border-slate-200 bg-white/90 px-3 py-2 text-[11px] text-slate-600 shadow-sm">
          <dt>Shaft</dt>
          <dd className={`text-right ${metricColor(visual.rpmState)}`}>
            {hasTelemetry ? `${visual.rpm.toFixed(0)} RPM` : '----'}
          </dd>
          <dt>Stator</dt>
          <dd className={`text-right ${metricColor(visual.thermalState)}`}>
            {hasTelemetry ? `${visual.temperature.toFixed(1)} °C` : '--.-'}
          </dd>
          <dt>Current</dt>
          <dd className={`text-right ${metricColor(visual.currentState)}`}>
            {hasTelemetry ? `${visual.current.toFixed(1)} A` : '--.-'}
          </dd>
          <dt>Vibration</dt>
          <dd className={`text-right ${metricColor(visual.bearingState)}`}>
            {hasTelemetry ? `${visual.vibration.toFixed(2)} mm/s` : '--.--'}
          </dd>
        </dl>
      </div>

      <p className="mt-3 text-xs text-slate-500">
        {viewMode === '3d'
          ? 'Drag to orbit, scroll to zoom. Live physics: U/V/W feeder pulses accelerate & blaze gold-white on current surge; fan drags/stutters on overload RPM drop; housing turns red on overheat; bearings flash red on shock.'
          : '2D Cutaway (Eco): Zero-GPU schematic showing live animated U/V/W current flow, stator temperature, bearing shockwaves, and fan/shaft RPM.'}
      </p>
    </section>
  );
}

function StatusPill({ label, tone }: { label: string; tone: 'blue' | 'amber' | 'red' | 'slate' }) {
  const toneClass = {
    blue: 'bg-blue-600 text-white',
    amber: 'bg-amber-600 text-white',
    red: 'bg-red-600 text-white',
    slate: 'bg-slate-200 text-slate-700',
  }[tone];

  return (
    <span className={`w-fit rounded-full px-2.5 py-1 text-[10px] font-bold tracking-wide ${toneClass}`}>
      {label}
    </span>
  );
}
