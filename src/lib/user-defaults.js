// Server-side defaults for a user document. Imported by API routes only.

const ADMIN_EMAILS = (process.env.NEXT_PUBLIC_ADMIN_EMAILS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

export function isAdminEmail(email) {
  return typeof email === 'string' && ADMIN_EMAILS.includes(email);
}

export const DEFAULT_PREFERENCES = {
  muted: false,
  preferredNotificationTime: '09:00',
  timezone: 'Asia/Kolkata',
  digestFrequency: 'per-episode',
  notifyFinales: true,
  quietHours: { enabled: false, start: '22:00', end: '08:00' },
};

// Fields written once, when a user document is first created.
export function newUserFields(now = new Date()) {
  return {
    preferences: DEFAULT_PREFERENCES,
    stats: { emailsSent: 0, lastNotifiedAt: null },
    createdAt: now,
  };
}
