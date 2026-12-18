import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockIsNativePlatform = vi.fn<() => boolean>();
const mockNativeSignInWithGoogle = vi.fn();
const mockNativeSignOut = vi.fn();
const mockSignInWithPopup = vi.fn();
const mockSignInWithCredential = vi.fn();
const mockFirebaseSignOut = vi.fn();
const mockGoogleCredential = vi.fn((token: string) => ({ providerId: 'google.com', idToken: token }));

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => mockIsNativePlatform(),
  },
}));

vi.mock('@capacitor-firebase/authentication', () => ({
  FirebaseAuthentication: {
    signInWithGoogle: (...args: unknown[]) => mockNativeSignInWithGoogle(...args),
    signOut: (...args: unknown[]) => mockNativeSignOut(...args),
  },
}));

vi.mock('firebase/app', () => ({
  getApps: () => [],
  initializeApp: vi.fn(() => ({ name: '[DEFAULT]' })),
}));

vi.mock('firebase/auth', () => {
  class MockGoogleAuthProvider {
    setCustomParameters = vi.fn();
    static credential(idToken: string) {
      return mockGoogleCredential(idToken);
    }
  }
  return {
    GoogleAuthProvider: MockGoogleAuthProvider,
    getAuth: vi.fn(() => ({ currentUser: null })),
    onAuthStateChanged: vi.fn(() => () => {}),
    signInWithPopup: (...args: unknown[]) => mockSignInWithPopup(...args),
    signInWithCredential: (...args: unknown[]) => mockSignInWithCredential(...args),
    signOut: (...args: unknown[]) => mockFirebaseSignOut(...args),
  };
});

vi.mock('firebase/firestore', () => ({
  getFirestore: vi.fn(() => ({})),
  collection: vi.fn(),
  doc: vi.fn(),
  getDocs: vi.fn(),
  query: vi.fn(),
  where: vi.fn(),
  writeBatch: vi.fn(),
}));

import { SYNC_ERROR_CODES } from '../sync/CloudSyncAdapter';
import { createFirebaseAdapter, type FirebaseEnvConfig } from '../sync/firebaseAdapter';

const FAKE_ENV_CONFIG: FirebaseEnvConfig = {
  apiKey: 'test-key-only',
  authDomain: 'winpronex.firebaseapp.test',
  projectId: 'winpronex-test',
  storageBucket: 'winpronex-test.appspot.com',
  messagingSenderId: '123456789',
  appId: '1:123456789:web:abcdef',
};

describe('Phase 5 firebaseAdapter native Android bridge vs web OAuth', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockNativeSignOut.mockResolvedValue(undefined);
    mockFirebaseSignOut.mockResolvedValue(undefined);
  });

  it('stays unconfigured and never touches Firebase or native auth when env vars are absent', () => {
    mockIsNativePlatform.mockReturnValue(true);
    const adapter = createFirebaseAdapter();
    expect(adapter.isConfigured()).toBe(false);
    expect(adapter.getCurrentUser()).toBeNull();
    expect(mockNativeSignInWithGoogle).not.toHaveBeenCalled();
  });

  it('uses Capacitor FirebaseAuthentication idToken bridge on native Android and signs out both layers', async () => {
    mockIsNativePlatform.mockReturnValue(true);
    mockNativeSignInWithGoogle.mockResolvedValue({
      credential: { idToken: 'native-google-id-token' },
    });
    mockSignInWithCredential.mockResolvedValue({
      user: {
        uid: 'native-uid-1',
        email: 'android@winpronex.test',
        displayName: 'Android User',
      },
    });

    const adapter = createFirebaseAdapter(FAKE_ENV_CONFIG);
    expect(adapter.isConfigured()).toBe(true);

    const user = await adapter.signInWithGoogle();
    expect(user).toEqual({
      uid: 'native-uid-1',
      email: 'android@winpronex.test',
      displayName: 'Android User',
    });
    expect(mockNativeSignInWithGoogle).toHaveBeenCalledTimes(1);
    expect(mockGoogleCredential).toHaveBeenCalledWith('native-google-id-token');
    expect(mockSignInWithCredential).toHaveBeenCalledTimes(1);
    expect(mockSignInWithPopup).not.toHaveBeenCalled();

    await adapter.signOut();
    expect(mockNativeSignOut).toHaveBeenCalledTimes(1);
    expect(mockFirebaseSignOut).toHaveBeenCalledTimes(1);
  });

  it('surfaces NATIVE_AUTH_NOT_CONFIGURED when native plugin fails or returns no idToken (missing google-services.json)', async () => {
    mockIsNativePlatform.mockReturnValue(true);
    mockNativeSignInWithGoogle.mockRejectedValue(new Error('google-services.json missing'));

    const adapter = createFirebaseAdapter(FAKE_ENV_CONFIG);
    await expect(adapter.signInWithGoogle()).rejects.toThrow(
      SYNC_ERROR_CODES.NATIVE_AUTH_NOT_CONFIGURED,
    );

    mockNativeSignInWithGoogle.mockResolvedValue({ credential: {} });
    await expect(adapter.signInWithGoogle()).rejects.toThrow(
      SYNC_ERROR_CODES.NATIVE_AUTH_NOT_CONFIGURED,
    );
  });

  it('uses web signInWithPopup when running in browser (non-native)', async () => {
    mockIsNativePlatform.mockReturnValue(false);
    mockSignInWithPopup.mockResolvedValue({
      user: {
        uid: 'web-uid-1',
        email: 'web@winpronex.test',
        displayName: 'Web User',
      },
    });

    const adapter = createFirebaseAdapter(FAKE_ENV_CONFIG);
    const user = await adapter.signInWithGoogle();
    expect(user.uid).toBe('web-uid-1');
    expect(mockSignInWithPopup).toHaveBeenCalledTimes(1);
    expect(mockNativeSignInWithGoogle).not.toHaveBeenCalled();
  });
});
