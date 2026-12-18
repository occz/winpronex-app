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
      className="space-y-3.5 rounded-2xl border border-slate-800 bg-slate-900/90 p-4"
    >
      <div className="flex items-start gap-2.5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
          <CloudIcon className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-slate-50">{t('sync.sectionTitle')}</h2>
          <p className="mt-0.5 text-xs text-slate-400">{t('sync.sectionSubtitle')}</p>
        </div>
      </div>

      {!configured ? (
        <div className="rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-3">
          <p className="text-xs font-semibold text-slate-200">{t('sync.localOnlyTitle')}</p>
          <p className="mt-1 text-xs text-slate-400">{t('sync.localOnlyDescription')}</p>
        </div>
      ) : !user ? (
        <div className="space-y-3">
          <p className="text-xs text-slate-300">{t('sync.signedOutDescription')}</p>

          {errorKey && (
            <p role="alert" className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200">
              {t(errorKey)}
            </p>
          )}

          <button
            type="button"
            disabled={connecting}
            onClick={() => void signIn()}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-sky-400 disabled:opacity-50"
          >
            <CloudIcon className="h-4 w-4" />
            <span>{connecting ? t('sync.connecting') : t('sync.connectGoogle')}</span>
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-slate-400">{t('sync.signedInAs')}</p>
                <p className="truncate text-sm font-semibold text-slate-100">
                  {user.displayName ?? user.email ?? t('sync.anonymousEmail')}
                </p>
                {user.displayName && user.email && (
                  <p className="truncate text-xs text-slate-400">{user.email}</p>
                )}
              </div>

              <span
                data-testid="cloud-sync-status"
                className="shrink-0 rounded-full border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-200"
              >
                {renderStatusLabel()}
              </span>
            </div>

            <div className="mt-2.5 flex items-center justify-between border-t border-slate-800/80 pt-2 text-xs text-slate-400">
              <span>{t('sync.lastSyncLabel')}</span>
              <span className="font-mono text-slate-300">
                {lastSyncedAt
                  ? formatDateTime(lastSyncedAt, i18n.language)
                  : t('sync.neverSynced')}
              </span>
            </div>
          </div>

          {errorKey && (
            <p role="alert" className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200">
              {t(errorKey)}
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={syncing || connecting || status === 'offline'}
              onClick={() => void syncNow()}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-sky-500 px-3.5 py-2.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-sky-400 disabled:opacity-50"
            >
              <RefreshIcon className={`h-4 w-4 ${syncing || connecting ? 'animate-spin' : ''}`} />
              <span>{t('sync.syncNow')}</span>
            </button>

            <button
              type="button"
              disabled={syncing || connecting}
              onClick={() => void signOut()}
              className="rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-xs font-semibold text-slate-300 transition-colors hover:bg-slate-800 disabled:opacity-50"
            >
              {t('sync.signOut')}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
