import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  verifyPasswordResetCode,
  confirmPasswordReset,
  applyActionCode,
  updateProfile,
  updatePassword,
  verifyBeforeUpdateEmail,
  reauthenticateWithCredential,
  EmailAuthProvider,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  linkWithPopup,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/spreadsheets',
];

export const GMAIL_SCOPES = WORKSPACE_SCOPES;

function buildGoogleProvider(): GoogleAuthProvider {
  const p = new GoogleAuthProvider();
  for (const scope of WORKSPACE_SCOPES) {
    p.addScope(scope);
  }
  p.setCustomParameters({ prompt: 'select_account' });
  return p;
}

const provider = buildGoogleProvider();

let isSigningIn = false;
// Strictly in-memory OAuth access token cache (never persisted to localStorage/sessionStorage)
let cachedAccessToken: string | null = null;
// Strictly in-memory CSRF token cache matched against HttpOnly server cookie
let cachedCsrfToken: string | null = null;

export async function ensureCsrfToken(): Promise<string> {
  if (cachedCsrfToken) return cachedCsrfToken;
  const resp = await fetch('/api/auth/csrf', {
    method: 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
  });
  const data = (await resp.json().catch(() => ({}))) as { csrfToken?: string };
  if (!resp.ok || !data.csrfToken) {
    throw new Error('Could not initialize security token. Please refresh the page.');
  }
  cachedCsrfToken = data.csrfToken;
  return data.csrfToken;
}

async function postAuthGuard(path: string, payload: Record<string, unknown>): Promise<void> {
  const csrf = await ensureCsrfToken();
  let resp = await fetch(path, {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-Token': csrf,
    },
    body: JSON.stringify(payload),
  });

  // Refresh CSRF cookie once if expired
  if (resp.status === 403) {
    cachedCsrfToken = null;
    const freshCsrf = await ensureCsrfToken();
    resp = await fetch(path, {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': freshCsrf,
      },
      body: JSON.stringify(payload),
    });
  }

  if (!resp.ok) {
    const data = (await resp.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || 'Validation failed.');
  }
}

export function mapFirebaseAuthError(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  switch (code) {
    case 'auth/email-already-in-use':
      return 'An account with this email address is already registered. Try signing in instead.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/weak-password':
      return 'Password is too weak. Use at least 8 characters with uppercase, lowercase, and numbers.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email address or password. Please check your credentials and try again.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Contact support for assistance.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a few minutes before trying again.';
    case 'auth/requires-recent-login':
      return 'For your security, please re-enter your current password to make this change.';
    case 'auth/expired-action-code':
      return 'This verification or reset link has expired. Please request a new one.';
    case 'auth/invalid-action-code':
      return 'This verification or reset link is invalid or has already been used.';
    case 'auth/credential-already-in-use':
      return 'That Google account is already linked to another user. Sign in with Google directly instead.';
    case 'auth/operation-not-allowed':
      return 'Email & Password sign-in is not yet enabled in Firebase Console (Authentication → Sign-in method → Email/Password → Enable). Existing Google Sign-In still works normally.';
    case 'auth/popup-closed-by-user':
      return 'Sign-in window was closed before completing. Please try again.';
    default:
      return err instanceof Error && err.message
        ? err.message
        : 'Authentication request failed. Please try again.';
  }
}

export function isGoogleLinked(user: User | null): boolean {
  if (!user) return false;
  return user.providerData.some((p) => p.providerId === 'google.com');
}

export function isPasswordLinked(user: User | null): boolean {
  if (!user) return false;
  return user.providerData.some((p) => p.providerId === 'password');
}

export function initAuth(
  onAuthReady: (user: User | null, token: string | null) => void
) {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (!user) {
      cachedAccessToken = null;
      if (!isSigningIn) onAuthReady(null, null);
      return;
    }
    if (isSigningIn) return;
    // Both Google Sign-In (with in-memory token) and verified Email/Password sessions are honored
    onAuthReady(user, cachedAccessToken);
  });
}

export async function googleSignIn(): Promise<{ user: User; accessToken: string }> {
  isSigningIn = true;
  try {
    await setPersistence(auth, browserLocalPersistence);
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Google did not return an access token. Please try signing in again.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export async function linkGoogleToCurrentAccount(): Promise<{ user: User; accessToken: string }> {
  if (!auth.currentUser) {
    throw new Error('You must be signed in first.');
  }
  isSigningIn = true;
  try {
    const result = await linkWithPopup(auth.currentUser, buildGoogleProvider());
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Google did not return an access token. Please try again.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export async function refreshGoogleAccessToken(): Promise<{ user: User; accessToken: string }> {
  return googleSignIn();
}

export async function signUpWithEmail(params: {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
}): Promise<User> {
  // 1. Server-side CSRF check, rate limiting, and strict field validation
  await postAuthGuard('/api/auth/validate-signup', params);

  isSigningIn = true;
  try {
    await setPersistence(auth, browserSessionPersistence);
    const cred = await createUserWithEmailAndPassword(
      auth,
      params.email.trim().toLowerCase(),
      params.password
    );
    await updateProfile(cred.user, { displayName: params.fullName.trim() });
    await sendEmailVerification(cred.user, {
      url: `${window.location.origin}/`,
      handleCodeInApp: false,
    });
    cachedAccessToken = null;
    return cred.user;
  } catch (err) {
    throw new Error(mapFirebaseAuthError(err));
  } finally {
    isSigningIn = false;
  }
}

export async function signInWithEmail(params: {
  email: string;
  password: string;
  rememberMe: boolean;
}): Promise<User> {
  const email = params.email.trim().toLowerCase();
  // 1. Server-side CSRF check and sliding-window login rate limit
  await postAuthGuard('/api/auth/login-check', {
    email,
    password: params.password,
  });

  isSigningIn = true;
  try {
    await setPersistence(
      auth,
      params.rememberMe ? browserLocalPersistence : browserSessionPersistence
    );
    const cred = await signInWithEmailAndPassword(auth, email, params.password);
    cachedAccessToken = null;
    await postAuthGuard('/api/auth/login-outcome', { email, success: true }).catch(() => {});
    return cred.user;
  } catch (err) {
    await postAuthGuard('/api/auth/login-outcome', { email, success: false }).catch(() => {});
    throw new Error(mapFirebaseAuthError(err));
  } finally {
    isSigningIn = false;
  }
}

export async function resendVerificationEmail(): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('No signed-in account found. Please sign in first.');
  }
  await postAuthGuard('/api/auth/action-check', {
    action: 'verify_resend',
    email: user.email || '',
  });
  try {
    await sendEmailVerification(user, {
      url: `${window.location.origin}/`,
      handleCodeInApp: false,
    });
  } catch (err) {
    throw new Error(mapFirebaseAuthError(err));
  }
}

export async function reloadCurrentUser(): Promise<User | null> {
  if (!auth.currentUser) return null;
  await auth.currentUser.reload();
  return auth.currentUser;
}

export async function sendPasswordReset(email: string): Promise<void> {
  const cleaned = email.trim().toLowerCase();
  await postAuthGuard('/api/auth/action-check', {
    action: 'reset',
    email: cleaned,
  });
  try {
    await sendPasswordResetEmail(auth, cleaned, {
      url: `${window.location.origin}/`,
      handleCodeInApp: false,
    });
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    // Avoid disclosing whether an arbitrary email is registered
    if (code === 'auth/user-not-found') return;
    throw new Error(mapFirebaseAuthError(err));
  }
}

export async function verifyResetActionCode(oobCode: string): Promise<string> {
  try {
    return await verifyPasswordResetCode(auth, oobCode);
  } catch (err) {
    throw new Error(mapFirebaseAuthError(err));
  }
}

export async function confirmPasswordResetCode(params: {
  oobCode: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<void> {
  await postAuthGuard('/api/auth/action-check', {
    action: 'password_change',
    newPassword: params.newPassword,
    confirmPassword: params.confirmPassword,
  });
  try {
    await confirmPasswordReset(auth, params.oobCode, params.newPassword);
  } catch (err) {
    throw new Error(mapFirebaseAuthError(err));
  }
}

export async function applyVerificationCode(oobCode: string): Promise<void> {
  try {
    await applyActionCode(auth, oobCode);
    if (auth.currentUser) {
      await auth.currentUser.reload();
    }
  } catch (err) {
    throw new Error(mapFirebaseAuthError(err));
  }
}

export async function updateAccountFullName(fullName: string): Promise<User> {
  const user = auth.currentUser;
  if (!user) throw new Error('You must be signed in.');
  const cleaned = fullName.trim().replace(/\s+/g, ' ');
  if (cleaned.length < 2 || cleaned.length > 100) {
    throw new Error('Full name must be between 2 and 100 characters.');
  }
  await updateProfile(user, { displayName: cleaned });
  await user.reload();
  return auth.currentUser || user;
}

export async function requestEmailChange(params: {
  currentPassword: string;
  newEmail: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) throw new Error('You must be signed in.');
  const newEmail = params.newEmail.trim().toLowerCase();
  if (newEmail === user.email.toLowerCase()) {
    throw new Error('New email address must be different from your current email.');
  }
  await postAuthGuard('/api/auth/action-check', {
    action: 'email_change',
    email: newEmail,
  });
  try {
    const credential = EmailAuthProvider.credential(user.email, params.currentPassword);
    await reauthenticateWithCredential(user, credential);
    await verifyBeforeUpdateEmail(user, newEmail, {
      url: `${window.location.origin}/`,
      handleCodeInApp: false,
    });
  } catch (err) {
    throw new Error(mapFirebaseAuthError(err));
  }
}

export async function updateAccountPassword(params: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) throw new Error('You must be signed in.');
  await postAuthGuard('/api/auth/action-check', {
    action: 'password_change',
    newPassword: params.newPassword,
    confirmPassword: params.confirmPassword,
  });
  try {
    const credential = EmailAuthProvider.credential(user.email, params.currentPassword);
    await reauthenticateWithCredential(user, credential);
    await updatePassword(user, params.newPassword);
  } catch (err) {
    throw new Error(mapFirebaseAuthError(err));
  }
}

export function getAccessToken(): string | null {
  return cachedAccessToken;
}

export function clearCachedToken(): void {
  cachedAccessToken = null;
}

export async function logout(): Promise<void> {
  cachedAccessToken = null;
  await auth.signOut();
}
