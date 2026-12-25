import mqtt, { type MqttClient } from 'mqtt';
import type { ConnectionConfig, MqttStatus } from '../types';

export interface MqttHandlers {
  onStatusChange: (status: MqttStatus) => void;
  onTelemetry?: (payload: Record<string, unknown>) => void;
  onSdStatus?: (payload: Record<string, unknown>) => void;
  onAlertEvent?: (payload: Record<string, unknown>) => void;
}

export class SoundAlertMqttService {
  private client: MqttClient | null = null;
  private config: ConnectionConfig | null = null;

  connect(config: ConnectionConfig, handlers: MqttHandlers): void {
    this.disconnect();
    this.config = config;

    const url = config.mqttBrokerUrl.trim();
    if (!url || !url.startsWith('ws')) {
      handlers.onStatusChange('unconfigured');
      return;
    }

    handlers.onStatusChange('reconnecting');

    try {
      const clientId = `soundalert_web_${Math.random().toString(16).slice(2, 10)}`;
      this.client = mqtt.connect(url, {
        clientId,
        username: config.mqttUsername || undefined,
        password: config.mqttPassword || undefined,
        clean: true,
        reconnectPeriod: 4000,
        connectTimeout: 8000,
      });

      const prefix = config.topicPrefix.replace(/\/+$/, '');

      this.client.on('connect', () => {
        handlers.onStatusChange('connected');
        // Subscribe to infra-techcom standard (/sensor) + extended topics
        this.client?.subscribe([
          `${prefix}/sensor`,
          `${prefix}/telemetry`,
          `${prefix}/sd_status`,
          `${prefix}/alert`,
        ]);
      });

      this.client.on('reconnect', () => {
        handlers.onStatusChange('reconnecting');
      });

      this.client.on('offline', () => {
        handlers.onStatusChange('reconnecting');
      });

      this.client.on('error', () => {
        handlers.onStatusChange('disconnected');
      });

      this.client.on('message', (topic, message) => {
        try {
          const parsed = JSON.parse(message.toString()) as Record<string, unknown>;
          if (topic === `${prefix}/sensor` || topic === `${prefix}/telemetry`) {
            handlers.onTelemetry?.(parsed);
          } else if (topic === `${prefix}/sd_status`) {
            handlers.onSdStatus?.(parsed);
          } else if (topic === `${prefix}/alert`) {
            handlers.onAlertEvent?.(parsed);
          }
        } catch {
          // Support plain numeric payload on /sensor (e.g. "62.4")
          const raw = Number(message.toString().trim());
          if (
            (topic === `${prefix}/sensor` || topic === `${prefix}/telemetry`) &&
            Number.isFinite(raw)
          ) {
            handlers.onTelemetry?.({ db: raw });
          }
        }
      });
    } catch {
      handlers.onStatusChange('disconnected');
    }
  }

  publish(subtopic: string, payload: Record<string, unknown>): boolean {
    if (!this.client || !this.client.connected || !this.config) return false;
    const prefix = this.config.topicPrefix.replace(/\/+$/, '');
    this.client.publish(`${prefix}/${subtopic}`, JSON.stringify(payload), { qos: 1 });
    return true;
  }

  publishControl(payload: Record<string, unknown>): boolean {
    return this.publish('control', payload);
  }

  disconnect(): void {
    if (this.client) {
      this.client.end(true);
      this.client = null;
    }
  }
}
