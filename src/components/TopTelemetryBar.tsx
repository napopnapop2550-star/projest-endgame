import { AudioLines, HardDrive, Power, Settings, Wifi, WifiOff } from 'lucide-react';
import type { DeviceTelemetry, MqttStatus } from '../types';

interface TopTelemetryBarProps {
  mqttStatus: MqttStatus;
  telemetry: DeviceTelemetry;
  armed: boolean;
  onToggleArmed: () => void;
  onOpenSettings: () => void;
}

const MQTT_BADGE: Record<MqttStatus, { label: string; bg: string; text: string; dot: string }> = {
  connected: {
    label: 'เชื่อมต่อแล้ว',
    bg: 'bg-[#ECFDF5]',
    text: 'text-[#047857]',
    dot: 'bg-[#059669]',
  },
  reconnecting: {
    label: 'กำลังเชื่อมต่อ',
    bg: 'bg-[#FFFBEB]',
    text: 'text-[#B45309]',
    dot: 'bg-[#D97706] animate-gentle-pulse',
  },
  disconnected: {
    label: 'เชื่อมต่อไม่สำเร็จ',
    bg: 'bg-[#FEF2F2]',
    text: 'text-[#B91C1C]',
    dot: 'bg-[#DC2626]',
  },
  unconfigured: {
    label: 'รอตั้งค่าอุปกรณ์',
    bg: 'bg-[#FFF7ED]',
    text: 'text-[#C2410C]',
    dot: 'bg-[#EA580C]',
  },
};

export function TopTelemetryBar({
  mqttStatus,
  telemetry,
  armed,
  onToggleArmed,
  onOpenSettings,
}: TopTelemetryBarProps) {
  const badge = MQTT_BADGE[mqttStatus];
  const { sdCard } = telemetry;
  const hasSdData = sdCard.totalMb !== null && sdCard.usedMb !== null && sdCard.totalMb > 0;
  const usedPercent = hasSdData
    ? Math.min(100, Math.round((sdCard.usedMb! / sdCard.totalMb!) * 100))
    : 0;

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E7E7E4]">
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3 py-3 lg:h-[72px] lg:flex-nowrap lg:py-0">
          {/* Brand */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EA580C] text-white shadow-sm">
              <AudioLines className="h-5 w-5" strokeWidth={2.2} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-display text-lg font-bold tracking-tight text-[#171717] truncate">
                  SoundAlert
                </h1>
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium ${badge.bg} ${badge.text}`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${badge.dot}`} />
                  {badge.label}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-[#71717A] mt-0.5">
                {telemetry.esp32Online ? (
                  <span className="inline-flex items-center gap-1 text-[#047857] font-medium">
                    <Wifi className="h-3.5 w-3.5" />
                    ESP32 ออนไลน์
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1">
                    <WifiOff className="h-3.5 w-3.5" />
                    ยังไม่ได้รับสัญญาณจากบอร์ด ESP32
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Center: SD Card */}
          <div className="order-3 w-full lg:order-none lg:w-auto lg:min-w-[270px] flex items-center gap-3 bg-[#F8F8F6] border border-[#E7E7E4] rounded-xl px-3.5 py-2">
            <HardDrive className="h-4 w-4 shrink-0 text-[#EA580C]" />
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2 text-xs font-medium text-[#171717]">
                <span>พื้นที่ SD Card</span>
                <span className="text-[#52525B] font-mono tabular-nums text-[11px]">
                  {hasSdData
                    ? `${sdCard.usedMb!.toFixed(1)} MB / ${(sdCard.totalMb! / 1024).toFixed(1)} GB`
                    : 'รอข้อมูลจริง'}
                </span>
              </div>
              <div className="h-1.5 w-full bg-[#E7E7E4] rounded-full overflow-hidden mt-1.5">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: hasSdData ? `${Math.max(usedPercent, 4)}%` : '0%',
                    backgroundColor:
                      usedPercent > 85 ? '#DC2626' : usedPercent > 65 ? '#D97706' : '#EA580C',
                  }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-[#71717A] mt-0.5">
                <span>{sdCard.fileCount !== null ? `${sdCard.fileCount} ไฟล์เสียง` : 'ยังไม่มีรายการไฟล์'}</span>
                {hasSdData && <span>ว่าง {(sdCard.freeMb ?? 0).toFixed(0)} MB</span>}
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleArmed}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer border ${
                armed
                  ? 'bg-[#EA580C] text-white border-[#EA580C] hover:bg-[#C2410C]'
                  : 'bg-white text-[#52525B] border-[#E7E7E4] hover:border-[#D4D4D8] hover:text-[#171717]'
              }`}
              aria-pressed={armed}
            >
              <Power className="h-4 w-4" />
              <span>{armed ? 'เปิดแจ้งเตือน' : 'พักระบบ'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex h-[42px] items-center gap-1.5 px-3.5 rounded-xl bg-white text-[#171717] border border-[#E7E7E4] hover:border-[#EA580C] hover:text-[#EA580C] transition-colors cursor-pointer text-sm font-medium"
              title="ตั้งค่าการเชื่อมต่อบอร์ด ESP32 และเซิร์ฟเวอร์"
            >
              <Settings className="h-4 w-4" />
              <span className="hidden sm:inline">ตั้งค่า</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
