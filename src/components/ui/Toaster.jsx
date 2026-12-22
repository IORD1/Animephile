import { useToasts, dismissToast } from '@/lib/toast';

// Renders the app-wide toast stack (see lib/toast.js). Mounted once in _app.
export default function Toaster() {
  const toasts = useToasts();
  return (
    <div className="toaster" role="status" aria-live="polite">
      {toasts.map((t) => (
        <button
          key={t.id}
          type="button"
          className={`toast${t.tone === 'red' ? ' toast-red' : ''}`}
          onClick={() => dismissToast(t.id)}
          title="Dismiss"
        >
          {t.message}
        </button>
      ))}
    </div>
  );
}
