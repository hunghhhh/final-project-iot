import { useEffect, useState, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import type { InjectedFault, MotorDevice, SensorPacket } from '../types/iot';

const WS_GATEWAY_URL = 'http://localhost:3001';
const SCADA_TOKEN = import.meta.env.VITE_SCADA_TOKEN || 'scada-ot-demo-2026';
const MAX_HISTORY = 40; // Maintain last 40 time-series points per motor

const DEFAULT_DEVICES: MotorDevice[] = [
  {
    id: 'MOTOR_INDUCTION_01',
    name: 'Induction Motor — Line A, Unit 01',
    type: 'induction_motor',
    location: 'Factory Floor A, Zone 1',
    ratedPower: 1.5,
    ratedRpm: 1797,
    status: 'ACTIVE',
  },
  {
    id: 'MOTOR_INDUCTION_02',
    name: 'Induction Motor — Line B, Unit 02',
    type: 'induction_motor',
    location: 'Factory Floor B, Zone 3',
    ratedPower: 1.5,
    ratedRpm: 1797,
    status: 'ACTIVE',
  },
  {
    id: 'PUMP_MOTOR_01',
    name: 'Centrifugal Pump Motor — Cooling System',
    type: 'pump_motor',
    location: 'Utility Room, Cooling Circuit',
    ratedPower: 1.5,
    ratedRpm: 1797,
    status: 'ACTIVE',
  },
];

export function useWebSocket() {
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [devices, setDevices] = useState<MotorDevice[]>(DEFAULT_DEVICES);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('MOTOR_INDUCTION_01');
  const [packetsByDevice, setPacketsByDevice] = useState<Record<string, SensorPacket>>({});
  const [historyByDevice, setHistoryByDevice] = useState<Record<string, SensorPacket[]>>({});
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`${WS_GATEWAY_URL}/api/devices`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: MotorDevice[] | null) => {
        if (active && Array.isArray(data) && data.length > 0) {
          setDevices(data);
        }
      })
      .catch(() => {
        // Fallback to DEFAULT_DEVICES when gateway is offline
      });

    const socket = io(WS_GATEWAY_URL, {
      path: '/ws',
      transports: ['websocket', 'polling'],
      auth: { token: SCADA_TOKEN },
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      console.log('Connected to IoT Gateway WebSocket Hub');
      setIsConnected(true);
    });

    socket.on('disconnect', () => {
      console.log('Disconnected from IoT Gateway');
      setIsConnected(false);
    });

    socket.on('dashboard:update', (packet: SensorPacket) => {
      const devId = packet.deviceId || 'MOTOR_INDUCTION_01';
      setPacketsByDevice((prev) => ({
        ...prev,
        [devId]: packet,
      }));
      setHistoryByDevice((prev) => {
        const list = prev[devId] ?? [];
        const next = [...list, packet];
        return {
          ...prev,
          [devId]: next.length > MAX_HISTORY ? next.slice(next.length - MAX_HISTORY) : next,
        };
      });
    });

    return () => {
      active = false;
      socket.disconnect();
    };
  }, []);

  // Send reset command for active device or entire fleet ('ALL')
  const resetSystem = (targetDeviceId: string | 'ALL' = selectedDeviceId) => {
    if (socketRef.current) {
      socketRef.current.emit('system:reset_request', {
        deviceId: targetDeviceId === 'ALL' ? undefined : targetDeviceId,
        authToken: SCADA_TOKEN,
      });
    }
  };

  // Trigger simulated fault directly for active or specified motor
  const injectFault = (
    type: InjectedFault['type'],
    duration = 12,
    deviceId: string = selectedDeviceId
  ) => {
    if (socketRef.current) {
      socketRef.current.emit('simulator:fault_command', {
        deviceId,
        type,
        duration,
        authToken: SCADA_TOKEN,
      });
    }
  };

  const latestPacket = packetsByDevice[selectedDeviceId] ?? null;
  const streamHistory = historyByDevice[selectedDeviceId] ?? [];

  return {
    isConnected,
    devices,
    selectedDeviceId,
    setSelectedDeviceId,
    packetsByDevice,
    latestPacket,
    streamHistory,
    resetSystem,
    injectFault,
  };
}
