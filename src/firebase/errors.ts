import { auth } from './config';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function parseFriendlyFirebaseError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  if (raw.includes('auth/popup-closed-by-user')) return 'Sign-in window was closed before completing.';
  if (raw.includes('auth/popup-blocked')) return 'Popup was blocked by your browser. Please allow popups and try again.';
  if (raw.includes('auth/operation-not-allowed')) {
    return 'Email/Password sign-in is not yet enabled in Firebase Console (Authentication → Sign-in method). Use Google Sign-In or enable Email/Password.';
  }
  if (raw.includes('auth/invalid-credential') || raw.includes('auth/wrong-password')) {
    return 'Incorrect email or password.';
  }
  if (raw.includes('auth/user-not-found')) return 'No account found with that email.';
  if (raw.includes('auth/email-already-in-use')) return 'That email is already registered.';
  if (raw.includes('auth/weak-password')) return 'Password must be at least 6 characters.';
  if (raw.includes('Quota exceeded')) {
    return 'Daily Firestore free-tier quota exceeded. It resets at midnight Pacific time.';
  }
  if (raw.includes('Missing or insufficient permissions')) {
    return 'Permission denied. Please verify your email or check your server membership.';
  }
  return raw.length > 180 ? 'An unexpected error occurred. Please try again.' : raw;
}
