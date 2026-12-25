import { useMemo, useState } from 'react';
import { Calendar, ClipboardList, Download } from 'lucide-react';
import type { AlertLogItem, PresetId, SituationPreset } from '../types';
import { formatThaiDateTime } from '../utils/format';

interface AlertEventLogsProps {
  logs: AlertLogItem[];
  presets: SituationPreset[];
}

export function AlertEventLogs({ logs, presets }: AlertEventLogsProps) {
  const [dateFilter, setDateFilter] = useState('');
  const [presetFilter, setPresetFilter] = useState<PresetId | 'all'>('all');

  const filtered = useMemo(() => {
    return logs.filter((log) => {
      if (presetFilter !== 'all' && log.presetId !== presetFilter) return false;
      if (dateFilter) {
        const logDate = new Date(log.timestamp).toISOString().slice(0, 10);
        if (logDate !== dateFilter) return false;
      }
      return true;
    });
  }, [logs, dateFilter, presetFilter]);

  const handleExportCsv = () => {
    if (filtered.length === 0) return;
    const header = 'timestamp,peak_db,threshold_db,mode,audio_filename,trigger_type\n';
    const rows = filtered
      .map(
        (l) =>
          `"${l.timestamp}",${l.peakDb.toFixed(1)},${l.thresholdDb},"${l.presetName}","${l.audioFilename}",${l.triggerType}`
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `soundalert_logs_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="ui-card p-5 sm:p-7 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-[#FFF7ED] text-[#C2410C] border border-[#FED7AA] text-xs font-semibold mb-2">
            03 · ประวัติ
          </span>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[#171717] tracking-tight">
            ประวัติการแจ้งเตือนเสียงดัง
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex items-center">
            <Calendar className="h-4 w-4 text-[#71717A] absolute left-3 pointer-events-none" />
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="rounded-xl bg-[#FAFAF9] border border-[#E7E7E4] pl-9 pr-3 py-2 text-xs text-[#171717] focus:outline-none focus:border-[#EA580C]"
              aria-label="เลือกวันที่"
            />
          </div>
          <select
            value={presetFilter}
            onChange={(e) => setPresetFilter(e.target.value as PresetId | 'all')}
            className="rounded-xl bg-[#FAFAF9] border border-[#E7E7E4] px-3 py-2 text-xs text-[#171717] focus:outline-none focus:border-[#EA580C]"
            aria-label="เลือกโหมด"
          >
            <option value="all">ทุกโหมด</option>
            {presets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-[#171717] border border-[#E7E7E4] hover:border-[#EA580C] hover:text-[#EA580C] text-xs font-semibold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <Download className="h-3.5 w-3.5" />
            ส่งออก CSV
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-[#FAFAF9] border border-dashed border-[#D4D4D8] py-10 px-4 text-center">
          <ClipboardList className="h-8 w-8 mx-auto text-[#A1A1AA] mb-2" strokeWidth={1.6} />
          <p className="text-sm font-semibold text-[#171717]">ยังไม่มีประวัติการแจ้งเตือน</p>
          <p className="text-xs text-[#71717A] mt-1">
            ระบบจะแสดงเฉพาะข้อมูลจริงจากบอร์ด ESP32 และฐานข้อมูล MySQL เท่านั้น
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[#E7E7E4]">
          <table className="w-full text-left border-collapse min-w-[620px]">
            <thead>
              <tr className="bg-[#F8F8F6] border-b border-[#E7E7E4] text-xs font-semibold text-[#52525B]">
                <th className="px-4 py-3">วัน – เวลา</th>
                <th className="px-4 py-3">ระดับสูงสุด</th>
                <th className="px-4 py-3">โหมด</th>
                <th className="px-4 py-3">ไฟล์เสียงที่ประกาศ</th>
                <th className="px-4 py-3 text-right">ประเภท</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((log) => (
                <tr key={log.id} className="border-b border-[#E7E7E4] last:border-b-0 hover:bg-[#FAFAF9]">
                  <td className="px-4 py-3 text-xs font-mono text-[#52525B] tabular-nums">
                    {formatThaiDateTime(log.timestamp)}
                  </td>
                  <td className="px-4 py-3 text-sm font-bold font-mono tabular-nums text-[#C2410C]">
                    {log.peakDb.toFixed(1)} dB
                    <span className="ml-1.5 text-[11px] font-normal text-[#71717A]">
                      / {log.thresholdDb} dB
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs font-medium text-[#171717]">
                    {log.presetName}
                  </td>
                  <td className="px-4 py-3">
                    <div className="text-xs font-medium text-[#171717]">{log.audioTitle}</div>
                    <div className="text-[11px] font-mono text-[#71717A]">{log.audioFilename}</div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <span
                      className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                        log.triggerType === 'auto'
                          ? 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
                          : 'bg-[#FFF7ED] text-[#C2410C] border-[#FED7AA]'
                      }`}
                    >
                      {log.triggerType === 'auto' ? 'อัตโนมัติ' : 'ทดสอบเอง'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
