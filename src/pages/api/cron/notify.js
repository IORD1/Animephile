import { randomUUID, timingSafeEqual } from 'crypto';
import { getCachedJikan, RESOLVE_ENDPOINTS } from '@/lib/jikan-cache';
import { sendEmail } from '@/lib/email';
import { episodeNotificationEmail } from '@/lib/email-templates';
import {
  getSubscriptions,
  getUsers,
  getNotifications,
} from '@/lib/db/collections';
import { readUid, noStore } from '@/lib/api-utils';

// The function is cut off at 60 s (vercel.json). Stop starting new emails
// before that so the run always ends with consistent state and a response.
const RUN_BUDGET_MS = 50000;

function safeEqual(a, b) {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

async function authorize(req) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = req.headers.authorization;
  if (cronSecret && typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    if (safeEqual(authHeader.slice(7), cronSecret)) {
      return { ok: true, source: 'cron' };
    }
  }

  const firebaseUid = readUid(req.body?.firebaseUid);
  if (firebaseUid) {
    const users = await getUsers();
    const user = await users.findOne({ firebaseUid }, { projection: { isAdmin: 1 } });
    if (user?.isAdmin === true) {
      return { ok: true, source: 'admin' };
    }
  }

  return { ok: false };
}

function todayUtcDateString() {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default async function handler(req, res) {
  const startedAt = Date.now();
  noStore(res);

  if (req.method !== 'POST' && req.method !== 'GET') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ message: 'Method not allowed' });
  }

  try {
    const auth = await authorize(req);
    if (!auth.ok) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    const cronRunId = randomUUID();
    const todayKey = todayUtcDateString();
    const summary = { matched: 0, sent: 0, failed: 0, skipped: 0, cronRunId, todayKey, source: auth.source };

    // Emails are only ever built from a schedule fetched recently. If Jikan
    // cannot be reached, the run fails loudly instead of mailing people about
    // whatever happened to be cached.
    let schedule;
    try {
      schedule = await getCachedJikan(RESOLVE_ENDPOINTS.today(), { requireFresh: true });
    } catch (err) {
      if (err?.name !== 'JikanError') throw err;
      console.error('cron notify: schedule could not be refreshed, nothing sent:', err.message);
      return res.status(503).json({
        ...summary,
        message: "Today's schedule could not be refreshed from Jikan, so no emails were sent. Try again in a few minutes.",
      });
    }

    const itemByMalId = new Map(
      (schedule.data || [])
        .filter((s) => typeof s.mal_id === 'number')
        .map((s) => [s.mal_id, s])
    );
    const todayMalIds = Array.from(itemByMalId.keys());

    if (todayMalIds.length === 0) {
      return res.status(200).json(summary);
    }

    const subscriptions = await getSubscriptions();
    const matches = await subscriptions
      .aggregate([
        { $match: { malId: { $in: todayMalIds }, lastNotifiedEpisodeKey: { $ne: todayKey } } },
        {
          $lookup: {
            from: 'users',
            localField: 'userId',
            foreignField: '_id',
            as: 'user',
          },
        },
        { $unwind: '$user' },
        { $match: { 'user.preferences.muted': { $ne: true } } },
      ])
      .toArray();
    summary.matched = matches.length;

    const notifications = await getNotifications();
    const users = await getUsers();
    const now = new Date();

    // TODO(future): honor preferences.preferredNotificationTime once on Pro plan
    //   with hourly cron. Daily cron fires once and can't gate per user-local time.
    // TODO(future): honor preferences.digestFrequency 'daily' / 'weekly' aggregation.
    //   For now everything is treated as 'per-episode'.

    // The inbox record is bookkeeping: failing to write it must never change
    // whether the subscriber counts as notified.
    async function record(m, fields) {
      try {
        await notifications.insertOne({
          userId: m.userId,
          malId: m.malId,
          episodeId: null,
          email: typeof m.user.email === 'string' ? m.user.email : '',
          sentAt: now,
          cronRunId,
          type: 'episode',
          animeTitle: m.animeTitle,
          readAt: null,
          ...fields,
        });
      } catch (err) {
        console.error(`cron notify: could not record notification for subscription ${m._id}:`, err.message);
      }
    }

    for (let i = 0; i < matches.length; i += 1) {
      if (Date.now() - startedAt > RUN_BUDGET_MS) {
        summary.skipped += matches.length - i;
        console.error(`cron notify: out of time, ${matches.length - i} subscriptions left for the next run`);
        break;
      }

      const m = matches[i];
      try {
        // Claim the subscription for today before sending, so two overlapping
        // runs (the schedule plus a manual trigger) cannot both email it.
        const claim = await subscriptions.updateOne(
          { _id: m._id, lastNotifiedEpisodeKey: { $ne: todayKey } },
          { $set: { lastNotifiedEpisodeKey: todayKey, lastNotifiedAt: now } }
        );
        if (claim.modifiedCount === 0) {
          summary.skipped += 1;
          continue;
        }

        const { subject, text, html } = episodeNotificationEmail({
          animeTitle: m.animeTitle,
          item: itemByMalId.get(m.malId),
        });

        let sendError = null;
        try {
          await sendEmail({ to: m.user.email, subject, text, html });
        } catch (err) {
          sendError = err;
        }

        if (sendError) {
          // Nothing went out: release the claim so the next run tries again.
          await subscriptions.updateOne(
            { _id: m._id, lastNotifiedEpisodeKey: todayKey },
            {
              $set: {
                lastNotifiedEpisodeKey: m.lastNotifiedEpisodeKey ?? null,
                lastNotifiedAt: m.lastNotifiedAt ?? null,
              },
            }
          );
          await record(m, {
            subject,
            status: 'failed',
            error: sendError.message || String(sendError),
            bodyHtml: null,
            bodyText: null,
          });
          summary.failed += 1;
          continue;
        }

        await record(m, { subject, status: 'sent', error: null, bodyHtml: html, bodyText: text });
        await users
          .updateOne(
            { _id: m.userId },
            { $inc: { 'stats.emailsSent': 1 }, $set: { 'stats.lastNotifiedAt': now } }
          )
          .catch((err) => console.error(`cron notify: could not update stats for user ${m.userId}:`, err.message));
        summary.sent += 1;
      } catch (err) {
        console.error(`cron notify: subscription ${m._id} failed:`, err);
        summary.failed += 1;
      }
    }

    return res.status(200).json(summary);
  } catch (err) {
    console.error('cron notify failed:', err);
    return res.status(500).json({ message: 'Cron run failed' });
  }
}
