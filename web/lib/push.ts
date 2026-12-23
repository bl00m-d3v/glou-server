// #1006: Web Push of this device. The service worker is registered by the PWA build.
import { client } from '@/lib/api';

export const pushSupported = () =>
  typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

async function registration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration();
  if (!existing) throw new Error('PUSH_UNAVAILABLE');
  return navigator.serviceWorker.ready;
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  return (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription() ?? null;
}

/** The server's VAPID key, base64url, as the bytes the browser asks for. */
export function keyBytes(key: string): Uint8Array<ArrayBuffer> {
  const binary = atob(key.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (key.length % 4)) % 4));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

export async function subscribeDevice(): Promise<void> {
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('PUSH_DENIED');
  const worker = await registration();
  const { data } = await client.get<{ publicKey: string }>('/user/push/key');
  const subscription = await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(data.publicKey) });
  await client.post('/user/push/subscriptions', subscription.toJSON());
}

export async function unsubscribeDevice(): Promise<void> {
  const subscription = await currentSubscription();
  if (!subscription) return;
  await client.post('/user/push/unsubscribe', { endpoint: subscription.endpoint });
  await subscription.unsubscribe();
}
