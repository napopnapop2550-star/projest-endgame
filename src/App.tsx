import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_CONNECTION_CONFIG,
  EMPTY_TELEMETRY,
  INITIAL_PRESETS,
} from './data/seed';
import type {
  AcousticStatus,
  AlertLogItem,
  AudioFileItem,
  ConnectionConfig,
  DeviceTelemetry,
  MqttStatus,
  PresetId,
  SituationPreset,
  SyncProgressState,
  ToastMessage,
} from './types';
import { SoundAlertMqttService } from './services/mqttService';
import {
  apiDeleteAudio,
  apiFetchAudioFiles,
  apiFetchLogs,
  apiUpdateSettings,
  apiUploadAudio,
} from './services/apiService';
import { sanitizeFilename } from './utils/format';
import { TopTelemetryBar } from './components/TopTelemetryBar';
import { LiveAcousticMonitor } from './components/LiveAcousticMonitor';
import { AudioSdManager } from './components/AudioSdManager';
import { AlertEventLogs } from './components/AlertEventLogs';
import { ConnectionModal } from './components/ConnectionModal';
import { ToastStack } from './components/ToastStack';

export function App() {
  const [config, setConfig] = useState<ConnectionConfig>(() => {
    try {
      const saved = localStorage.getItem('soundalert_config_v3');
      if (saved) {
        return {
          ...DEFAULT_CONNECTION_CONFIG,
          ...(JSON.parse(saved) as Partial<ConnectionConfig>),
        };
      }
    } catch {
      // ignore
    }
    return DEFAULT_CONNECTION_CONFIG;
  });

  const [mqttStatus, setMqttStatus] = useState<MqttStatus>('unconfigured');
  const [armed, setArmed] = useState(true);
  const [isBroadcasting, setIsBroadcasting] = useState(false);
  const [presets, setPresets] = useState<SituationPreset[]>(INITIAL_PRESETS);
  const [activePresetId, setActivePresetId] = useState<PresetId>('library');
  const [savedThresholdDb, setSavedThresholdDb] = useState(60);
  const [draftThresholdDb, setDraftThresholdDb] = useState(60);
  const [telemetry, setTelemetry] = useState<DeviceTelemetry>(EMPTY_TELEMETRY);
  const [samples, setSamples] = useState<number[]>([]);
  const [audioFiles, setAudioFiles] = useState<AudioFileItem[]>([]);
  const [alertLogs, setAlertLogs] = useState<AlertLogItem[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const [syncState, setSyncState] = useState<SyncProgressState>({
    stage: 'idle',
    progress: 0,
    filename: '',
    title: '',
    message: '',
  });

  const mqttRef = useRef<SoundAlertMqttService>(new SoundAlertMqttService());
  const thresholdRef = useRef(savedThresholdDb);
  const activePresetRef = useRef(activePresetId);
  const presetsRef = useRef(presets);

  useEffect(() => {
    thresholdRef.current = savedThresholdDb;
  }, [savedThresholdDb]);

  useEffect(() => {
    activePresetRef.current = activePresetId;
  }, [activePresetId]);

  useEffect(() => {
    presetsRef.current = presets;
  }, [presets]);

  const pushToast = useCallback(
    (type: ToastMessage['type'], title: string, detail?: string) => {
      const id = `${Date.now()}-${Math.random().toString(16).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, title, detail }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  // Fetch real audio files & logs from Backend API when configured
  useEffect(() => {
    const base = config.apiBaseUrl.trim();
    if (!base) {
      setAudioFiles([]);
      setAlertLogs([]);
      return;
    }

    let cancelled = false;
    apiFetchAudioFiles(base)
      .then((rows) => {
        if (!cancelled && Array.isArray(rows)) setAudioFiles(rows);
      })
      .catch(() => {
        if (!cancelled) {
          pushToast('warning', 'ยังเชื่อมต่อเซิร์ฟเวอร์ไฟล์เสียงไม่ได้', 'ตรวจสอบลิงก์ Backend API ในหน้าตั้งค่า');
        }
      });

    apiFetchLogs(base)
      .then((rows) => {
        if (!cancelled && Array.isArray(rows)) setAlertLogs(rows);
      })
      .catch(() => undefined);
    fetch(`${base.replace(/\/+$/, '')}/api/settings`)
      .then((r) => r.json())
      .then((s) => {
        if (cancelled) return;
        if (typeof s.armed === 'boolean') setArmed(s.armed);
        if (s.activePresetId) setActivePresetId(s.activePresetId);
        if (typeof s.thresholdDb === 'number') {
          setSavedThresholdDb(s.thresholdDb);
          setDraftThresholdDb(s.thresholdDb);
        }
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [config.apiBaseUrl, pushToast]);



  // Connect to HiveMQ Cloud MQTT (Live data only — no simulation)
  useEffect(() => {
    const mqtt = mqttRef.current;
    mqtt.connect(config, {
      onStatusChange: (st) => {
        setMqttStatus(st);
        if (st !== 'connected') {
          setTelemetry((prev) => ({ ...prev, esp32Online: false }));
        }
      },
      onTelemetry: (payload) => {
        const rawDb =
          typeof payload.db === 'number'
            ? payload.db
            : typeof payload.decibel === 'number'
              ? payload.decibel
              : typeof payload.sound_db === 'number'
                ? payload.sound_db
                : typeof payload.value === 'number'
                  ? payload.value
                  : null;
        const db = rawDb;
        const rssi = typeof payload.rssi === 'number' ? payload.rssi : null;
        const uptime = typeof payload.uptime === 'number' ? payload.uptime : null;
        const ip = typeof payload.ip === 'string' ? payload.ip : null;
        const sdUsed = typeof payload.sd_used_mb === 'number' ? payload.sd_used_mb : null;
        const sdTotal = typeof payload.sd_total_mb === 'number' ? payload.sd_total_mb : null;
        const sdFiles = typeof payload.sd_files === 'number' ? payload.sd_files : null;

        if (db !== null) {
          setSamples((prev) => [...prev.slice(-89), db]);
        }

        setTelemetry((prev) => {
          const totalMb = sdTotal ?? prev.sdCard.totalMb;
          const usedMb = sdUsed ?? prev.sdCard.usedMb;
          return {
            esp32Online: true,
            lastHeartbeat: new Date().toISOString(),
            currentDb: db ?? prev.currentDb,
            peakDb:
              db !== null
                ? prev.peakDb === null
                  ? db
                  : Math.max(prev.peakDb, db)
                : prev.peakDb,
            rssiDbm: rssi ?? prev.rssiDbm,
            uptimeSec: uptime ?? prev.uptimeSec,
            firmwareVersion:
              typeof payload.fw === 'string' ? payload.fw : prev.firmwareVersion,
            ipAddress: ip ?? prev.ipAddress,
            sdCard: {
              totalMb,
              usedMb,
              freeMb:
                totalMb !== null && usedMb !== null
                  ? Math.max(0, totalMb - usedMb)
                  : prev.sdCard.freeMb,
              fileCount: sdFiles ?? prev.sdCard.fileCount,
            },
          };
        });
      },
      onSdStatus: (payload) => {
        const status = String(payload.status ?? '');
        const filename = String(payload.filename ?? '');
        const progress = typeof payload.progress === 'number' ? payload.progress : 0;
        if (status === 'downloading') {
          setSyncState((prev) => ({
            ...prev,
            stage: 'downloading',
            filename: filename || prev.filename,
            progress: Math.max(35, progress),
            message: 'บอร์ด ESP32 กำลังโหลดไฟล์ผ่าน Wi-Fi...',
          }));
        } else if (status === 'writing_sd') {
          setSyncState((prev) => ({
            ...prev,
            stage: 'writing_sd',
            filename: filename || prev.filename,
            progress: Math.max(70, progress),
            message: 'กำลังเขียนไฟล์ลงเมมโมรี่ SD Card...',
          }));
        } else if (status === 'ready') {
          setSyncState((prev) => ({
            ...prev,
            stage: 'ready',
            filename: filename || prev.filename,
            progress: 100,
            message: 'บันทึกสำเร็จ พร้อมใช้งานแล้ว!',
          }));
          setAudioFiles((prev) =>
            prev.map((f) =>
              f.filename === filename
                ? { ...f, status: 'synced', syncedAt: new Date().toISOString() }
                : f
            )
          );
          pushToast('success', 'บันทึกไฟล์ลง SD Card เรียบร้อยแล้ว!', filename);
        } else if (status === 'error') {
          setSyncState((prev) => ({
            ...prev,
            stage: 'error',
            filename: filename || prev.filename,
            progress: 0,
            message: String(payload.error ?? 'เขียนไฟล์ไม่สำเร็จ'),
          }));
          pushToast('error', 'ส่งไฟล์ลง SD Card ไม่สำเร็จ', String(payload.error ?? filename));
        }
      },
      onAlertEvent: (payload) => {
        const peakDb = typeof payload.peak_db === 'number' ? payload.peak_db : 0;
        const filename = String(payload.filename ?? '');
        const presetId = (payload.preset_id as PresetId) || activePresetRef.current;
        const presetName = presetsRef.current.find((p) => p.id === presetId)?.name ?? presetId;
        setIsBroadcasting(true);
        window.setTimeout(() => setIsBroadcasting(false), 3000);
        setAlertLogs((prev) => [
          {
            id: `log-${Date.now()}`,
            timestamp: new Date().toISOString(),
            peakDb,
            thresholdDb: thresholdRef.current,
            presetId,
            presetName,
            audioFilename: filename,
            audioTitle: String(payload.title ?? filename),
            triggerType: 'auto',
          },
          ...prev,
        ]);
      },
    });

    return () => mqtt.disconnect();
  }, [config, pushToast]);

  const acousticStatus: AcousticStatus = useMemo(() => {
    if (!telemetry.esp32Online || telemetry.currentDb === null) return 'offline';
    if (!armed) return 'standby';
    if (isBroadcasting) return 'broadcasting';
    if (telemetry.currentDb >= savedThresholdDb) return 'alert';
    if (telemetry.currentDb >= savedThresholdDb - 5) return 'warning';
    return 'normal';
  }, [telemetry.esp32Online, telemetry.currentDb, armed, isBroadcasting, savedThresholdDb]);

  const requireMqtt = () => {
    if (mqttStatus !== 'connected') {
      pushToast(
        'warning',
        'ยังไม่ได้เชื่อมต่อ HiveMQ MQTT',
        'กดปุ่ม "ตั้งค่า" มุมขวาบนเพื่อเชื่อมต่อบอร์ด ESP32 ก่อนนะครับ'
      );
      return false;
    }
    return true;
  };

  const handleToggleArmed = () => {
    const next = !armed;
    setArmed(next);
    const sent = mqttRef.current.publishControl({ action: 'config', armed: next });
    if (config.apiBaseUrl.trim()) {
      apiUpdateSettings(config.apiBaseUrl, { armed: next }).catch(() => undefined);
    }
    pushToast(
      sent ? 'success' : 'info',
      next ? 'เปิดระบบเสียงเตือนแล้ว' : 'พักระบบเสียงเตือนแล้ว',
      sent ? 'ส่งคำสั่งไปที่บอร์ด ESP32 เรียบร้อย' : 'ยังไม่เชื่อมต่อ MQTT จึงจำค่าไว้เฉพาะหน้านี้ก่อน'
    );
  };

  const handleSaveThreshold = () => {
    setSavedThresholdDb(draftThresholdDb);
    setPresets((prev) =>
      prev.map((p) => (p.id === activePresetId ? { ...p, thresholdDb: draftThresholdDb } : p))
    );
    const sent = mqttRef.current.publishControl({
      action: 'config',
      threshold_db: draftThresholdDb,
      preset_id: activePresetId,
    });
    if (config.apiBaseUrl.trim()) {
      apiUpdateSettings(config.apiBaseUrl, {
        thresholdDb: draftThresholdDb,
        activePresetId,
      }).catch(() => undefined);
    }
    if (sent) {
      pushToast('success', `ส่งเกณฑ์ ${draftThresholdDb} dB ไปที่บอร์ด ESP32 แล้ว!`);
    } else {
      pushToast(
        'warning',
        `บันทึกค่า ${draftThresholdDb} dB บนหน้าเว็บแล้ว`,
        'แต่ยังไม่ได้ส่งให้ ESP32 เพราะยังไม่ได้เชื่อม HiveMQ MQTT'
      );
    }
  };

  const handleSelectPreset = (preset: SituationPreset) => {
    setActivePresetId(preset.id);
    setDraftThresholdDb(preset.thresholdDb);
    setSavedThresholdDb(preset.thresholdDb);
    const sent = mqttRef.current.publishControl({
      action: 'config',
      preset_id: preset.id,
      threshold_db: preset.thresholdDb,
      audio_file_id: preset.audioFileId,
    });
    if (config.apiBaseUrl.trim()) {
      apiUpdateSettings(config.apiBaseUrl, {
        activePresetId: preset.id,
        thresholdDb: preset.thresholdDb,
      }).catch(() => undefined);
    }
    pushToast(
      sent ? 'success' : 'info',
      `เลือกโหมด${preset.name} (${preset.thresholdDb} dB)`,
      sent ? 'อัปเดตไปที่บอร์ด ESP32 แล้ว' : 'กดตั้งค่าเพื่อเชื่อมบอร์ด ESP32 จริง'
    );
  };

  const handleManualBroadcast = (audioFileId?: string) => {
    if (!requireMqtt()) return;
    const file =
      audioFiles.find((f) => f.id === audioFileId) ||
      audioFiles.find((f) => f.isPrimary) ||
      audioFiles[0];
    if (!file) {
      pushToast('warning', 'ยังไม่มีไฟล์เสียง', 'กรุณาอัปโหลดไฟล์เสียงลง SD Card ก่อนนะครับ');
      return;
    }

    setIsBroadcasting(true);
    mqttRef.current.publishControl({
      action: 'play',
      filename: file.filename,
      source: 'manual_test',
    });
    pushToast('success', `ส่งคำสั่งเปิดเสียง: ${file.title}`);
    window.setTimeout(() => setIsBroadcasting(false), 3000);
  };

  const handleUploadAndSync = async (
    file: File,
    title: string,
    boundPresetId: PresetId | 'all'
  ) => {
    const base = config.apiBaseUrl.trim();
    if (!base) {
      pushToast(
        'warning',
        'ยังไม่ได้ตั้งค่าเซิร์ฟเวอร์อัปโหลด',
        'กดปุ่ม "ตั้งค่า" แล้วใส่ลิงก์ Backend API ก่อนอัปโหลดไฟล์จริงนะครับ'
      );
      setSettingsOpen(true);
      return;
    }

    const cleanName = sanitizeFilename(file.name);
    const localObjectUrl = URL.createObjectURL(file);

    try {
      setSyncState({
        stage: 'uploading',
        progress: 25,
        filename: cleanName,
        title,
        message: 'กำลังอัปโหลดไฟล์ไปที่เซิร์ฟเวอร์...',
      });
      const uploaded = await apiUploadAudio(base, file, title, boundPresetId, cleanName);

      setSyncState({
        stage: 'mqtt_sent',
        progress: 50,
        filename: uploaded.filename,
        title: uploaded.title,
        message: 'กำลังส่งคำสั่งให้บอร์ด ESP32...',
      });

      const published = mqttRef.current.publish('sd_sync', {
        action: 'download',
        id: uploaded.id,
        filename: uploaded.filename,
        title: uploaded.title,
        url: uploaded.url,
        preset_id: uploaded.boundPresetId,
      });

      const newItem: AudioFileItem = {
        id: uploaded.id,
        title: uploaded.title,
        filename: uploaded.filename,
        sizeBytes: uploaded.sizeBytes,
        durationSec: 0,
        format: uploaded.format,
        boundPresetId: uploaded.boundPresetId,
        status: 'pending',
        url: uploaded.url,
        localObjectUrl,
        syncedAt: new Date().toISOString(),
      };
      setAudioFiles((prev) => [newItem, ...prev]);

      if (published) {
        pushToast('info', 'อัปโหลดสำเร็จ! กำลังรอ ESP32 บันทึกลง SD Card', uploaded.filename);
      } else {
        pushToast(
          'warning',
          'อัปโหลดขึ้นเซิร์ฟเวอร์แล้ว',
          'แต่ยังไม่ได้ส่งคำสั่งให้ ESP32 เพราะยังไม่ได้เชื่อม MQTT'
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'อัปโหลดไม่สำเร็จ';
      setSyncState({ stage: 'error', progress: 0, filename: cleanName, title, message: msg });
      pushToast('error', 'อัปโหลดไฟล์เสียงไม่สำเร็จ', msg);
    }
  };

  const handleSetPrimary = (fileId: string) => {
    const target = audioFiles.find((f) => f.id === fileId);
    setAudioFiles((prev) =>
      prev.map((f) => ({
        ...f,
        isPrimary: f.id === fileId,
        status: f.id === fileId ? 'active' : f.status === 'active' ? 'synced' : f.status,
      }))
    );
    if (target) pushToast('success', 'ตั้งเป็นเสียงเตือนหลักแล้ว', target.title);
  };

  const handleResyncFile = (file: AudioFileItem) => {
    if (!requireMqtt()) return;
    mqttRef.current.publish('sd_sync', {
      action: 'download',
      id: file.id,
      filename: file.filename,
      title: file.title,
      url: file.url,
    });
    setSyncState({
      stage: 'mqtt_sent',
      progress: 45,
      filename: file.filename,
      title: file.title,
      message: 'ส่งคำสั่งให้บอร์ดโหลดไฟล์ใหม่อีกครั้งแล้ว',
    });
    pushToast('info', 'ส่งคำสั่งให้ ESP32 โหลดไฟล์ใหม่แล้ว', file.filename);
  };

  const handleDeleteFile = (file: AudioFileItem) => {
    if (file.localObjectUrl) URL.revokeObjectURL(file.localObjectUrl);
    setAudioFiles((prev) => prev.filter((f) => f.id !== file.id));
    if (config.apiBaseUrl.trim()) {
      apiDeleteAudio(config.apiBaseUrl, file.id).catch(() => undefined);
    }
    mqttRef.current.publishControl({ action: 'delete_sd', filename: file.filename });
    pushToast('warning', 'ลบไฟล์เสียงออกแล้ว', file.filename);
  };

  const handleSaveConfig = (next: ConnectionConfig) => {
    setConfig(next);
    try {
      localStorage.setItem('soundalert_config_v3', JSON.stringify(next));
    } catch {
      // ignore
    }
    pushToast('success', 'บันทึกการตั้งค่าแล้ว กำลังเชื่อมต่อ...');
  };

  return (
    <div className="min-h-screen flex flex-col">
      <TopTelemetryBar
        mqttStatus={mqttStatus}
        telemetry={telemetry}
        armed={armed}
        onToggleArmed={handleToggleArmed}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <main className="flex-1 mx-auto w-full max-w-[1280px] px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        <LiveAcousticMonitor
          telemetry={telemetry}
          samples={samples}
          status={acousticStatus}
          isBroadcasting={isBroadcasting}
          armed={armed}
          savedThresholdDb={savedThresholdDb}
          draftThresholdDb={draftThresholdDb}
          presets={presets}
          activePresetId={activePresetId}
          audioFiles={audioFiles}
          onDraftThresholdChange={setDraftThresholdDb}
          onSaveThreshold={handleSaveThreshold}
          onSelectPreset={handleSelectPreset}
          onManualBroadcast={handleManualBroadcast}
          onResetPeak={() => {
            setTelemetry((prev) => ({ ...prev, peakDb: prev.currentDb }));
            pushToast('info', 'ล้างค่าสูงสุดแล้ว');
          }}
          onOpenSettings={() => setSettingsOpen(true)}
        />

        <AudioSdManager
          audioFiles={audioFiles}
          presets={presets}
          syncState={syncState}
          hasBackendUrl={Boolean(config.apiBaseUrl.trim())}
          onUploadAndSync={handleUploadAndSync}
          onSetPrimary={handleSetPrimary}
          onPlayOnEsp32={(file) => handleManualBroadcast(file.id)}
          onResyncFile={handleResyncFile}
          onDeleteFile={handleDeleteFile}
          onOpenSettings={() => setSettingsOpen(true)}
        />

        <AlertEventLogs logs={alertLogs} presets={presets} />
      </main>

      <footer className="py-5 px-4 sm:px-6 text-center text-xs text-[#71717A] border-t border-[#E7E7E4] bg-white">
        SoundAlert · แสดงเฉพาะข้อมูลจริงจาก ESP32, HiveMQ Cloud MQTT และเซิร์ฟเวอร์ของคุณเท่านั้น
      </footer>

      <ConnectionModal
        open={settingsOpen}
        config={config}
        onClose={() => setSettingsOpen(false)}
        onSave={handleSaveConfig}
      />

      <ToastStack
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}

export default App;
