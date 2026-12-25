import type { ConnectionConfig, DeviceTelemetry, SituationPreset } from '../types';

export const DEFAULT_CONNECTION_CONFIG: ConnectionConfig = {
  mqttBrokerUrl: 'wss://mqtt.pichyy.qzz.io/mqtt',
  mqttUsername: '68319090012',
  mqttPassword: '22/06/2550',
  topicPrefix: 'project/68319090012',
  apiBaseUrl: '',
  deviceId: 'esp32-node-01',
};

export const INITIAL_PRESETS: SituationPreset[] = [
  {
    id: 'exam',
    name: 'ห้องสอบ',
    shortLabel: 'ควบคุมความเงียบสูง',
    thresholdDb: 50,
    audioFileId: null,
    description: 'แจ้งเตือนทันทีเมื่อมีเสียงรบกวนเบา',
  },
  {
    id: 'library',
    name: 'ห้องสมุด',
    shortLabel: 'พื้นที่อ่านหนังสือ',
    thresholdDb: 60,
    audioFileId: null,
    description: 'เหมาะสำหรับโซนอ่านหนังสือและทำงานเงียบ',
  },
  {
    id: 'meeting',
    name: 'ห้องประชุม',
    shortLabel: 'ระดับสนทนาปกติ',
    thresholdDb: 65,
    audioFileId: null,
    description: 'ควบคุมเสียงสนทนาไม่ให้รบกวนห้องข้างเคียง',
  },
  {
    id: 'classroom',
    name: 'ห้องเรียน',
    shortLabel: 'การเรียนการสอน',
    thresholdDb: 72,
    audioFileId: null,
    description: 'แจ้งเตือนเฉพาะเมื่อระดับเสียงดังเกินเกณฑ์',
  },
];

export const EMPTY_TELEMETRY: DeviceTelemetry = {
  esp32Online: false,
  lastHeartbeat: null,
  rssiDbm: null,
  uptimeSec: null,
  currentDb: null,
  peakDb: null,
  firmwareVersion: null,
  ipAddress: null,
  sdCard: {
    totalMb: null,
    usedMb: null,
    freeMb: null,
    fileCount: null,
  },
};
