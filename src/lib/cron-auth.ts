import crypto from 'node:crypto';

export function isCronAuthorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;

  const expected = Buffer.from(`Bearer ${secret}`, 'utf8');
  const provided = Buffer.from(request.headers.get('authorization') ?? '', 'utf8');

  if (expected.length !== provided.length) return false;
  return crypto.timingSafeEqual(expected, provided);
}
