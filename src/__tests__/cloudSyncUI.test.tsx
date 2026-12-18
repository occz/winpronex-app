import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Header } from '../components/Header';
import { db } from '../db/database';
import { bodyMetricsRepository } from '../db/repositories';
import { setAppLanguage } from '../i18n';
import { ProfilePage } from '../pages/ProfilePage';
import {
  SYNC_TABLES,
  type CloudSyncAdapter,
  type SyncBatchPayload,
  type SyncPullResult,
  type SyncPushResult,
  type SyncTableName,
  type SyncUser,
} from '../sync/CloudSyncAdapter';
import { SyncService } from '../sync/syncService';

function createUiMockAdapter(configured: boolean): CloudSyncAdapter {
  let currentUser: SyncUser | null = null;
  const listeners = new Set<(user: SyncUser | null) => void>();

  return {
    isConfigured: () => configured,
    getCurrentUser: () => currentUser,
    onAuthStateChanged: (cb) => {
      listeners.add(cb);
      cb(currentUser);
      return () => listeners.delete(cb);
    },
    signInWithGoogle: async () => {
      currentUser = {
        uid: 'ui-user-1',
        email: 'user@winpronex.app',
        displayName: 'Claudio',
      };
      listeners.forEach((cb) => cb(currentUser));
      return currentUser;
    },
    signOut: async () => {
      currentUser = null;
      listeners.forEach((cb) => cb(null));
    },
    pushChanges: async (_userId: string, batch: SyncBatchPayload): Promise<SyncPushResult> => {
      const pushedIdsByTable: Partial<Record<SyncTableName, string[]>> = {};
      let pushedCount = 0;
      for (const table of SYNC_TABLES) {
        const rows = batch[table];
        if (!rows) continue;
        pushedIdsByTable[table] = rows.map((r) => r.id);
        pushedCount += rows.length;
      }
      return {
        pushedCount,
        pushedIdsByTable,
        syncedAt: '2026-12-18T15:00:00.000Z',
      };
    },
    pullChanges: async (): Promise<SyncPullResult> => ({
      pulledCount: 0,
      recordsByTable: {},
      syncedAt: '2026-12-18T15:00:00.000Z',
    }),
  };
}

describe('Phase 4 CloudSyncCard UI in ProfilePage (ES/EN & sign-in/sign-out)', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
    window.localStorage.clear();
    await setAppLanguage('es');
  });

  afterEach(() => {
    cleanup();
  });

  it('shows local-only mode notice without errors when Firebase is unconfigured', async () => {
    const unconfiguredService = new SyncService(createUiMockAdapter(false), db);
    render(
      <>
        <Header />
        <ProfilePage syncServiceOverride={unconfiguredService} />
      </>,
    );

    await screen.findByText('Modo 100 % local activo');
    expect(screen.queryByRole('button', { name: 'Conectar con Google' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'EN' }));
    await screen.findByText('100% local mode active');
  });

  it('connects with Google, syncs offline metrics, translates ES/EN, and signs out preserving offline access', async () => {
    await bodyMetricsRepository.addBodyMetric({
      recorded_at: '2026-12-18',
      weight_kg: 82,
      height_cm: 180,
      waist_high_cm: 80,
      waist_mid_cm: 84,
      hip_cm: 98,
    });

    const configuredService = new SyncService(createUiMockAdapter(true), db);
    render(
      <>
        <Header />
        <ProfilePage syncServiceOverride={configuredService} />
      </>,
    );

    const connectBtn = await screen.findByRole('button', { name: 'Conectar con Google' });
    fireEvent.click(connectBtn);

    await screen.findByText('Claudio');
    expect(screen.getByText('user@winpronex.app')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByTestId('cloud-sync-status')).toHaveTextContent('Sincronizado');
    });

    // Switch ES -> EN and confirm all cloud sync labels translate cleanly
    fireEvent.click(screen.getByRole('button', { name: 'EN' }));
    await waitFor(() => {
      expect(screen.getByText('Account & Cloud')).toBeInTheDocument();
    });
    expect(screen.getByTestId('cloud-sync-status')).toHaveTextContent('Synced');
    expect(screen.getByRole('button', { name: 'Sync now' })).toBeInTheDocument();

    // Sign out preserves local body metric on screen and in Dexie
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    await screen.findByRole('button', { name: 'Connect with Google' });
    expect(screen.getByTestId('metric-summary-weight_kg')).toHaveTextContent('82 kg');
  });
});
