import { useEffect, useState } from 'react';
import { Database, Radio, X } from 'lucide-react';
import type { ConnectionConfig } from '../types';

interface ConnectionModalProps {
  open: boolean;
  config: ConnectionConfig;
  onClose: () => void;
  onSave: (next: ConnectionConfig) => void;
}

export function ConnectionModal({ open, config, onClose, onSave }: ConnectionModalProps) {
  const [draft, setDraft] = useState<ConnectionConfig>(config);

  useEffect(() => {
    if (open) setDraft(config);
  }, [open, config]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-xs p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white border border-[#E7E7E4] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 bg-[#FAFAF9] border-b border-[#E7E7E4]">
          <div>
            <h2 className="font-display text-lg font-bold text-[#171717]">
              ตั้งค่าการเชื่อมต่ออุปกรณ์จริง
            </h2>
            <p className="text-xs text-[#71717A] mt-0.5">
              กรอกข้อมูล HiveMQ Cloud MQTT และเซิร์ฟเวอร์ Backend API
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-9 w-9 flex items-center justify-center rounded-lg bg-white border border-[#E7E7E4] text-[#52525B] hover:text-[#171717] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[70vh] overflow-y-auto">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#171717]">
              <Radio className="h-4 w-4 text-[#EA580C]" />
              MQTT Broker (WSS over TLS)
            </div>
            <div>
              <label className="block text-xs font-medium text-[#52525B] mb-1">
                Broker WSS URL
              </label>
              <input
                type="text"
                value={draft.mqttBrokerUrl}
                onChange={(e) => setDraft({ ...draft, mqttBrokerUrl: e.target.value })}
                placeholder="wss://xxxxx.s1.eu.hivemq.cloud:8884/mqtt"
                className="w-full rounded-xl bg-[#FAFAF9] border border-[#E4E4E7] px-3.5 py-2.5 text-xs font-mono text-[#171717] focus:outline-none focus:border-[#EA580C]"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#52525B] mb-1">Username</label>
                <input
                  type="text"
                  value={draft.mqttUsername}
                  onChange={(e) => setDraft({ ...draft, mqttUsername: e.target.value })}
                  className="w-full rounded-xl bg-[#FAFAF9] border border-[#E4E4E7] px-3.5 py-2.5 text-xs font-mono text-[#171717] focus:outline-none focus:border-[#EA580C]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52525B] mb-1">Password</label>
                <input
                  type="password"
                  value={draft.mqttPassword}
                  onChange={(e) => setDraft({ ...draft, mqttPassword: e.target.value })}
                  className="w-full rounded-xl bg-[#FAFAF9] border border-[#E4E4E7] px-3.5 py-2.5 text-xs font-mono text-[#171717] focus:outline-none focus:border-[#EA580C]"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#52525B] mb-1">Topic Prefix</label>
                <input
                  type="text"
                  value={draft.topicPrefix}
                  onChange={(e) => setDraft({ ...draft, topicPrefix: e.target.value })}
                  className="w-full rounded-xl bg-[#FAFAF9] border border-[#E4E4E7] px-3.5 py-2.5 text-xs font-mono text-[#171717] focus:outline-none focus:border-[#EA580C]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52525B] mb-1">Device ID</label>
                <input
                  type="text"
                  value={draft.deviceId}
                  onChange={(e) => setDraft({ ...draft, deviceId: e.target.value })}
                  className="w-full rounded-xl bg-[#FAFAF9] border border-[#E4E4E7] px-3.5 py-2.5 text-xs font-mono text-[#171717] focus:outline-none focus:border-[#EA580C]"
                />
              </div>
            </div>
          </div>

          <div className="space-y-3 pt-4 border-t border-[#E7E7E4]">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#171717]">
              <Database className="h-4 w-4 text-[#EA580C]" />
              Backend API & MySQL Server
            </div>
            <div>
              <label className="block text-xs font-medium text-[#52525B] mb-1">
                API Base URL (HTTPS)
              </label>
              <input
                type="text"
                value={draft.apiBaseUrl}
                onChange={(e) => setDraft({ ...draft, apiBaseUrl: e.target.value })}
                placeholder="https://api.your-domain.com"
                className="w-full rounded-xl bg-[#FAFAF9] border border-[#E4E4E7] px-3.5 py-2.5 text-xs font-mono text-[#171717] focus:outline-none focus:border-[#EA580C]"
              />
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 px-6 py-4 bg-[#FAFAF9] border-t border-[#E7E7E4]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl text-sm font-medium text-[#52525B] bg-white border border-[#E4E4E7] hover:text-[#171717] cursor-pointer"
          >
            ยกเลิก
          </button>
          <button
            type="button"
            onClick={() => {
              onSave(draft);
              onClose();
            }}
            className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-[#EA580C] text-white hover:bg-[#C2410C] cursor-pointer"
          >
            บันทึกและเชื่อมต่อ
          </button>
        </div>
      </div>
    </div>
  );
}
