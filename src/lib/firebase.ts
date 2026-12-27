import 'server-only';
import type { Auth } from 'firebase-admin/auth';
import type { FieldValue, Firestore } from 'firebase-admin/firestore';

function getAppModule() {
  // Load via CJS require lazily so Next.js routes stay synchronous and never crash before handlers run.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('firebase-admin/app') as typeof import('firebase-admin/app');
}

function getAuthModule() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('firebase-admin/auth') as typeof import('firebase-admin/auth');
}

function getFirestoreModule() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('firebase-admin/firestore') as typeof import('firebase-admin/firestore');
}

function stripWrappingQuotes(value: string | undefined): string {
  const trimmed = value?.trim() ?? '';
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function parseServiceAccount() {
  const rawJson = stripWrappingQuotes(process.env.FIREBASE_SERVICE_ACCOUNT_KEY);
  if (rawJson) {
    const parsed = JSON.parse(rawJson) as {
      project_id?: string;
      projectId?: string;
      client_email?: string;
      clientEmail?: string;
      private_key?: string;
      privateKey?: string;
    };
    const projectId = parsed.project_id || parsed.projectId;
    const clientEmail = parsed.client_email || parsed.clientEmail;
    const privateKey = (parsed.private_key || parsed.privateKey)?.replace(/\\n/g, '\n');

    if (!projectId || !clientEmail || !privateKey) {
      throw new Error('FIREBASE_SERVICE_ACCOUNT_KEY is missing required fields.');
    }
    return { projectId, clientEmail, privateKey };
  }

  const projectId = stripWrappingQuotes(process.env.FIREBASE_PROJECT_ID);
  const clientEmail = stripWrappingQuotes(process.env.FIREBASE_CLIENT_EMAIL);
  const privateKey = stripWrappingQuotes(process.env.FIREBASE_PRIVATE_KEY)
    .replace(/\\n/g, '\n')
    .trim();

  if (projectId && clientEmail && privateKey) {
    return { projectId, clientEmail, privateKey };
  }

  return null;
}

function getFirebaseAdminApp() {
  const { cert, getApp, getApps, initializeApp, applicationDefault } = getAppModule();
  if (getApps().length > 0) {
    return getApp();
  }

  const serviceAccount = parseServiceAccount();
  if (serviceAccount) {
    return initializeApp({
      credential: cert(serviceAccount),
      projectId: serviceAccount.projectId,
    });
  }

  const projectId = stripWrappingQuotes(process.env.FIREBASE_PROJECT_ID) || 'ai-morning-brief-8429';
  return initializeApp({
    credential: applicationDefault(),
    projectId,
  });
}

const globalForFirebase = globalThis as unknown as {
  __briefFirestore?: Firestore;
  __briefAuth?: Auth;
};

export function getDb(): Firestore {
  if (!globalForFirebase.__briefFirestore) {
    const app = getFirebaseAdminApp();
    const { getFirestore } = getFirestoreModule();
    globalForFirebase.__briefFirestore = getFirestore(app);
  }
  return globalForFirebase.__briefFirestore;
}

export function getAdminAuth(): Auth {
  if (!globalForFirebase.__briefAuth) {
    const app = getFirebaseAdminApp();
    const { getAuth } = getAuthModule();
    globalForFirebase.__briefAuth = getAuth(app);
  }
  return globalForFirebase.__briefAuth;
}

export function getFieldValue(): typeof FieldValue {
  return getFirestoreModule().FieldValue;
}
