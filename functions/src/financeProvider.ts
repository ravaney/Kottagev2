import { createHmac, timingSafeEqual } from 'node:crypto';

export interface ProviderWebhookAdapter {
  verify(body: Buffer, timestamp: string, signature: string, now: number): boolean;
}
export function signedProviderAdapter(secret: string): ProviderWebhookAdapter {
  return {
    verify(body, timestamp, signature, now) {
      if (secret.length < 32 || !/^\d{10}$/.test(timestamp) || !/^[a-f0-9]{64}$/i.test(signature)) return false;
      if (Math.abs(now - Number(timestamp) * 1000) > 300_000) return false;
      const expected = createHmac('sha256', secret).update(timestamp + '.').update(body).digest();
      return timingSafeEqual(expected, Buffer.from(signature, 'hex'));
    },
  };
}
