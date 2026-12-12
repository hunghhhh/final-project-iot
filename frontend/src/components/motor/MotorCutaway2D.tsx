import { useEffect, useRef } from 'react';
import type { MotorVisualState } from './mapTelemetry';

interface MotorCutaway2DProps {
  visual: MotorVisualState;
  hasTelemetry: boolean;
}

export function MotorCutaway2D({ visual, hasTelemetry }: MotorCutaway2DProps) {
  const FAN_CX = 181;
  const FAN_CY = 215;

  const visualRef = useRef(visual);
  visualRef.current = visual;

  const fanRef = useRef<SVGGElement>(null);
  const rotorBarsRef = useRef<SVGGElement>(null);
  const shakeGroupRef = useRef<SVGGElement>(null);
  const leadFlowRefs = useRef<Array<SVGLineElement | null>>([]);

  useEffect(() => {
    let raf = 0;
    let lastTime = performance.now();
    let fanAngleDeg = 0;
    let barOffset = 0;
    let flowOffset = 0;
    let elapsed = 0;

    const animate = (now: number) => {
      raf = requestAnimationFrame(animate);
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      elapsed += dt;

      const v = visualRef.current;
      // Rotate fan & scroll squirrel-cage bars with stall stutter on overload RPM drop
      const stutter = v.rotorStutter ? 1 + 0.65 * Math.sin(elapsed * 26) : 1;
      const degDelta = ((v.shaftOmega * stutter * 180) / Math.PI) * dt;
      fanAngleDeg = (fanAngleDeg + degDelta) % 360;
      barOffset = (barOffset + v.shaftOmega * stutter * 4.2 * dt) % 20;
      flowOffset = (flowOffset - v.currentFlowSpeed * 28 * dt) % 16;

      if (fanRef.current) {
        fanRef.current.setAttribute('transform', `rotate(${fanAngleDeg.toFixed(1)} ${FAN_CX} ${FAN_CY})`);
      }
      if (rotorBarsRef.current) {
        rotorBarsRef.current.setAttribute('transform', `translate(0, ${(barOffset - 10).toFixed(2)})`);
      }
      if (shakeGroupRef.current) {
        const amp = v.shake * 280;
        const dx = Math.sin(elapsed * 43) * amp * 0.4;
        const dy = Math.sin(elapsed * 51) * amp;
        shakeGroupRef.current.setAttribute('transform', `translate(${dx.toFixed(2)}, ${dy.toFixed(2)})`);
      }
      for (const flowLine of leadFlowRefs.current) {
        if (flowLine) {
          flowLine.setAttribute('stroke-dashoffset', flowOffset.toFixed(2));
        }
      }
    };

    const onVisibility = () => {
      if (document.hidden) {
        cancelAnimationFrame(raf);
        raf = 0;
      } else if (raf === 0) {
        lastTime = performance.now();
        raf = requestAnimationFrame(animate);
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    raf = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const bearingStroke =
    visual.bearingState === 'critical'
      ? '#f43f5e'
      : visual.bearingState === 'warning'
      ? '#f59e0b'
      : '#38bdf8';
  const bearingFill =
    visual.bearingState === 'critical'
      ? '#fecaca'
      : visual.bearingState === 'warning'
      ? '#fde68a'
      : '#cbd5e1';
  const windingOpacity = visual.overcurrent
    ? 0.95
    : visual.phaseLoss
    ? 0.35
    : Math.min(0.45 + visual.windingGlow * 0.55, 1);
  const phaseLeadColor = (baseColor: string) =>
    visual.overcurrent ? '#dc2626' : visual.phaseLoss ? '#64748b' : baseColor;
  const levelColor = (level: MotorVisualState['thermalState'], normalColor: string) =>
    level === 'critical' ? '#fb7185' : level === 'warning' ? '#fbbf24' : normalColor;

  return (
    <div className="h-full w-full flex items-center justify-center bg-transparent select-none">
      <svg
        viewBox="0 0 860 400"
        className="w-full h-full max-h-[410px]"
        role="img"
        aria-label="2D Cross-Section of 3-Phase Induction Motor"
      >
        <defs>
          <clipPath id="rotor-core-clip">
            <rect x="330" y="148" width="230" height="134" rx="6" />
          </clipPath>
          <linearGradient id="shaft-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#64748b" />
            <stop offset="45%" stopColor="#cbd5e1" />
            <stop offset="100%" stopColor="#334155" />
          </linearGradient>
        </defs>

        {/* Ground plinth */}
        <rect x="195" y="336" width="490" height="14" rx="4" fill="#1e3a5f" stroke="#38bdf8" strokeOpacity="0.35" strokeWidth="1" />

        <g ref={shakeGroupRef}>
          {/* Mounting Feet */}
          <rect x="295" y="316" width="76" height="20" rx="3" fill="#1e293b" />
          <rect x="520" y="316" width="76" height="20" rx="3" fill="#1e293b" />

          {/* Terminal Box & 3-Phase Power Leads */}
          <rect x="395" y="52" width="100" height="44" rx="5" fill="#475569" stroke="#1e293b" strokeWidth="2" />
          <text x="445" y="78" textAnchor="middle" fill="#ffffff" fontSize="11" fontWeight="bold">
            U / V / W
          </text>
          {/* Phase wires with animated electric pulse dashes */}
          {[
            { x: 418, base: '#2563eb' },
            { x: 445, base: '#d97706' },
            { x: 472, base: '#0f766e' },
          ].map((lead, idx) => (
            <g key={lead.x}>
              <line
                x1={lead.x}
                y1="14"
                x2={lead.x}
                y2="54"
                stroke={visual.overcurrent ? '#ea580c' : visual.phaseLoss ? '#64748b' : lead.base}
                strokeWidth="5"
                strokeLinecap="round"
              />
              {hasTelemetry && !visual.phaseLoss ? (
                <line
                  ref={(el) => {
                    leadFlowRefs.current[idx] = el;
                  }}
                  x1={lead.x}
                  y1="14"
                  x2={lead.x}
                  y2="54"
                  stroke={visual.overcurrent ? '#fde047' : '#f8fafc'}
                  strokeWidth="3"
                  strokeDasharray="5 11"
                  strokeLinecap="round"
                  opacity={visual.overcurrent ? 1 : 0.85}
                />
              ) : null}
            </g>
          ))}
          {/* Electrical fault status badge placed beside terminal box so phase leads stay unobstructed */}
          {visual.overcurrent ? (
            <g>
              <rect x="505" y="58" width="112" height="22" rx="11" fill="#fef08a" stroke="#dc2626" strokeWidth="1.8" />
              <text x="561" y="73" textAnchor="middle" fill="#991b1b" fontSize="9.5" fontWeight="bold">
                SURGE: {visual.current.toFixed(1)} A
              </text>
            </g>
          ) : visual.phaseLoss ? (
            <g>
              <rect x="505" y="58" width="96" height="22" rx="11" fill="#fee2e2" stroke="#dc2626" strokeWidth="1.8" />
              <text x="553" y="73" textAnchor="middle" fill="#b91c1c" fontSize="9.5" fontWeight="bold">
                LOSS: 0.0 A
              </text>
            </g>
          ) : null}

          {/* Stator Housing Cutaway Shell (Color reacts to Stator Temperature) */}
          <rect
            x="275"
            y="96"
            width="340"
            height="222"
            rx="16"
            fill={visual.housingColor}
            stroke="#334155"
            strokeWidth="2.5"
          />
          {/* Cutaway Inner Cavity */}
          <rect x="295" y="114" width="300" height="186" rx="8" fill="#061634" stroke="#38bdf8" strokeOpacity="0.45" strokeWidth="1.5" />

          {/* Top & Bottom Stator Core Stacks */}
          <rect x="315" y="118" width="260" height="22" rx="3" fill="#64748b" />
          <rect x="315" y="290" width="260" height="22" rx="3" fill="#64748b" />

          {/* Copper Stator End-Windings (Phase U / V / W glow with current) */}
          {[
            { x: 306, y: 120, color: '#2563eb' },
            { x: 306, y: 274, color: '#d97706' },
            { x: 564, y: 120, color: '#d97706' },
            { x: 564, y: 274, color: '#0f766e' },
          ].map((coil, idx) => (
            <rect
              key={idx}
              x={coil.x}
              y={coil.y}
              width="20"
              height="36"
              rx="8"
              fill={visual.overcurrent ? '#facc15' : phaseLeadColor(coil.color)}
              opacity={windingOpacity}
              stroke={visual.overcurrent ? '#dc2626' : '#1e293b'}
              strokeWidth={visual.overcurrent ? 2 : 1.2}
            />
          ))}

          {/* Squirrel-Cage Rotor Core */}
          <rect x="330" y="148" width="230" height="134" rx="6" fill="#1e293b" stroke="#0f172a" strokeWidth="2" />
          <g clipPath="url(#rotor-core-clip)">
            <g ref={rotorBarsRef}>
              {Array.from({ length: 10 }).map((_, idx) => (
                <rect
                  key={idx}
                  x="338"
                  y={135 + idx * 20}
                  width="214"
                  height="7"
                  rx="2"
                  fill="#b45309"
                />
              ))}
            </g>
          </g>

          {/* Main Steel Drive Shaft */}
          <rect x="108" y="199" width="607" height="32" rx="4" fill="url(#shaft-grad)" stroke="#1e293b" strokeWidth="1.5" />
          {/* Drive End Coupling */}
          <rect x="688" y="178" width="24" height="74" rx="4" fill="#334155" stroke="#0f172a" strokeWidth="1.5" />

          {/* End Bells */}
          <rect x="255" y="106" width="22" height="202" rx="5" fill="#64748b" stroke="#334155" strokeWidth="2" />
          <rect x="613" y="106" width="22" height="202" rx="5" fill="#64748b" stroke="#334155" strokeWidth="2" />

          {/* Rear & Front Bearings (Highlight Red on Vibration Alert) */}
          {[250, 620].map((bx, idx) => (
            <g key={idx}>
              <rect
                x={bx}
                y="186"
                width="20"
                height="58"
                rx="4"
                fill={bearingFill}
                stroke={bearingStroke}
                strokeWidth="2.5"
              />
              <circle cx={bx + 10} cy="195" r="4" fill={bearingStroke} />
              <circle cx={bx + 10} cy="235" r="4" fill={bearingStroke} />
              {visual.bearingState === 'critical' ? (
                <>
                  <circle cx={bx + 10} cy="215" r="36" fill="none" stroke="#ef4444" strokeWidth="2" strokeDasharray="4 4" />
                  <circle cx={bx + 10} cy="215" r="46" fill="none" stroke="#f87171" strokeWidth="1.5" strokeDasharray="3 5" />
                </>
              ) : visual.bearingState === 'warning' ? (
                <circle cx={bx + 10} cy="215" r="36" fill="none" stroke="#f59e0b" strokeWidth="2" strokeDasharray="4 4" />
              ) : null}
            </g>
          ))}

          {/* Protective Rear Guard Cowl Outline */}
          <rect
            x="116"
            y="142"
            width="139"
            height="146"
            rx="14"
            fill="#0c244c"
            fillOpacity="0.45"
            stroke="#38bdf8"
            strokeOpacity="0.55"
            strokeWidth="2"
            strokeDasharray="6 4"
          />

          {/* Coaxial Cooling Fan Impeller (Contained inside guard cowl around center FAN_CX, FAN_CY) */}
          <circle cx={FAN_CX} cy={FAN_CY} r="52" fill="#38bdf8" opacity="0.10" />
          <g ref={fanRef}>
            {Array.from({ length: 8 }).map((_, idx) => (
              <g key={idx} transform={`rotate(${idx * 45} ${FAN_CX} ${FAN_CY})`}>
                <path
                  d={`M${FAN_CX - 4} ${FAN_CY - 17} L${FAN_CX + 5} ${FAN_CY - 49} L${FAN_CX + 15} ${FAN_CY - 46} L${FAN_CX + 4} ${FAN_CY - 16} Z`}
                  fill={idx % 4 === 0 ? '#f59e0b' : '#2563eb'}
                  stroke={idx % 4 === 0 ? '#b45309' : '#1e3a8a'}
                  strokeWidth="1.3"
                />
              </g>
            ))}
            <circle cx={FAN_CX} cy={FAN_CY} r="18" fill="#334155" stroke="#0f172a" strokeWidth="2" />
            <circle cx={FAN_CX} cy={FAN_CY} r="7" fill="#cbd5e1" />
          </g>
        </g>

        {/* Engineering Component Callouts for Non-Specialists */}
        <g fontSize="11" fontWeight="600" fill="#e2e8f0">
          {/* Cooling Fan */}
          <line x1={FAN_CX - 26} y1="142" x2="105" y2="95" stroke="#38bdf8" strokeOpacity="0.55" strokeDasharray="3 3" />
          <text x="100" y="88" textAnchor="end">Cooling Fan</text>
          <text x="100" y="102" textAnchor="end" fontSize="10" fill={levelColor(visual.rpmState, '#38bdf8')}>
            {hasTelemetry ? `${visual.rpm.toFixed(0)} RPM` : '----'}
          </text>

          {/* Rear Bearing */}
          <line x1="260" y1="186" x2="215" y2="75" stroke="#38bdf8" strokeOpacity="0.55" strokeDasharray="3 3" />
          <text x="210" y="68" textAnchor="end">Rear Bearing</text>
          <text x="210" y="82" textAnchor="end" fontSize="10" fill={levelColor(visual.bearingState, '#cbd5e1')}>
            {hasTelemetry ? `${visual.vibration.toFixed(2)} mm/s` : '--.--'}
          </text>

          {/* Stator Windings */}
          <line x1="574" y1="122" x2="660" y2="75" stroke="#38bdf8" strokeOpacity="0.55" strokeDasharray="3 3" />
          <text x="666" y="68" textAnchor="start">Stator Windings</text>
          <text x="666" y="82" textAnchor="start" fontSize="10" fill={levelColor(visual.thermalState, '#cbd5e1')}>
            {hasTelemetry ? `${visual.temperature.toFixed(1)} °C` : '--.-'}
          </text>

          {/* Drive Shaft */}
          <line x1="700" y1="215" x2="755" y2="215" stroke="#38bdf8" strokeOpacity="0.55" strokeDasharray="3 3" />
          <text x="760" y="211" textAnchor="start">Drive Shaft</text>
          <text x="760" y="225" textAnchor="start" fontSize="10" fill={levelColor(visual.rpmState, '#94a3b8')}>
            {visual.rpmState === 'critical'
              ? 'ROTOR JAM / STALL'
              : visual.rpmState === 'warning'
              ? 'SPEED DROP'
              : '60 Hz Nominal'}
          </text>

          {/* Rotor Cage Label */}
          <text x="445" y="220" textAnchor="middle" fill="#f8fafc" fontSize="12" fontWeight="bold" opacity="0.9">
            Squirrel-Cage Rotor
          </text>
        </g>
      </svg>
    </div>
  );
}
