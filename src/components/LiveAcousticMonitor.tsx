import {
  BookOpen,
  ClipboardCheck,
  GraduationCap,
  RotateCcw,
  Save,
  Settings,
  Users,
  Volume2,
} from 'lucide-react';
import type {
  AcousticStatus,
  AudioFileItem,
  DeviceTelemetry,
  PresetId,
  SituationPreset,
} from '../types';
import { WaveformCanvas } from './WaveformCanvas';

interface LiveAcousticMonitorProps {
  telemetry: DeviceTelemetry;
  samples: number[];
  status: AcousticStatus;
  isBroadcasting: boolean;
  armed: boolean;
  savedThresholdDb: number;
  draftThresholdDb: number;
  presets: SituationPreset[];
  activePresetId: PresetId;
  audioFiles: AudioFileItem[];
  onDraftThresholdChange: (value: number) => void;
  onSaveThreshold: () => void;
  onSelectPreset: (preset: SituationPreset) => void;
  onManualBroadcast: (audioFileId?: string) => void;
  onResetPeak: () => void;
  onOpenSettings: () => void;
}

const PRESET_ICONS: Record<PresetId, typeof BookOpen> = {
  exam: ClipboardCheck,
  library: BookOpen,
  meeting: Users,
  classroom: GraduationCap,
};

const STATUS_META: Record<
  AcousticStatus,
  { badge: string; title: string; subtitle: string; bg: string; border: string; text: string }
> = {
  offline: {
    badge: 'รอเชื่อมต่อ',
    title: 'ยังไม่เชื่อมต่อเครื่องวัดเสียง',
    subtitle: 'จะแสดงตัวเลขเมื่อได้รับค่าจริงจาก ESP32',
    bg: 'bg-[#F8F8F6]',
    border: 'border-[#E7E7E4]',
    text: 'text-[#52525B]',
  },
  normal: {
    badge: 'ปกติ',
    title: 'ระดับเสียงปกติ',
    subtitle: 'อยู่ในเกณฑ์ที่กำหนดไว้',
    bg: 'bg-[#ECFDF5]',
    border: 'border-[#A7F3D0]',
    text: 'text-[#047857]',
  },
  warning: {
    badge: 'เฝ้าระวัง',
    title: 'เสียงเริ่มใกล้เกณฑ์',
    subtitle: 'อีกนิดจะถึงระดับแจ้งเตือนอัตโนมัติ',
    bg: 'bg-[#FFFBEB]',
    border: 'border-[#FDE68A]',
    text: 'text-[#B45309]',
  },
  alert: {
    badge: 'เกินเกณฑ์',
    title: 'เสียงดังเกินเกณฑ์แล้ว',
    subtitle: 'ระบบกำลังแจ้งเตือนผ่านลำโพง',
    bg: 'bg-[#FEF2F2]',
    border: 'border-[#FECACA]',
    text: 'text-[#B91C1C]',
  },
  broadcasting: {
    badge: 'กำลังประกาศ',
    title: 'กำลังเล่นเสียงแจ้งเตือน',
    subtitle: 'ส่งคำสั่งไปที่ลำโพง ESP32 แล้ว',
    bg: 'bg-[#FFF7ED]',
    border: 'border-[#FED7AA]',
    text: 'text-[#C2410C]',
  },
  standby: {
    badge: 'พักระบบ',
    title: 'พักการแจ้งเตือนชั่วคราว',
    subtitle: 'กด "เปิดแจ้งเตือน" ด้านบนเพื่อเริ่มทำงาน',
    bg: 'bg-[#F4F4F5]',
    border: 'border-[#E4E4E7]',
    text: 'text-[#52525B]',
  },
};

export function LiveAcousticMonitor({
  telemetry,
  samples,
  status,
  isBroadcasting,
  armed,
  savedThresholdDb,
  draftThresholdDb,
  presets,
  activePresetId,
  audioFiles,
  onDraftThresholdChange,
  onSaveThreshold,
  onSelectPreset,
  onManualBroadcast,
  onResetPeak,
  onOpenSettings,
}: LiveAcousticMonitorProps) {
  const meta = STATUS_META[status];
  const isDirty = draftThresholdDb !== savedThresholdDb;
  const activePreset = presets.find((p) => p.id === activePresetId);
  const boundAudio =
    audioFiles.find((f) => f.id === activePreset?.audioFileId) ||
    audioFiles.find((f) => f.isPrimary) ||
    audioFiles[0];

  const hasLiveDb = telemetry.esp32Online && telemetry.currentDb !== null;
  const barPct = hasLiveDb
    ? Math.max(0, Math.min(100, ((telemetry.currentDb! - 30) / 70) * 100))
    : 0;
  const thPct = Math.max(0, Math.min(100, ((draftThresholdDb - 30) / 70) * 100));

  return (
    <section className="ui-card p-5 sm:p-7 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-[#FFF7ED] text-[#C2410C] border border-[#FED7AA] text-xs font-semibold mb-2">
            01 · ระดับเสียง
          </span>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[#171717] tracking-tight">
            วัดความดังเสียงและตั้งค่าเกณฑ์
          </h2>
        </div>

        {!telemetry.esp32Online && (
          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#EA580C] text-white text-sm font-semibold hover:bg-[#C2410C] transition-colors cursor-pointer"
          >
            <Settings className="h-4 w-4" />
            ตั้งค่าเชื่อมเครื่องวัดเสียง
          </button>
        )}
      </div>

      {/* Big Readout + Waveform */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div
          className={`lg:col-span-5 rounded-2xl border p-5 sm:p-6 flex flex-col justify-between ${meta.bg} ${meta.border}`}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-white border ${meta.border} ${meta.text}`}
              >
                {meta.badge}
              </span>
              <div className="font-display text-base font-bold text-[#171717] mt-2.5">
                {meta.title}
              </div>
              <p className="text-xs text-[#52525B] mt-0.5">{meta.subtitle}</p>
            </div>

            {telemetry.peakDb !== null && (
              <button
                type="button"
                onClick={onResetPeak}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#E7E7E4] text-[#52525B] hover:text-[#171717] text-xs font-medium cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                รีเซ็ต
              </button>
            )}
          </div>

          <div className="my-6 flex items-baseline gap-2">
            <span className="font-display font-bold tabular-nums leading-none text-[#171717] text-6xl sm:text-[4.5rem] tracking-tight">
              {hasLiveDb ? telemetry.currentDb!.toFixed(1) : '--'}
            </span>
            <span className="font-display text-2xl font-semibold text-[#71717A]">dB</span>
          </div>

          <div>
            <div className="relative h-2.5 w-full bg-white rounded-full border border-[#E7E7E4] overflow-visible">
              <div
                className="h-full rounded-full transition-all duration-200"
                style={{
                  width: `${barPct}%`,
                  backgroundColor:
                    status === 'alert'
                      ? '#DC2626'
                      : status === 'warning'
                        ? '#D97706'
                        : '#EA580C',
                }}
              />
              <div
                className="absolute -top-1 -bottom-1 w-[3px] rounded-full bg-[#171717]"
                style={{ left: `${thPct}%` }}
                title={`เกณฑ์แจ้งเตือน ${draftThresholdDb} dB`}
              />
            </div>
            <div className="flex justify-between text-xs text-[#52525B] mt-2 tabular-nums">
              <span>30 dB</span>
              <span>
                สูงสุดที่วัดได้:{' '}
                <strong className="text-[#171717]">
                  {telemetry.peakDb !== null ? `${telemetry.peakDb.toFixed(1)} dB` : '--'}
                </strong>
              </span>
              <span>100 dB</span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 flex flex-col justify-between gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#52525B]">
            <span className="font-semibold text-[#171717]">กราฟความดังเสียงเรียลไทม์</span>
            <span>
              โหมด: <strong className="text-[#171717]">{activePreset?.name}</strong>
              {boundAudio ? ` · ${boundAudio.title}` : ' · ยังไม่ผูกไฟล์เสียง'}
            </span>
          </div>
          <WaveformCanvas
            samples={samples}
            thresholdDb={draftThresholdDb}
            armed={armed}
            isOnline={telemetry.esp32Online}
            isBroadcasting={isBroadcasting}
          />
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#71717A] font-mono">
            <span>
              IP {telemetry.ipAddress ?? '--'} · RSSI{' '}
              {telemetry.rssiDbm !== null ? `${telemetry.rssiDbm} dBm` : '--'}
            </span>
            <span className="font-sans">เส้นประสีส้มคือระดับเริ่มแจ้งเตือน</span>
          </div>
        </div>
      </div>

      {/* Mode Selection */}
      <div>
        <div className="text-sm font-semibold text-[#171717] mb-3">เลือกโหมดห้องใช้งาน</div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {presets.map((preset) => {
            const Icon = PRESET_ICONS[preset.id];
            const selected = preset.id === activePresetId;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onSelectPreset(preset)}
                className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
                  selected
                    ? 'bg-[#FFF7ED] border-[#EA580C] shadow-[0_0_0_1px_#EA580C]'
                    : 'bg-white border-[#E7E7E4] hover:border-[#D4D4D8] hover:bg-[#FAFAF9]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div
                    className={`flex h-9 w-9 items-center justify-center rounded-lg ${
                      selected ? 'bg-[#EA580C] text-white' : 'bg-[#F4F4F2] text-[#52525B]'
                    }`}
                  >
                    <Icon className="h-4.5 w-4.5" />
                  </div>
                  <span
                    className={`font-mono text-xs font-semibold tabular-nums px-2 py-0.5 rounded-md ${
                      selected ? 'bg-white text-[#C2410C] border border-[#FED7AA]' : 'bg-[#F4F4F2] text-[#52525B]'
                    }`}
                  >
                    {preset.thresholdDb} dB
                  </span>
                </div>
                <div className="font-display text-base font-semibold text-[#171717]">
                  {preset.name}
                </div>
                <div className="text-xs text-[#71717A] mt-0.5">{preset.shortLabel}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Threshold Control */}
      <div className="rounded-xl bg-[#F8F8F6] border border-[#E7E7E4] p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
        <div className="lg:col-span-7">
          <div className="flex items-center justify-between gap-2 mb-3">
            <label htmlFor="orange-threshold" className="text-sm font-semibold text-[#171717]">
              ปรับเกณฑ์ความดังแจ้งเตือน (35 – 95 dB)
            </label>
            <div className="flex items-center gap-2">
              <span className="font-display text-2xl font-bold text-[#EA580C] tabular-nums">
                {draftThresholdDb} dB
              </span>
              {isDirty && (
                <span className="px-2 py-0.5 rounded-md bg-[#FFF7ED] text-[#C2410C] border border-[#FED7AA] text-xs font-medium">
                  ยังไม่บันทึก
                </span>
              )}
            </div>
          </div>
          <input
            id="orange-threshold"
            type="range"
            min={35}
            max={95}
            step={1}
            value={draftThresholdDb}
            onChange={(e) => onDraftThresholdChange(Number(e.target.value))}
            className="orange-slider"
          />
          <div className="flex justify-between text-xs text-[#71717A] mt-2 tabular-nums">
            <span>35 dB</span>
            <span>50 dB</span>
            <span>65 dB</span>
            <span>80 dB</span>
            <span>95 dB</span>
          </div>
        </div>

        <div className="lg:col-span-5 flex flex-col sm:flex-row gap-2.5 lg:justify-end">
          <button
            type="button"
            onClick={onSaveThreshold}
            className={`inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold transition-colors cursor-pointer border ${
              isDirty
                ? 'bg-[#EA580C] text-white border-[#EA580C] hover:bg-[#C2410C]'
                : 'bg-white text-[#171717] border-[#D4D4D8] hover:border-[#EA580C] hover:text-[#EA580C]'
            }`}
          >
            <Save className="h-4 w-4" />
            บันทึก {draftThresholdDb} dB
          </button>

          <button
            type="button"
            onClick={() => onManualBroadcast(boundAudio?.id)}
            disabled={isBroadcasting}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold bg-[#FFF7ED] text-[#C2410C] border border-[#FED7AA] hover:bg-[#FFEDD5] transition-colors cursor-pointer disabled:opacity-60"
          >
            <Volume2 className="h-4 w-4" />
            {isBroadcasting ? 'กำลังประกาศ...' : 'ทดสอบเสียง'}
          </button>
        </div>
      </div>
    </section>
  );
}
