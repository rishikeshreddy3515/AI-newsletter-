import { notFound } from 'next/navigation';
import DevToolsClient from './DevToolsClient';
import { getSessionUser } from '@/lib/auth-server';

export const dynamic = 'force-dynamic';

export default async function DevPage() {
  if (process.env.NODE_ENV === 'production') {
    if (process.env.ENABLE_DEV_TOOLS !== 'true') {
      notFound();
    }
    const sessionUser = await getSessionUser();
    const adminEmails = (process.env.ADMIN_EMAILS ?? '')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);
    if (!sessionUser || (adminEmails.length > 0 && !adminEmails.includes(sessionUser.email.toLowerCase()))) {
      notFound();
    }
  }

  return <DevToolsClient />;
}
