import { afterEach, expect, it, vi } from 'vitest';
import handler from '../api/feedback.js';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

async function submit(body) {
  vi.stubEnv('DISCORD_WEBHOOK_URL', 'https://example.invalid/feedback');
  const webhook = vi.fn().mockResolvedValue({ ok: true });
  vi.stubGlobal('fetch', webhook);
  const response = { status: vi.fn().mockReturnThis(), json: vi.fn() };
  await handler({ method: 'POST', headers: {}, body }, response);
  return { webhook, status: response.status.mock.calls[0][0] };
}

it('keeps feedback anonymous when no reply address is supplied', async () => {
  const { webhook, status } = await submit({ feedback: 'Thanks!' });
  expect(status).toBe(200);
  const [embed] = JSON.parse(webhook.mock.calls[0][1].body).embeds;
  expect(embed.fields).toContainEqual(expect.objectContaining({ value: 'Anonymous' }));
  expect(embed.fields.some(field => field.name === 'Reply email')).toBe(false);
});

it('includes the optional email alongside the full feedback', async () => {
  const feedback = 'a'.repeat(2000);
  const { webhook, status } = await submit({ feedback, email: ' student@example.com ' });
  expect(status).toBe(200);
  const [embed] = JSON.parse(webhook.mock.calls[0][1].body).embeds;
  expect(embed.description).toBe(feedback);
  expect(embed.fields).toContainEqual({ name: 'Reply email', value: '`student@example.com`' });
});

it('rejects malformed reply addresses before sending', async () => {
  const { webhook, status } = await submit({ feedback: 'Hi', email: 'invalid' });
  expect(status).toBe(400);
  expect(webhook).not.toHaveBeenCalled();
});
