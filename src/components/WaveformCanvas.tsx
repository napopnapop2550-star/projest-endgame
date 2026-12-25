import { useEffect, useRef } from 'react';

interface WaveformCanvasProps {
  samples: number[];
  thresholdDb: number;
  armed: boolean;
  isOnline: boolean;
  isBroadcasting: boolean;
}

const MIN_DB = 30;
const MAX_DB = 100;

export function WaveformCanvas({
  samples,
  thresholdDb,
  armed,
  isOnline,
  isBroadcasting,
}: WaveformCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = canvas.parentElement?.clientWidth || 400;
    const height = canvas.parentElement?.clientHeight || 220;
    canvas.width = Math.max(1, Math.floor(width * dpr));
    canvas.height = Math.max(1, Math.floor(height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const padLeft = 40;
    const padRight = 16;
    const padTop = 20;
    const padBottom = 24;
    const plotW = Math.max(1, width - padLeft - padRight);

    const dbToY = (db: number) => {
      const clamped = Math.max(MIN_DB, Math.min(MAX_DB, db));
      const ratio = (clamped - MIN_DB) / (MAX_DB - MIN_DB);
      return height - padBottom - ratio * (height - padTop - padBottom);
    };

    ctx.clearRect(0, 0, width, height);

    // Subtle horizontal grid
    const gridLevels = [40, 50, 60, 70, 80, 90];
    ctx.font = '500 11px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';

    for (const lvl of gridLevels) {
      const y = dbToY(lvl);
      ctx.strokeStyle = '#ECECE9';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padLeft, y);
      ctx.lineTo(width - padRight, y);
      ctx.stroke();

      ctx.fillStyle = '#71717A';
      ctx.fillText(`${lvl}`, padLeft - 8, y);
    }

    // Soft orange tint above threshold
    const thY = dbToY(thresholdDb);
    ctx.fillStyle = 'rgba(234, 88, 12, 0.06)';
    ctx.fillRect(padLeft, padTop, plotW, Math.max(0, thY - padTop));

    // Dashed threshold line
    ctx.save();
    ctx.setLineDash([6, 5]);
    ctx.strokeStyle = '#EA580C';
    ctx.lineWidth = 1.75;
    ctx.beginPath();
    ctx.moveTo(padLeft, thY);
    ctx.lineTo(width - padRight, thY);
    ctx.stroke();
    ctx.restore();

    // Threshold pill
    const thLabel = `เกณฑ์ ${thresholdDb} dB`;
    ctx.font = '600 11px "Anuphan", sans-serif';
    const labelW = ctx.measureText(thLabel).width + 16;
    const pillX = width - padRight - labelW;
    const pillY = Math.max(padTop + 2, thY - 24);
    ctx.fillStyle = '#FFF7ED';
    ctx.beginPath();
    ctx.roundRect(pillX, pillY, labelW, 20, 6);
    ctx.fill();
    ctx.strokeStyle = '#FED7AA';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#C2410C';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(thLabel, pillX + 8, pillY + 10);

    // Real waveform only
    if (!isOnline || samples.length === 0) {
      ctx.fillStyle = '#71717A';
      ctx.font = '500 13px "Anuphan", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        'กราฟจะเริ่มแสดงเมื่อได้รับข้อมูลเสียงจริงจากบอร์ด ESP32',
        padLeft + plotW / 2,
        padTop + (height - padTop - padBottom) / 2
      );
      return;
    }

    const latest = samples[samples.length - 1];
    let strokeColor = '#EA580C';
    let fillTop = 'rgba(234, 88, 12, 0.2)';
    if (!armed) {
      strokeColor = '#71717A';
      fillTop = 'rgba(113, 113, 122, 0.14)';
    } else if (isBroadcasting || latest >= thresholdDb) {
      strokeColor = '#DC2626';
      fillTop = 'rgba(220, 38, 38, 0.2)';
    } else if (latest >= thresholdDb - 5) {
      strokeColor = '#D97706';
      fillTop = 'rgba(217, 119, 6, 0.18)';
    }

    const stepX = samples.length > 1 ? plotW / (samples.length - 1) : plotW;
    ctx.beginPath();
    samples.forEach((val, idx) => {
      const x = samples.length > 1 ? padLeft + idx * stepX : padLeft + plotW;
      const y = dbToY(val);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 2.5;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();

    if (samples.length > 1) {
      ctx.lineTo(padLeft + plotW, height - padBottom);
      ctx.lineTo(padLeft, height - padBottom);
      ctx.closePath();
      const grad = ctx.createLinearGradient(0, padTop, 0, height - padBottom);
      grad.addColorStop(0, fillTop);
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = grad;
      ctx.fill();
    }

    const lastX = padLeft + plotW;
    const lastY = dbToY(latest);
    ctx.beginPath();
    ctx.arc(lastX, lastY, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = strokeColor;
    ctx.stroke();
  }, [samples, thresholdDb, armed, isOnline, isBroadcasting]);

  return (
    <div className="relative h-[220px] sm:h-[250px] w-full rounded-xl bg-[#FAFAF9] border border-[#E7E7E4] overflow-hidden">
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}
