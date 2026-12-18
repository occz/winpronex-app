import { useTranslation } from 'react-i18next';
import { formatDateTime } from '../domain/workoutLogic';
import { useCloudSync } from '../hooks/useCloudSync';
import type { SyncService } from '../sync/syncService';
import { CloudIcon, RefreshIcon } from './Icons';

interface CloudSyncCardProps {
  service?: SyncService;
}

export function CloudSyncCard({ service }: CloudSyncCardProps) {
  const { t, i18n } = useTranslation();
  const {
    configured,
    user,
    syncing,
    connecting,
    pendingCount,
    lastSyncedAt,
    status,
    errorKey,
    signIn,
    syncNow,
    signOut,
  } = useCloudSync(service);

  const renderStatusLabel = () => {
    if (status === 'offline') return t('sync.statusOffline');
    if (status === 'syncing') return t('sync.statusSyncing');
    if (status === 'pending') return t('sync.statusPending', { count: pendingCount });
    return t('sync.statusSynced');
  };

  return (
    <section
      data-testid="cloud-sync-card"
      className="space-y-3.5 rounded-2xl border border-subtle bg-surface p-4 shadow-xs"
    >
      <div className="flex items-start gap-2.5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
          <CloudIcon className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <h2 className="text-base font-bold text-primary">{t('sync.sectionTitle')}</h2>
          <p className="mt-0.5 text-xs text-secondary">{t('sync.sectionSubtitle')}</p>
        </div>
      </div>

      {!configured ? (
        <div className="rounded-xl border border-subtle bg-input px-3.5 py-3">
          <p className="text-xs font-semibold text-primary">{t('sync.localOnlyTitle')}</p>
          <p className="mt-1 text-xs text-secondary">{t('sync.localOnlyDescription')}</p>
        </div>
      ) : !user ? (
        <div className="space-y-3">
          <p className="text-xs text-secondary">{t('sync.signedOutDescription')}</p>

          {errorKey && (
            <p
              role="alert"
              className="rounded-xl border border-subtle bg-input px-3 py-2 text-xs font-medium text-primary"
            >
              {t(errorKey)}
            </p>
          )}

          <button
            type="button"
            disabled={connecting}
            onClick={() => void signIn()}
            className="inline-flex min-h-[2.75rem] w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-bold text-accent-contrast transition-colors hover:bg-accent-hover disabled:opacity-50"
          >
            <CloudIcon className="h-4 w-4" />
            <span>{connecting ? t('sync.connecting') : t('sync.connectGoogle')}</span>
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="rounded-xl border border-subtle bg-input p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-muted">{t('sync.signedInAs')}</p>
                <p className="truncate text-sm font-bold text-primary">
                  {user.displayName ?? user.email ?? t('sync.anonymousEmail')}
                </p>
                {user.displayName && user.email && (
                  <p className="truncate text-xs text-secondary">{user.email}</p>
                )}
              </div>

              <span
                data-testid="cloud-sync-status"
                className="shrink-0 rounded-full border border-subtle bg-surface px-2.5 py-1 text-[11px] font-semibold tabular-nums text-primary"
              >
                {renderStatusLabel()}
              </span>
            </div>

            <div className="mt-2.5 flex items-center justify-between border-t border-subtle/80 pt-2 text-xs text-muted">
              <span>{t('sync.lastSyncLabel')}</span>
              <span className="font-mono tabular-nums text-secondary">
                {lastSyncedAt
                  ? formatDateTime(lastSyncedAt, i18n.language)
                  : t('sync.neverSynced')}
              </span>
            </div>
          </div>

          {errorKey && (
            <p
              role="alert"
              className="rounded-xl border border-subtle bg-input px-3 py-2 text-xs font-medium text-primary"
            >
              {t(errorKey)}
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={syncing || connecting || status === 'offline'}
              onClick={() => void syncNow()}
              className="inline-flex min-h-[2.625rem] flex-1 items-center justify-center gap-1.5 rounded-xl bg-accent px-3.5 py-2.5 text-xs font-bold text-accent-contrast transition-colors hover:bg-accent-hover disabled:opacity-50"
            >
              <RefreshIcon className={`h-4 w-4 ${syncing || connecting ? 'animate-spin' : ''}`} />
              <span>{t('sync.syncNow')}</span>
            </button>

            <button
              type="button"
              disabled={syncing || connecting}
              onClick={() => void signOut()}
              className="min-h-[2.625rem] rounded-xl border border-subtle bg-elevated px-3.5 py-2.5 text-xs font-semibold text-secondary transition-colors hover:text-primary disabled:opacity-50"
            >
              {t('sync.signOut')}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
