import Fastify from "fastify";
import fastifyCors from "@fastify/cors";
import { Server } from "socket.io";
import { PrismaClient } from "@prisma/client";

// ─── Interfaces ────────────────────────────────────────────────────────────
interface SensorMetrics {
  temperature: number;
  vibration_x: number;
  vibration_y: number;
  vibration_z: number;
  current: number;
  rpm: number;
}

interface InjectedFault {
  injected: boolean;
  type: "spike" | "drift" | "jam" | "flatline" | "critical";
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
}

interface FeatureExtractionItem {
  name: string;
  sensor: string;
  unit: string;
  raw: number;
  mean: number;
  std: number;
  zScore: number;
  status: "NOMINAL" | "WARNING" | "CRITICAL";
}

interface AIDiagnostics {
  isAnomaly: boolean;
  severity: "NORMAL" | "MEDIUM" | "HIGH" | "CRITICAL";
  faultType?: string | null;
  rootCause: string;
  latencyMs: number;
  features?: FeatureExtractionItem[];
  details?: Record<string, number>;
}

interface SensorPacket {
  deviceId: string;
  timestamp: number;
  metrics: SensorMetrics;
  fault?: InjectedFault;
  aiOnline?: boolean;
  anomalyScore?: number;
  aiDiagnostics?: AIDiagnostics;
}

interface AIPredictResponse {
  deviceId: string;
  anomalyScore: number;
  isAnomaly: boolean;
  severity: "NORMAL" | "MEDIUM" | "HIGH" | "CRITICAL";
  faultType?: string | null;
  rootCause: string;
  latencyMs: number;
  features?: FeatureExtractionItem[];
  details?: Record<string, number>;
}

// ─── Init & AI Client ──────────────────────────────────────────────────────
export const prisma = new PrismaClient();
const fastify = Fastify({ logger: false });

const AI_ENGINE_URL = process.env.AI_ENGINE_URL || "http://127.0.0.1:8000";
const ALLOWED_FAULTS = new Set(["spike", "drift", "jam", "flatline", "critical"]);
const MAX_SENSOR_READINGS = 5000;
const PRUNE_EVERY_N_PACKETS = 100;

const lastAlertTime: Record<string, number> = {};
let lastAiOfflineLog = 0;
let readingWriteCount = 0;
let pruningInProgress = false;

function isValidTelemetryPacket(packet: unknown): packet is SensorPacket {
  if (!packet || typeof packet !== "object") return false;
  const p = packet as Record<string, unknown>;
  if (typeof p.deviceId !== "string" || p.deviceId.trim().length === 0) return false;
  if (!p.metrics || typeof p.metrics !== "object") return false;
  const m = p.metrics as Record<string, unknown>;
  const keys = ["temperature", "vibration_x", "vibration_y", "vibration_z", "current", "rpm"] as const;
  return keys.every((k) => typeof m[k] === "number" && Number.isFinite(m[k]));
}

async function pruneOldSensorReadings(): Promise<void> {
  if (pruningInProgress) return;
  pruningInProgress = true;
  try {
    const cutoff = await prisma.sensorReading.findMany({
      orderBy: { timestamp: "desc" },
      skip: MAX_SENSOR_READINGS,
      take: 1,
      select: { timestamp: true },
    });
    if (cutoff.length > 0) {
      await prisma.sensorReading.deleteMany({
        where: { timestamp: { lte: cutoff[0].timestamp } },
      });
    }
  } catch {
    // Never disrupt live stream throughput on background DB maintenance
  } finally {
    pruningInProgress = false;
  }
}

/**
 * Real-time HTTP Query to Python AI Inference Microservice (FastAPI Port 8000)
 * Evaluates both Isolation Forest (Point Shocks) & LSTM Autoencoder (Sequential Drift)
 */
async function queryAIEngine(packet: SensorPacket): Promise<AIPredictResponse | null> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 400); // 400ms timeout for multi-motor fleet load

    const res = await fetch(`${AI_ENGINE_URL}/api/predict`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        deviceId: packet.deviceId,
        timestamp: packet.timestamp,
        metrics: packet.metrics,
      }),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (res.ok) {
      return (await res.json()) as AIPredictResponse;
    }
  } catch {
    // If AI engine is offline or timeout, graceful fallback
  }
  return null;
}

/**
 * Reset AI Engine sliding window buffers on operator reset
 */
async function resetAIEngine(deviceId?: string) {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 500);
    const normalized = deviceId && deviceId !== "ALL" ? deviceId : undefined;
    const url = normalized
      ? `${AI_ENGINE_URL}/api/reset?device_id=${encodeURIComponent(normalized)}`
      : `${AI_ENGINE_URL}/api/reset`;
    await fetch(url, {
      method: "POST",
      signal: controller.signal,
    });
    clearTimeout(timeout);
  } catch {
    // Graceful ignore
  }
}

// ─── Bootstrap Fastify & WebSocket Hub ─────────────────────────────────────
async function bootstrap() {
  await fastify.register(fastifyCors, {
    origin: ["http://localhost:5173", "http://localhost:3000"],
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH"],
  });

  // Health check
  fastify.get("/health", async () => {
    let aiOnline = false;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 200);
      const res = await fetch(`${AI_ENGINE_URL}/health`, { signal: controller.signal });
      clearTimeout(timeout);
      aiOnline = res.ok;
    } catch {
      aiOnline = false;
    }

    return {
      status: "ok",
      service: "iot-motor-backend",
      aiEngineUrl: AI_ENGINE_URL,
      aiOnline,
      timestamp: new Date().toISOString(),
    };
  });

  // Device routes
  fastify.get("/api/devices", async () => {
    return prisma.device.findMany({
      orderBy: { id: "asc" },
    });
  });

  // Alert history route (supports optional ?deviceId=...)
  fastify.get("/api/alerts", async (request) => {
    const query = (request.query ?? {}) as { deviceId?: unknown };
    const deviceId =
      typeof query.deviceId === "string" && query.deviceId.trim().length > 0 && query.deviceId !== "ALL"
        ? query.deviceId.trim()
        : undefined;

    return prisma.alert.findMany({
      where: deviceId ? { deviceId } : undefined,
      orderBy: { createdAt: "desc" },
      take: 50,
    });
  });

  // ─── Socket.IO WebSocket Hub ────────────────────────────────────────────────
  const io = new Server(fastify.server, {
    cors: { origin: "*" },
    path: "/ws",
  });

  // Emergency reset endpoint (supports optional ?deviceId=... or JSON { deviceId })
  fastify.post("/api/emergency/reset", async (request) => {
    const query = (request.query ?? {}) as { deviceId?: unknown };
    const body = (request.body ?? {}) as { deviceId?: unknown };
    const rawDeviceId = typeof query.deviceId === "string" ? query.deviceId : body.deviceId;
    const deviceId =
      typeof rawDeviceId === "string" && rawDeviceId.trim().length > 0 && rawDeviceId !== "ALL"
        ? rawDeviceId.trim()
        : undefined;

    console.log(`[GATEWAY] Reset command received from HTTP (${deviceId ?? "ALL"}), broadcasting...`);
    await resetAIEngine(deviceId);
    io.emit("simulator:reset", { deviceId, timestamp: Date.now() });
    io.emit("system:reset", { deviceId, timestamp: Date.now() });
    return {
      success: true,
      deviceId: deviceId ?? "ALL",
      message: "System emergency state reset successfully.",
    };
  });

  io.on("connection", (socket) => {
    // 1. Telemetry stream from IoT Simulator
    socket.on("sensor:data", async (rawPacket: unknown) => {
      try {
        if (!isValidTelemetryPacket(rawPacket)) return;
        const packet = rawPacket;

        // Strip any client-provided AI fields so scores originate strictly from the AI Engine
        delete packet.anomalyScore;
        delete packet.aiDiagnostics;

        // Query Real-Time AI Engine for actual Anomaly Score & Diagnostic Root Cause
        const aiResult = await queryAIEngine(packet);
        if (aiResult) {
          packet.aiOnline = true;
          packet.anomalyScore = aiResult.anomalyScore;
          packet.aiDiagnostics = {
            isAnomaly: aiResult.isAnomaly,
            severity: aiResult.severity,
            faultType: aiResult.faultType,
            rootCause: aiResult.rootCause,
            latencyMs: aiResult.latencyMs,
            features: aiResult.features,
            details: aiResult.details,
          };

          // If AI detects critical/high anomaly, persist Alert to database (rate-limited to 1 per 3s)
          if (aiResult.isAnomaly && aiResult.anomalyScore >= 0.80) {
            const now = Date.now();
            const lastTime = lastAlertTime[packet.deviceId] || 0;
            if (now - lastTime > 3000) {
              lastAlertTime[packet.deviceId] = now;
              prisma.alert.create({
                data: {
                  deviceId: packet.deviceId,
                  modelName: "IsolationForest+LSTMAutoencoder",
                  anomalyScore: aiResult.anomalyScore,
                  severity: aiResult.severity,
                  faultType: aiResult.faultType,
                  message: aiResult.rootCause,
                },
              }).catch(() => {});
              console.log(
                `[AI-INTERLOCK] 🚨 CRITICAL FAULT DETECTED: Score=${(aiResult.anomalyScore * 100).toFixed(1)}% | ${aiResult.rootCause}`
              );
            }
          }
        } else {
          packet.aiOnline = false;
          const now = Date.now();
          if (now - lastAiOfflineLog > 5000) {
            lastAiOfflineLog = now;
            console.warn(
              `[GATEWAY] ⚠️ AI Engine (${AI_ENGINE_URL}) unreachable — streaming raw telemetry (aiOnline=false)`
            );
          }
        }

        // Broadcast live telemetry immediately so SQLite locks or unknown device FKs never drop frames
        io.emit("dashboard:update", packet);

        // Persist time-series reading asynchronously and prune table size periodically
        prisma.sensorReading
          .create({
            data: {
              deviceId: packet.deviceId,
              temperature: packet.metrics.temperature,
              vibrationX: packet.metrics.vibration_x,
              vibrationY: packet.metrics.vibration_y,
              vibrationZ: packet.metrics.vibration_z,
              current: packet.metrics.current,
              rpm: packet.metrics.rpm,
              faultInjected: packet.fault?.injected ?? false,
              faultType: packet.fault?.type ?? null,
            },
          })
          .then(() => {
            readingWriteCount += 1;
            if (readingWriteCount >= PRUNE_EVERY_N_PACKETS) {
              readingWriteCount = 0;
              void pruneOldSensorReadings();
            }
          })
          .catch(() => {});
      } catch {
        // Ignored in stream throughput
      }
    });

    // 2. Fault injection command from CLI tool (inject_fault.py) or SCADA Control Drawer
    socket.on("simulator:fault_command", (data: { deviceId?: unknown; type?: unknown; duration?: unknown }) => {
      if (!data || typeof data.type !== "string" || !ALLOWED_FAULTS.has(data.type)) return;
      const rawDuration = typeof data.duration === "number" && Number.isFinite(data.duration)
        ? Math.round(data.duration)
        : 12;
      const duration = Math.min(120, Math.max(1, rawDuration));
      const deviceId =
        typeof data.deviceId === "string" && data.deviceId.trim().length > 0
          ? data.deviceId.trim()
          : undefined;
      console.log(`[GATEWAY] Dispatching fault command to simulator (${deviceId ?? "DEFAULT"}): ${data.type} (${duration}s)`);
      io.emit("simulator:trigger_fault", { deviceId, type: data.type, duration });
    });

    // 3. Reset command from Web UI button
    socket.on("system:reset_request", async (data?: { deviceId?: unknown }) => {
      const rawDeviceId = data && typeof data.deviceId === "string" ? data.deviceId.trim() : "";
      const deviceId = rawDeviceId.length > 0 && rawDeviceId !== "ALL" ? rawDeviceId : undefined;
      console.log(`[GATEWAY] Operator pressed Reset on Web Dashboard (${deviceId ?? "ALL"}).`);
      await resetAIEngine(deviceId);
      io.emit("simulator:reset", { deviceId, timestamp: Date.now() });
      io.emit("system:reset", { deviceId, timestamp: Date.now() });
    });
  });

  // ─── Start Server ──────────────────────────────────────────────────────────
  const PORT = Number(process.env.PORT) || 3001;

  await fastify.ready();
  await fastify.listen({ port: PORT, host: "0.0.0.0" });
  console.log(`\n🚀 IoT Backend running on http://localhost:${PORT}`);
  console.log(`📡 WebSocket hub ready on ws://localhost:${PORT}/ws`);
  console.log(`🤖 AI Engine Connected: ${AI_ENGINE_URL}`);
  console.log(`🗄️  Database: SQLite (prisma/dev.db)\n`);

  const shutdown = async (signal: string) => {
    console.log(`\n[GATEWAY] Received ${signal}. Shutting down gracefully...`);
    io.close();
    await fastify.close();
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

bootstrap().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
