export type WebhookEvent = {
  type: string;
  payload: Record<string, unknown>;
  receivedAt: string;
};

const MAX = 100;
const log: WebhookEvent[] = [];

export function recordWebhookEvent(type: string, payload: Record<string, unknown>) {
  log.unshift({ type, payload, receivedAt: new Date().toISOString() });
  if (log.length > MAX) log.length = MAX;
}

export function getWebhookLog(): WebhookEvent[] {
  return [...log];
}
