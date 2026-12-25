import { useRef, useState, type DragEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileAudio,
  FolderOpen,
  Pause,
  Play,
  RefreshCw,
  Star,
  Trash2,
  UploadCloud,
  Volume2,
} from 'lucide-react';
import type {
  AudioFileItem,
  PresetId,
  SituationPreset,
  SyncProgressState,
} from '../types';
import { formatBytes, formatThaiDateTime } from '../utils/format';

interface AudioSdManagerProps {
  audioFiles: AudioFileItem[];
  presets: SituationPreset[];
  syncState: SyncProgressState;
  hasBackendUrl: boolean;
  onUploadAndSync: (file: File, title: string, boundPresetId: PresetId | 'all') => void;
  onSetPrimary: (fileId: string) => void;
  onPlayOnEsp32: (file: AudioFileItem) => void;
  onResyncFile: (file: AudioFileItem) => void;
  onDeleteFile: (file: AudioFileItem) => void;
  onOpenSettings: () => void;
}

const SYNC_STEPS = [
  { num: '1', label: 'อัปโหลดขึ้นเซิร์ฟเวอร์' },
  { num: '2', label: 'ส่งคำสั่งผ่าน MQTT' },
  { num: '3', label: 'บันทึกลง SD Card' },
  { num: '4', label: 'พร้อมใช้งาน' },
] as const;

function getStepIndex(stage: SyncProgressState['stage']): number {
  switch (stage) {
    case 'uploading':
      return 0;
    case 'mqtt_sent':
      return 1;
    case 'downloading':
    case 'writing_sd':
      return 2;
    case 'ready':
      return 3;
    default:
      return -1;
  }
}

export function AudioSdManager({
  audioFiles,
  presets,
  syncState,
  hasBackendUrl,
  onUploadAndSync,
  onSetPrimary,
  onPlayOnEsp32,
  onResyncFile,
  onDeleteFile,
  onOpenSettings,
}: AudioSdManagerProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [boundPreset, setBoundPreset] = useState<PresetId | 'all'>('library');
  const [isDragging, setIsDragging] = useState(false);
  const [playingId, setPlayingId] = useState<string | null>(null);

  const isBusy =
    syncState.stage === 'uploading' ||
    syncState.stage === 'mqtt_sent' ||
    syncState.stage === 'downloading' ||
    syncState.stage === 'writing_sd';

  const pickFile = (file: File | null) => {
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (ext !== 'mp3' && ext !== 'wav') return;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    if (!title.trim()) {
      setTitle(file.name.replace(/\.(mp3|wav)$/i, '').replace(/[_-]+/g, ' '));
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const f = e.dataTransfer.files?.[0];
    if (f) pickFile(f);
  };

  const handleSubmit = () => {
    if (!selectedFile || isBusy) return;
    onUploadAndSync(selectedFile, title.trim() || selectedFile.name, boundPreset);
    setSelectedFile(null);
    setTitle('');
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
    if (inputRef.current) inputRef.current.value = '';
  };

  const handlePreviewRow = (file: AudioFileItem) => {
    if (playingId === file.id) {
      audioPlayerRef.current?.pause();
      setPlayingId(null);
      return;
    }
    const src = file.localObjectUrl || file.url;
    if (!src || !audioPlayerRef.current) return;
    audioPlayerRef.current.src = src;
    audioPlayerRef.current
      .play()
      .then(() => setPlayingId(file.id))
      .catch(() => setPlayingId(null));
  };

  const activeStep = getStepIndex(syncState.stage);

  return (
    <section className="ui-card p-5 sm:p-7 space-y-6">
      <audio ref={audioPlayerRef} onEnded={() => setPlayingId(null)} className="hidden" />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-[#FFF7ED] text-[#C2410C] border border-[#FED7AA] text-xs font-semibold mb-2">
            02 · ไฟล์เสียง & SD Card
          </span>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[#171717] tracking-tight">
            อัปโหลดไฟล์เสียงลง ESP32
          </h2>
        </div>

        {!hasBackendUrl && (
          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A] text-xs font-semibold cursor-pointer hover:bg-[#FEF3C7]"
          >
            <AlertCircle className="h-3.5 w-3.5" />
            ยังไม่ได้ตั้งค่าเซิร์ฟเวอร์อัปโหลด
          </button>
        )}
      </div>

      {/* Upload Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 space-y-3">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => inputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click();
            }}
            className={`rounded-2xl border-2 border-dashed p-7 text-center transition-colors cursor-pointer ${
              isDragging
                ? 'border-[#EA580C] bg-[#FFF7ED]'
                : 'border-[#D4D4D8] bg-[#FAFAF9] hover:border-[#EA580C] hover:bg-[#FFF7ED]/50'
            }`}
          >
            <input
              ref={inputRef}
              type="file"
              accept=".mp3,.wav,audio/mpeg,audio/wav"
              className="hidden"
              onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
            />
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-[#FFF7ED] text-[#EA580C] border border-[#FED7AA]">
              <UploadCloud className="h-6 w-6" />
            </div>
            <p className="font-display text-base font-semibold text-[#171717]">
              {selectedFile ? selectedFile.name : 'คลิกเลือกไฟล์ หรือลากไฟล์มาวางที่นี่'}
            </p>
            <p className="text-xs text-[#71717A] mt-1">
              {selectedFile
                ? `ขนาด ${formatBytes(selectedFile.size)} · คลิกอีกครั้งเพื่อเปลี่ยนไฟล์`
                : 'รองรับ .mp3 และ .wav (แนะนำ Mono ขนาดไม่เกิน 5 MB)'}
            </p>
          </div>

          {previewUrl && selectedFile && (
            <div className="rounded-xl bg-[#F8F8F6] border border-[#E7E7E4] p-3 flex items-center gap-3">
              <FileAudio className="h-4.5 w-4.5 text-[#EA580C] shrink-0" />
              <audio controls src={previewUrl} className="h-9 w-full" />
            </div>
          )}
        </div>

        <div className="lg:col-span-6 flex flex-col justify-between gap-4 rounded-2xl bg-[#F8F8F6] border border-[#E7E7E4] p-5">
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#171717] mb-1.5">
                ชื่อเสียงประกาศ
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="เช่น กรุณาลดเสียงในห้องสมุด"
                className="w-full rounded-xl bg-white border border-[#E4E4E7] px-3.5 py-2.5 text-sm text-[#171717] placeholder:text-[#A1A1AA] focus:outline-none focus:border-[#EA580C]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#171717] mb-1.5">
                ผูกกับโหมดห้อง
              </label>
              <select
                value={boundPreset}
                onChange={(e) => setBoundPreset(e.target.value as PresetId | 'all')}
                className="w-full rounded-xl bg-white border border-[#E4E4E7] px-3.5 py-2.5 text-sm text-[#171717] focus:outline-none focus:border-[#EA580C]"
              >
                {presets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.thresholdDb} dB)
                  </option>
                ))}
                <option value="all">ใช้งานทั่วไป / สำรอง</option>
              </select>
            </div>
          </div>

          <button
            type="button"
            disabled={!selectedFile || isBusy}
            onClick={handleSubmit}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold bg-[#EA580C] text-white hover:bg-[#C2410C] transition-colors cursor-pointer disabled:bg-[#E4E4E7] disabled:text-[#A1A1AA] disabled:cursor-not-allowed"
          >
            <UploadCloud className="h-4.5 w-4.5" />
            {isBusy ? 'กำลังซิงค์ลง SD Card...' : 'อัปโหลดและส่งลง SD Card'}
          </button>
        </div>
      </div>

      {/* 4-Step Sync Progress */}
      <div className="rounded-2xl bg-[#FAFAF9] border border-[#E7E7E4] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3 text-xs">
          <span className="font-semibold text-[#171717]">ขั้นตอนการซิงค์ลง SD Card</span>
          <span className="text-[#71717A]">
            {syncState.stage === 'idle'
              ? 'พร้อมรับไฟล์เสียงใหม่'
              : `${syncState.filename} · ${syncState.message}`}
          </span>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          {SYNC_STEPS.map((step, idx) => {
            const isDone = syncState.stage === 'ready' || (activeStep > idx && activeStep !== -1);
            const isCurrent =
              syncState.stage !== 'ready' && syncState.stage !== 'idle' && activeStep === idx;
            return (
              <div
                key={step.num}
                className={`rounded-xl p-3 border flex items-center gap-2.5 ${
                  isDone
                    ? 'bg-[#ECFDF5] border-[#A7F3D0]'
                    : isCurrent
                      ? 'bg-[#FFF7ED] border-[#FED7AA]'
                      : 'bg-white border-[#E7E7E4]'
                }`}
              >
                <div
                  className={`h-7 w-7 shrink-0 rounded-lg flex items-center justify-center text-xs font-bold ${
                    isDone
                      ? 'bg-[#059669] text-white'
                      : isCurrent
                        ? 'bg-[#EA580C] text-white'
                        : 'bg-[#F4F4F2] text-[#71717A]'
                  }`}
                >
                  {isDone ? <CheckCircle2 className="h-4 w-4" /> : step.num}
                </div>
                <div className="text-xs font-medium text-[#171717] leading-snug">
                  {step.label}
                  {isCurrent && (
                    <div className="text-[10px] font-mono text-[#C2410C]">{syncState.progress}%</div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* File List */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-[#171717]">
            รายการไฟล์เสียงในระบบ ({audioFiles.length} ไฟล์)
          </h3>
        </div>

        {audioFiles.length === 0 ? (
          <div className="rounded-2xl bg-[#FAFAF9] border border-dashed border-[#D4D4D8] py-10 px-4 text-center">
            <FolderOpen className="h-8 w-8 mx-auto text-[#A1A1AA] mb-2" strokeWidth={1.6} />
            <p className="text-sm font-semibold text-[#171717]">ยังไม่มีไฟล์เสียงในระบบ</p>
            <p className="text-xs text-[#71717A] mt-1">
              เมื่อเชื่อมต่อเซิร์ฟเวอร์และอัปโหลดไฟล์ .mp3 หรือ .wav รายการจริงจะแสดงที่นี่
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {audioFiles.map((file) => {
              const preset = presets.find((p) => p.id === file.boundPresetId);
              const statusPill =
                file.status === 'active'
                  ? { label: 'เสียงหลัก', cls: 'bg-[#FFF7ED] text-[#C2410C] border border-[#FED7AA]' }
                  : file.status === 'synced'
                    ? { label: 'พร้อมใช้', cls: 'bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0]' }
                    : file.status === 'pending'
                      ? { label: 'กำลังซิงค์', cls: 'bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]' }
                      : { label: 'ผิดพลาด', cls: 'bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA]' };

              return (
                <div
                  key={file.id}
                  className="rounded-2xl bg-[#FAFAF9] border border-[#E7E7E4] p-4 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white border border-[#E7E7E4] text-[#EA580C]">
                        <FileAudio className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#171717] truncate">{file.title}</div>
                        <div className="text-[11px] font-mono text-[#71717A] truncate">
                          {file.filename} · {formatBytes(file.sizeBytes)}
                        </div>
                        <div className="text-xs text-[#52525B] mt-1">
                          {preset ? preset.name : 'ทั่วไป'} · {formatThaiDateTime(file.syncedAt)}
                        </div>
                      </div>
                    </div>
                    <span className={`shrink-0 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${statusPill.cls}`}>
                      {statusPill.label}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-[#E7E7E4]">
                    <button
                      type="button"
                      onClick={() => handlePreviewRow(file)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-[#E4E4E7] text-xs font-medium text-[#171717] hover:border-[#EA580C] cursor-pointer"
                    >
                      {playingId === file.id ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                      ฟัง
                    </button>
                    <button
                      type="button"
                      onClick={() => onSetPrimary(file.id)}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                        file.isPrimary
                          ? 'bg-[#FFF7ED] border-[#FED7AA] text-[#C2410C]'
                          : 'bg-white border-[#E4E4E7] text-[#171717] hover:border-[#EA580C]'
                      }`}
                    >
                      <Star className="h-3.5 w-3.5" />
                      เสียงหลัก
                    </button>
                    <button
                      type="button"
                      onClick={() => onPlayOnEsp32(file)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-[#E4E4E7] text-xs font-medium text-[#171717] hover:border-[#EA580C] cursor-pointer"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                      เปิดเล่น
                    </button>
                    <button
                      type="button"
                      onClick={() => onResyncFile(file)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-[#E4E4E7] text-xs font-medium text-[#52525B] hover:border-[#EA580C] hover:text-[#EA580C] cursor-pointer"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      ซิงค์ซ้ำ
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteFile(file)}
                      className="ml-auto inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-[#FECACA] text-xs font-medium text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      ลบ
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
