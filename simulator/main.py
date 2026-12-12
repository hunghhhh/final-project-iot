"""
IoT Motor Simulator - Multi-Motor Industrial Sensor Stream Generator
Thesis: Machine learning in anomaly detection for data streams of industrial IoT systems
Emulates: ESP32 edge microcontrollers streaming 3 industrial motor units at 2 Hz
"""

import time
import math
import os
import random
import sys
import socketio

# ─── Configuration ────────────────────────────────────────────────────────────
SERVER_URL = os.getenv("GATEWAY_URL", "http://127.0.0.1:3001")
SOCKET_PATH = "/ws"
SCADA_API_TOKEN = os.getenv("SCADA_API_TOKEN", "scada-ot-demo-2026")
SAMPLING_INTERVAL = 0.5  # 500ms per packet per motor (2 Hz)

# Subtle unit-to-unit baseline offsets kept within <= +/-0.35 sigma of CWRU 4-pole nominal baseline
FLEET_CONFIG = [
    {
        "device_id": "MOTOR_INDUCTION_01",
        "temp": 68.01,
        "vib_x": 0.735,
        "vib_y": 0.674,
        "vib_z": 1.331,
        "current": 12.39,
        "rpm": 1796.9,
        "t_offset": 0.0,
    },
    {
        "device_id": "MOTOR_INDUCTION_02",
        "temp": 68.12,
        "vib_x": 0.744,
        "vib_y": 0.682,
        "vib_z": 1.352,
        "current": 12.44,
        "rpm": 1796.4,
        "t_offset": 2.1,
    },
    {
        "device_id": "PUMP_MOTOR_01",
        "temp": 67.92,
        "vib_x": 0.728,
        "vib_y": 0.668,
        "vib_z": 1.312,
        "current": 12.33,
        "rpm": 1797.5,
        "t_offset": 4.2,
    },
]

sio = socketio.Client(reconnection=True, reconnection_attempts=10, reconnection_delay=2)


# ─── Simulator State ─────────────────────────────────────────────────────────
class MotorSimulator:
    def __init__(self, cfg: dict):
        self.device_id = cfg["device_id"]
        self.t = float(cfg.get("t_offset", 0.0))

        # Nominal / Baseline operational parameters calibrated to CWRU 4-pole 60 Hz benchmark
        self.base_temp = float(cfg["temp"])
        self.base_vib_x = float(cfg["vib_x"])
        self.base_vib_y = float(cfg["vib_y"])
        self.base_vib_z = float(cfg["vib_z"])
        self.base_current = float(cfg["current"])
        self.base_rpm = float(cfg["rpm"])

        # Active injected fault state
        self.active_fault = None  # None | "spike" | "drift" | "jam" | "flatline" | "critical"
        self.fault_duration = 0
        self.drift_offset = 0.0

    def trigger_fault(self, fault_type: str, duration_sec: int = 12):
        """Simulate a physical motor fault for evaluation & testing."""
        print(f"\n[FAULT INJECTED] {self.device_id} -> {fault_type.upper()} for {duration_sec}s")
        self.active_fault = fault_type
        self.fault_duration = max(1, int(duration_sec / SAMPLING_INTERVAL))

    def reset(self):
        """Immediately clear all active faults and restore healthy baseline."""
        print(f"\n[OPERATOR RESET] {self.device_id} restored to healthy baseline.\n")
        self.active_fault = None
        self.fault_duration = 0
        self.drift_offset = 0.0

    def step(self):
        self.t += SAMPLING_INTERVAL

        # 1. Base realistic telemetry physics (RMS Vibration Velocity, ISO 10816 baseline)
        temperature = self.base_temp + 0.1 * math.sin(self.t * 0.01) + random.gauss(0, 0.05)
        vib_x = self.base_vib_x + random.gauss(0, 0.02)
        vib_y = self.base_vib_y + random.gauss(0, 0.02)
        vib_z = self.base_vib_z + random.gauss(0, 0.03)
        current = self.base_current + random.gauss(0, 0.04)
        rpm = self.base_rpm + random.gauss(0, 1.2)

        fault_metadata = None

        # 2. Apply Injected Fault (Ground Truth)
        if self.active_fault:
            self.fault_duration -= 1
            severity = "CRITICAL" if self.active_fault in ["critical", "spike"] else "HIGH"
            fault_metadata = {
                "injected": True,
                "type": self.active_fault,
                "severity": severity,
            }

            if self.active_fault == "spike":
                vib_x += random.uniform(6.5, 11.5)
                vib_z += random.uniform(5.5, 9.5)

            elif self.active_fault == "drift":
                self.drift_offset += 0.6
                temperature += self.drift_offset
                vib_x += 0.10 * self.drift_offset

            elif self.active_fault == "jam":
                current += random.uniform(16.0, 24.0)
                rpm -= random.uniform(350.0, 600.0)
                temperature += 3.5

            elif self.active_fault == "flatline":
                vib_x = 0.0
                vib_y = 0.0
                vib_z = 0.0
                current = 0.0

            elif self.active_fault == "critical":
                self.drift_offset += 1.2
                temperature += 28.0 + self.drift_offset
                vib_x += random.uniform(9.0, 16.0)
                vib_y += random.uniform(7.0, 12.0)
                vib_z += random.uniform(8.0, 14.0)
                current += random.uniform(22.0, 32.0)
                rpm -= random.uniform(600.0, 950.0)

            if self.fault_duration <= 0:
                print(f"[FAULT CLEARED] {self.device_id} returning to nominal baseline.\n")
                self.active_fault = None
                self.drift_offset = 0.0

        return {
            "deviceId": self.device_id,
            "timestamp": int(time.time() * 1000),
            "metrics": {
                "temperature": round(max(0.0, temperature), 2),
                "vibration_x": round(max(0.0, vib_x), 3),
                "vibration_y": round(max(0.0, vib_y), 3),
                "vibration_z": round(max(0.0, vib_z), 3),
                "current": round(max(0.0, current), 2),
                "rpm": round(max(0.0, rpm), 1),
            },
            "fault": fault_metadata,
        }


simulators = {cfg["device_id"]: MotorSimulator(cfg) for cfg in FLEET_CONFIG}


# ─── Socket.IO Events ─────────────────────────────────────────────────────────
@sio.event
def connect():
    print(f"[IoT Edge] Connected to Backend Gateway ({SERVER_URL})")


@sio.event
def disconnect():
    print("[IoT Edge] Disconnected from Gateway")


@sio.on("simulator:trigger_fault")
def on_trigger_fault(data):
    if not isinstance(data, dict):
        return
    fault_type = data.get("type", "spike")
    duration = int(data.get("duration", 12))
    device_id = data.get("deviceId")

    if device_id == "ALL":
        for sim in simulators.values():
            sim.trigger_fault(fault_type, duration)
    else:
        target = simulators.get(device_id or "MOTOR_INDUCTION_01")
        if target:
            target.trigger_fault(fault_type, duration)


@sio.on("simulator:reset")
def on_reset(data):
    device_id = data.get("deviceId") if isinstance(data, dict) else None
    if device_id and device_id != "ALL" and device_id in simulators:
        simulators[device_id].reset()
    else:
        for sim in simulators.values():
            sim.reset()


# ─── Main Streaming Loop ──────────────────────────────────────────────────────
def main():
    print("=" * 72)
    print("Industrial IoT Multi-Motor Edge Simulator Starting...")
    print("Fleet Units: " + ", ".join(simulators.keys()))
    print(f"Sampling Rate: {SAMPLING_INTERVAL}s (2 Hz per motor)")
    print("Waiting for commands via `python inject_fault.py` or SCADA Control Drawer")
    print("=" * 72)

    connected = False
    for attempt in range(1, 21):
        try:
            sio.connect(
                SERVER_URL,
                socketio_path=SOCKET_PATH,
                auth={"token": SCADA_API_TOKEN},
                wait_timeout=4,
            )
            connected = True
            break
        except Exception as e:
            print(f"[IoT Edge] Waiting for Backend Gateway ({SERVER_URL})... attempt {attempt}/20 ({e})")
            time.sleep(2)

    if not connected:
        print(f"[Error] Failed to reach backend at {SERVER_URL} after 20 attempts.")
        print("Hint: Ensure backend is running (npm run dev in backend folder).")
        sys.exit(1)

    packet_count = 0
    try:
        while True:
            summaries = []
            for sim in simulators.values():
                packet = sim.step()
                sio.emit("sensor:data", packet)
                m = packet["metrics"]
                tag = f"[{packet['fault']['type'].upper()}]" if packet.get("fault") else ""
                short_id = sim.device_id.replace("MOTOR_INDUCTION_", "M").replace("PUMP_MOTOR_", "P")
                summaries.append(
                    f"{short_id}:{m['temperature']:4.1f}C/{m['vibration_x']:4.2f}mm/{m['rpm']:4.0f}r{tag}"
                )

            packet_count += 1
            print(f"[{packet_count:04d}] " + " | ".join(summaries))
            time.sleep(SAMPLING_INTERVAL)

    except KeyboardInterrupt:
        print("\nSimulator stopped by user.")
    finally:
        sio.disconnect()


if __name__ == "__main__":
    main()
