"""
CLI Tool: Inject Physical Anomalies into Running Multi-Motor IoT Simulator
Usage:
  python inject_fault.py --type spike --device MOTOR_INDUCTION_01
  python inject_fault.py --type drift --device MOTOR_INDUCTION_02
  python inject_fault.py --type jam --device PUMP_MOTOR_01
  python inject_fault.py --type critical --device ALL
  python inject_fault.py --type spike --token wrong-token   (Security demo: tests OT rejection)
"""

import argparse
import os
import sys
import time
import socketio

SERVER_URL = os.getenv("GATEWAY_URL", "http://127.0.0.1:3001")
SOCKET_PATH = "/ws"
DEFAULT_TOKEN = os.getenv("SCADA_API_TOKEN", "scada-ot-demo-2026")


def main():
    parser = argparse.ArgumentParser(description="Inject anomaly into IoT Motor System")
    parser.add_argument(
        "--type",
        choices=["spike", "drift", "jam", "flatline", "critical"],
        default="critical",
        help="Type of industrial fault to inject",
    )
    parser.add_argument(
        "--duration",
        type=int,
        default=12,
        help="Duration of the fault in seconds (default: 12)",
    )
    parser.add_argument(
        "--device",
        choices=["MOTOR_INDUCTION_01", "MOTOR_INDUCTION_02", "PUMP_MOTOR_01", "ALL"],
        default="MOTOR_INDUCTION_01",
        help="Target motor ID in the fleet (default: MOTOR_INDUCTION_01)",
    )
    parser.add_argument(
        "--token",
        default=DEFAULT_TOKEN,
        help="OT SCADA authentication token (default: SCADA_API_TOKEN or demo token)",
    )
    args = parser.parse_args()

    sio = socketio.Client()
    rejected = {"flag": False, "reason": ""}

    @sio.on("security:rejected")
    def on_rejected(payload):
        rejected["flag"] = True
        rejected["reason"] = payload.get("reason", "Rejected by OT security guard") if isinstance(payload, dict) else "Rejected"

    try:
        sio.connect(
            SERVER_URL,
            socketio_path=SOCKET_PATH,
            auth={"token": args.token},
            wait_timeout=3,
        )
    except Exception as e:
        print(f"Error connecting to backend: {e}")
        print("Make sure backend is running (cd backend && npm run dev)")
        sys.exit(1)

    print("=" * 60)
    print(" INDUSTRIAL IOT FAULT INJECTION CONTROLLER")
    print("=" * 60)
    print(f">> Target Device:     {args.device}")
    print(f">> Target Fault Type: {args.type.upper()}")
    print(f">> Duration:          {args.duration} seconds")

    # Emit fault command to backend, backend verifies token & dispatches to simulator
    sio.emit(
        "simulator:fault_command",
        {
            "deviceId": args.device,
            "type": args.type,
            "duration": args.duration,
            "authToken": args.token,
        },
    )
    time.sleep(0.35)

    if rejected["flag"]:
        print(f"[SECURITY BLOCKED] {rejected['reason']}")
        print("=" * 60)
        sio.disconnect()
        sys.exit(2)

    print(">> Command dispatched successfully to IoT Gateway!")
    print(">> Watch your Web Dashboard update in real-time.")
    print("=" * 60)

    sio.disconnect()


if __name__ == "__main__":
    main()
