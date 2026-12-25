import type { AlertLogItem, AudioFileItem, PresetId } from '../types';

export interface UploadAudioResponse {
  id: string;
  filename: string;
  title: string;
  url: string;
  sizeBytes: number;
  format: 'mp3' | 'wav';
  boundPresetId: PresetId | 'all';
}

export async function apiUploadAudio(
  apiBaseUrl: string,
  file: File,
  title: string,
  boundPresetId: PresetId | 'all',
  filename: string
): Promise<UploadAudioResponse> {
  const form = new FormData();
  form.append('file', file, filename);
  form.append('title', title);
  form.append('boundPresetId', boundPresetId);

  const res = await fetch(`${apiBaseUrl.replace(/\/+$/, '')}/api/audio/upload`, {
    method: 'POST',
    body: form,
  });

  if (!res.ok) {
    let detail = `Upload failed (${res.status})`;
    try {
      const body = (await res.json()) as { error?: string };
      if (body?.error) detail = body.error;
    } catch {
      // ignore non-json error
    }
    throw new Error(detail);
  }
  return (await res.json()) as UploadAudioResponse;
}

export async function apiUpdateSettings(
  apiBaseUrl: string,
  payload: { thresholdDb?: number; armed?: boolean; activePresetId?: PresetId }
): Promise<void> {
  const res = await fetch(`${apiBaseUrl.replace(/\/+$/, '')}/api/settings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(`Settings update failed (${res.status})`);
  }
}

export async function apiDeleteAudio(apiBaseUrl: string, id: string): Promise<void> {
  const res = await fetch(`${apiBaseUrl.replace(/\/+$/, '')}/api/audio/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  if (!res.ok) {
    throw new Error(`Delete failed (${res.status})`);
  }
}

export async function apiFetchLogs(
  apiBaseUrl: string,
  params?: { from?: string; to?: string; presetId?: string }
): Promise<AlertLogItem[]> {
  const q = new URLSearchParams();
  if (params?.from) q.set('from', params.from);
  if (params?.to) q.set('to', params.to);
  if (params?.presetId && params.presetId !== 'all') q.set('presetId', params.presetId);
  const res = await fetch(`${apiBaseUrl.replace(/\/+$/, '')}/api/logs?${q.toString()}`);
  if (!res.ok) throw new Error(`Failed to fetch logs (${res.status})`);
  return (await res.json()) as AlertLogItem[];
}

export async function apiFetchAudioFiles(apiBaseUrl: string): Promise<AudioFileItem[]> {
  const res = await fetch(`${apiBaseUrl.replace(/\/+$/, '')}/api/audio`);
  if (!res.ok) throw new Error(`Failed to fetch audio files (${res.status})`);
  return (await res.json()) as AudioFileItem[];
}
