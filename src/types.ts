export type MqttStatus = 'connected' | 'reconnecting' | 'disconnected' | 'unconfigured';

export type AcousticStatus = 'offline' | 'normal' | 'warning' | 'alert' | 'broadcasting' | 'standby';

export type SyncStage = 'idle' | 'uploading' | 'mqtt_sent' | 'downloading' | 'writing_sd' | 'ready' | 'error';

export type PresetId = 'exam' | 'library' | 'meeting' | 'classroom';

export type AudioFileStatus = 'active' | 'synced' | 'pending' | 'error';

export interface SituationPreset {
  id: PresetId;
  name: string;
  shortLabel: string;
  thresholdDb: number;
  audioFileId: string | null;
  description: string;
}

export interface AudioFileItem {
  id: string;
  title: string;
  filename: string;
  sizeBytes: number;
  durationSec: number;
  format: 'mp3' | 'wav';
  boundPresetId: PresetId | 'all';
  status: AudioFileStatus;
  url: string;
  localObjectUrl?: string;
  syncedAt: string;
  isPrimary?: boolean;
}

export interface AlertLogItem {
  id: string;
  timestamp: string;
  peakDb: number;
  thresholdDb: number;
  presetId: PresetId;
  presetName: string;
  audioFilename: string;
  audioTitle: string;
  triggerType: 'auto' | 'manual';
}

export interface SdCardTelemetry {
  totalMb: number | null;
  usedMb: number | null;
  freeMb: number | null;
  fileCount: number | null;
}

export interface DeviceTelemetry {
  esp32Online: boolean;
  lastHeartbeat: string | null;
  rssiDbm: number | null;
  uptimeSec: number | null;
  currentDb: number | null;
  peakDb: number | null;
  firmwareVersion: string | null;
  ipAddress: string | null;
  sdCard: SdCardTelemetry;
}

export interface SyncProgressState {
  stage: SyncStage;
  progress: number;
  filename: string;
  title: string;
  message: string;
}

export interface ConnectionConfig {
  mqttBrokerUrl: string;
  mqttUsername: string;
  mqttPassword: string;
  topicPrefix: string;
  apiBaseUrl: string;
  deviceId: string;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'info' | 'warning' | 'error';
  title: string;
  detail?: string;
}
