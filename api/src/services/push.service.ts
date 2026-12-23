import webpush from 'web-push';
import { prisma } from '../lib/prisma';
import { decrypt, encrypt } from '../lib/crypto';

// #1006: Web Push. A message goes through the browser maker's push service,
// encrypted for the device; the service sees neither its title nor its text.

/**
 * The push services of the browsers. A subscription names the address the
 * server posts to, so any other host is refused: it could be on this network.
 */
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/, /\.push\.apple\.com$/, /\.notify\.windows\.com$/];
const TIMEOUT_MS = 10_000;
const BODY_MAX = 300;

export function isPushEndpoint(endpoint: string): boolean {
  try {
    const url = new URL(endpoint);
    return url.protocol === 'https:' && url.port === '' && !url.username && !url.password
      && PUSH_HOSTS.some((host) => host.test(url.hostname));
  } catch {
    return false;
  }
}

export interface PushMessage {
  title: string;
  body: string;
  /** A path of the app, opened when the notification is touched. */
  url?: string;
}

/** The instance's VAPID keys, made once. */
async function keys(): Promise<{ publicKey: string; privateKey: string }> {
  const config = await prisma.systemConfig.findUnique({ where: { id: 'singleton' } });
  if (config?.vapidPublicKey && config.vapidPrivateKeyEnc) {
    return { publicKey: config.vapidPublicKey, privateKey: decrypt(config.vapidPrivateKeyEnc) };
  }
  const made = webpush.generateVAPIDKeys();
  const data = { vapidPublicKey: made.publicKey, vapidPrivateKeyEnc: encrypt(made.privateKey) };
  await prisma.systemConfig.upsert({ where: { id: 'singleton' }, create: { id: 'singleton' }, update: {} });
  // Written only if still empty: two first calls keep the same pair.
  await prisma.systemConfig.updateMany({ where: { id: 'singleton', vapidPublicKey: null }, data });
  return keys();
}

/** The sender's contact the push services ask for: the instance's address, when it is one they accept. */
const subject = () => (process.env.APP_URL?.startsWith('https://') ? process.env.APP_URL : 'mailto:admin@localhost');

export const pushService = {
  isAvailable: () => /^[0-9a-f]{64}$/i.test(process.env.CONFIG_ENCRYPTION_KEY ?? ''),

  async publicKey(): Promise<string> {
    return (await keys()).publicKey;
  },

  async subscribe(userId: string, sessionId: string, subscription: { endpoint: string; keys: { p256dh: string; auth: string } }): Promise<void> {
    const { endpoint, keys: { p256dh, auth } } = subscription;
    const data = { userId, sessionId, p256dh, auth };
    // A browser shared by two members belongs to whoever turned it on last.
    await prisma.pushSubscription.upsert({ where: { endpoint }, create: { endpoint, ...data }, update: data });
  },

  async unsubscribe(userId: string, endpoint: string): Promise<void> {
    await prisma.pushSubscription.deleteMany({ where: { userId, endpoint } });
  },

  /** Sends to every device of the member still signed in; returns how many took it. */
  async send(userId: string, message: PushMessage): Promise<number> {
    const devices = await prisma.pushSubscription.findMany({ where: { userId, session: { revokedAt: null } } });
    if (devices.length === 0) return 0;
    const vapid = await keys();
    const payload = JSON.stringify({ ...message, body: message.body.slice(0, BODY_MAX) });
    let sent = 0;
    await Promise.all(devices.map(async (device) => {
      if (!isPushEndpoint(device.endpoint)) return;
      try {
        await webpush.sendNotification(
          { endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } },
          payload,
          { vapidDetails: { subject: subject(), ...vapid }, timeout: TIMEOUT_MS },
        );
        sent += 1;
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        // Gone: the browser dropped the subscription.
        if (status === 404 || status === 410) await prisma.pushSubscription.deleteMany({ where: { id: device.id } });
        else console.error('[push] delivery failed:', status ?? (error as Error).message);
      }
    }));
    return sent;
  },
};
