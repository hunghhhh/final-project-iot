import type { SensorPacket } from '../../types/iot';

export interface MotorVisualState {
  shaftOmega: number;
  shake: number;
  housingColor: string;
  bearingAlert: boolean;
  windingGlow: number;
  overcurrent: boolean;
  loaded: boolean;
  tripped: boolean;
  rpm: number;
  temperature: number;
  current: number;
  vibration: number;
}

const HEALTHY_VIBRATION_MM_S = 1.4;
const ISO_WARNING_MM_S = 2.8;
const RATED_CURRENT_A = 15;
const DISPLAY_SPEED = 0.04;

export function mapTelemetry(packet: SensorPacket | null): MotorVisualState {
  const metrics = packet?.metrics;
  const rpm = metrics?.rpm ?? 0;
  const temperature = metrics?.temperature ?? 68;
  const current = metrics?.current ?? 0;
  const vibration = Math.max(
    metrics?.vibration_x ?? 0,
    metrics?.vibration_y ?? 0,
    metrics?.vibration_z ?? 0,
  );
  const tripped = (packet?.anomalyScore ?? 0) >= 0.85;
  const overcurrent = current > 18;
  const loaded = rpm < 1600 && current > RATED_CURRENT_A && !tripped;

  const excessVibration = Math.min(Math.max(vibration - HEALTHY_VIBRATION_MM_S, 0), 6);
  const shaftOmega = tripped ? 0 : (rpm / 60) * Math.PI * 2 * DISPLAY_SPEED;
  const windingGlow = overcurrent
    ? 0.95
    : 0.12 + Math.min(current / RATED_CURRENT_A, 1) * 0.28;

  return {
    shaftOmega,
    shake: tripped ? 0 : excessVibration * 0.012,
    housingColor: tripped ? '#dc2626' : temperatureToColor(temperature),
    bearingAlert: tripped || vibration > ISO_WARNING_MM_S,
    windingGlow,
    overcurrent,
    loaded,
    tripped,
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
  if (temperature <= 85) {
    return lerpHex('#64748b', '#d97706', (temperature - 70) / 15);
  }
  return lerpHex('#d97706', '#dc2626', clamp((temperature - 85) / 15, 0, 1));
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
