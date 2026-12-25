import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import type { ToastMessage } from '../types';

interface ToastStackProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export function ToastStack({ toasts, onDismiss }: ToastStackProps) {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 w-[calc(100vw-2rem)] max-w-sm pointer-events-none">
      {toasts.map((toast) => {
        const style =
          toast.type === 'success'
            ? { border: 'border-[#A7F3D0]', icon: <CheckCircle2 className="h-4.5 w-4.5 text-[#059669] shrink-0 mt-0.5" /> }
            : toast.type === 'warning'
              ? { border: 'border-[#FED7AA]', icon: <AlertTriangle className="h-4.5 w-4.5 text-[#EA580C] shrink-0 mt-0.5" /> }
              : toast.type === 'error'
                ? { border: 'border-[#FECACA]', icon: <XCircle className="h-4.5 w-4.5 text-[#DC2626] shrink-0 mt-0.5" /> }
                : { border: 'border-[#E7E7E4]', icon: <Info className="h-4.5 w-4.5 text-[#52525B] shrink-0 mt-0.5" /> };

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto animate-toast-pop bg-white border ${style.border} rounded-xl px-4 py-3 flex items-start gap-2.5 shadow-lg`}
          >
            {style.icon}
            <div className="flex-1 min-w-0">
              <div className="text-sm font-semibold text-[#171717]">{toast.title}</div>
              {toast.detail && (
                <div className="text-xs text-[#71717A] mt-0.5 break-words">{toast.detail}</div>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="text-[#A1A1AA] hover:text-[#171717] cursor-pointer"
              aria-label="ปิด"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
