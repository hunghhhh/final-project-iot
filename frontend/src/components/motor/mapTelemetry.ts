import type { SensorPacket } from '../../types/iot';

export type AlarmLevel = 'normal' | 'warning' | 'critical';

export interface MotorVisualState {
  shaftOmega: number;
  rotorStutter: boolean;
  shake: number;
  housingColor: string;
  thermalState: AlarmLevel;
  bearingState: AlarmLevel;
  currentState: AlarmLevel;
  rpmState: AlarmLevel;
  bearingAlert: boolean;
  windingGlow: number;
  currentFlowSpeed: number;
  overcurrent: boolean;
  phaseLoss: boolean;
  loaded: boolean;
  criticalAlarm: boolean;
  warningAlarm: boolean;
  rpm: number;
  temperature: number;
  current: number;
  vibration: number;
}

const HEALTHY_VIBRATION_MM_S = 1.4;
const RATED_CURRENT_A = 15;
const NOMINAL_OMEGA = 10.5;

export function mapTelemetry(packet: SensorPacket | null): MotorVisualState {
  const metrics = packet?.metrics;
  const hasMetrics = Boolean(metrics);

  if (!hasMetrics || !metrics) {
    return {
      shaftOmega: 0,
      rotorStutter: false,
      shake: 0,
      housingColor: '#cbd5e1',
      thermalState: 'normal',
      bearingState: 'normal',
      currentState: 'normal',
      rpmState: 'normal',
      bearingAlert: false,
      windingGlow: 0.12,
      currentFlowSpeed: 0,
      overcurrent: false,
      phaseLoss: false,
      loaded: false,
      criticalAlarm: false,
      warningAlarm: false,
      rpm: 0,
      temperature: 68,
      current: 0,
      vibration: 0,
    };
  }

  const rpm = metrics.rpm;
  const temperature = metrics.temperature;
  const current = metrics.current;
  const vibration = Math.max(metrics.vibration_x, metrics.vibration_y, metrics.vibration_z);

  const phaseLoss = current < 2.0;
  const overcurrent = current >= 18.0;

  const thermalState: AlarmLevel =
    temperature >= 78.0 ? 'critical' : temperature >= 71.0 ? 'warning' : 'normal';
  const bearingState: AlarmLevel =
    vibration >= 4.5 || (phaseLoss && vibration < 0.05)
      ? 'critical'
      : vibration >= 2.0
      ? 'warning'
      : 'normal';
  const currentState: AlarmLevel =
    overcurrent || phaseLoss ? 'critical' : current >= 15.0 ? 'warning' : 'normal';
  const rpmState: AlarmLevel =
    rpm < 1550 ? 'critical' : rpm < 1720 ? 'warning' : 'normal';

  const aiAvailable = packet?.aiOnline !== false && typeof packet?.anomalyScore === 'number';
  const score = aiAvailable ? (packet?.anomalyScore ?? 0) : 0;
  const criticalAlarm =
    (aiAvailable && (score >= 0.85 || packet?.aiDiagnostics?.severity === 'CRITICAL')) ||
    thermalState === 'critical' ||
    bearingState === 'critical' ||
    currentState === 'critical' ||
    rpmState === 'critical';
  const warningAlarm =
    !criticalAlarm &&
    ((aiAvailable && (score >= 0.40 || Boolean(packet?.aiDiagnostics?.isAnomaly))) ||
      Boolean(packet?.fault?.injected) ||
      thermalState === 'warning' ||
      bearingState === 'warning' ||
      currentState === 'warning' ||
      rpmState === 'warning');

  const excessVibration = Math.min(Math.max(vibration - HEALTHY_VIBRATION_MM_S, 0), 6);
  // Non-linear RPM mapping exaggerates overload bog-down (950 RPM renders ~6.8x slower than 1800 RPM)
  const rpmNorm = Math.max(rpm, 0) / 1800;
  const shaftOmega =
    rpm >= 1720 ? rpmNorm * NOMINAL_OMEGA : Math.pow(rpmNorm, 3.0) * NOMINAL_OMEGA;
  const rotorStutter = rpm < 1550 && rpm > 50;
  const shake = excessVibration * 0.018;
  const windingGlow = overcurrent
    ? 0.95
    : phaseLoss
    ? 0
    : 0.12 + Math.min(current / RATED_CURRENT_A, 1) * 0.28;
  const currentFlowSpeed = phaseLoss
    ? 0
    : overcurrent
    ? 2.8 + Math.min((current - 18.0) / 10.0, 2.2)
    : 0.75 + (current / RATED_CURRENT_A) * 0.45;

  return {
    shaftOmega,
    rotorStutter,
    shake,
    housingColor: temperatureToColor(temperature),
    thermalState,
    bearingState,
    currentState,
    rpmState,
    bearingAlert: bearingState !== 'normal',
    windingGlow,
    currentFlowSpeed,
    overcurrent,
    phaseLoss,
    loaded: rpm < 1720 && current >= RATED_CURRENT_A,
    criticalAlarm,
    warningAlarm,
    rpm,
    temperature,
    current,
    vibration,
  };
}

function temperatureToColor(temperature: number): string {
  if (temperature <= 70) {
    return lerpHex('#cbd5e1', '#94a3b8', clamp((temperature - 55) / 15, 0, 1));
  }
  if (temperature <= 76) {
    return lerpHex('#94a3b8', '#d97706', (temperature - 70) / 6);
  }
  return lerpHex('#d97706', '#dc2626', clamp((temperature - 76) / 6, 0, 1));
}

function lerpHex(from: string, to: string, t: number): string {
  const a = hexToRgb(from);
  const b = hexToRgb(to);
  const mix = (start: number, end: number) => Math.round(start + (end - start) * t);
  return `#${[mix(a[0], b[0]), mix(a[1], b[1]), mix(a[2], b[2])]
    .map((channel) => channel.toString(16).padStart(2, '0'))
    .join('')}`;
}

function hexToRgb(hex: string): [number, number, number] {
  const value = hex.replace('#', '');
  return [
    parseInt(value.slice(0, 2), 16),
    parseInt(value.slice(2, 4), 16),
    parseInt(value.slice(4, 6), 16),
  ];
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
