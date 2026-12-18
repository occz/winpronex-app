import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ClockIcon, SearchIcon, TrophyIcon } from '../components/Icons';
import { getExerciseDisplayName } from '../domain/exerciseDisplay';
import type { ExerciseType, WorkoutSet } from '../domain/types';
import {
  filterPersonalRecordsByLanguage,
  formatElapsedTime,
  formatShortDate,
} from '../domain/workoutLogic';
import { useRecords } from '../hooks/useRecords';

type RecordsSubTab = 'history' | 'prs';

export function RecordsPage() {
  const { t, i18n } = useTranslation();
  const { loading, history, personalRecords } = useRecords();
  const [subTab, setSubTab] = useState<RecordsSubTab>('history');
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const filteredRecords = useMemo(
    () => filterPersonalRecordsByLanguage(personalRecords, searchQuery, t),
    [personalRecords, searchQuery, t],
  );

  const formatSetDetail = (set: WorkoutSet, type: ExerciseType) => {
    if (type === 'duration') {
      return t('records.setDurationDetail', {
        set: set.set_number,
        seconds: set.duration_sec ?? 0,
      });
    }
    if (type === 'bodyweight') {
      if (set.weight_kg !== null && set.weight_kg > 0) {
        return t('records.setBodyweightWeightedDetail', {
          set: set.set_number,
          weight: set.weight_kg,
          reps: set.reps ?? 0,
        });
      }
      return t('records.setBodyweightOnlyDetail', {
        set: set.set_number,
        reps: set.reps ?? 0,
      });
    }
    return t('records.setWeightRepsDetail', {
      set: set.set_number,
      weight: set.weight_kg ?? 0,
      reps: set.reps ?? 0,
    });
  };

  if (loading) {
    return <div className="py-12 text-center text-sm text-slate-400">{t('app.loading')}</div>;
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-50">{t('records.title')}</h1>
        <p className="mt-1 text-sm text-slate-400">{t('records.subtitle')}</p>
      </div>

      <div
        role="tablist"
        aria-label={t('records.title')}
        className="grid grid-cols-2 gap-1.5 rounded-xl border border-slate-800 bg-slate-900 p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'history'}
          onClick={() => setSubTab('history')}
          className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
            subTab === 'history'
              ? 'bg-sky-500 text-slate-950 shadow-sm'
              : 'text-slate-300 hover:text-slate-100'
          }`}
        >
          {t('records.tabHistory')}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'prs'}
          onClick={() => setSubTab('prs')}
          className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
            subTab === 'prs'
              ? 'bg-sky-500 text-slate-950 shadow-sm'
              : 'text-slate-300 hover:text-slate-100'
          }`}
        >
          {t('records.tabPRs')}
        </button>
      </div>

      {subTab === 'history' ? (
        history.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/50 px-6 py-10 text-center">
            <h2 className="text-base font-semibold text-slate-200">
              {t('records.emptyHistoryTitle')}
            </h2>
            <p className="mt-1.5 text-sm text-slate-400">
              {t('records.emptyHistoryDescription')}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {history.map((entry) => {
              const isExpanded = expandedSessionId === entry.session.id;
              const sessionDate = entry.session.finished_at ?? entry.session.started_at;

              return (
                <article
                  key={entry.session.id}
                  className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/90"
                >
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    aria-label={
                      isExpanded ? t('records.collapseSession') : t('records.expandSession')
                    }
                    onClick={() =>
                      setExpandedSessionId((prev) =>
                        prev === entry.session.id ? null : entry.session.id,
                      )
                    }
                    className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-slate-800/50"
                  >
                    <div className="min-w-0">
                      <h2 className="truncate text-sm font-semibold text-slate-100">
                        {entry.routineDayName ?? t('records.unknownDay')}
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-400">
                        {formatShortDate(sessionDate, i18n.language)} ·{' '}
                        {t('records.setsCompleted', { count: entry.completedSetsCount })}
                      </p>
                    </div>

                    <div className="shrink-0 text-right">
                      <p className="flex items-center justify-end gap-1 font-mono text-xs font-semibold text-slate-200">
                        <ClockIcon className="h-3.5 w-3.5 text-sky-400" />
                        <span>{formatElapsedTime(entry.session.duration_sec)}</span>
                      </p>
                      <p className="mt-0.5 text-xs font-semibold text-emerald-400">
                        {t('records.kcalValue', { kcal: entry.session.total_calories })}
                      </p>
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="space-y-3 border-t border-slate-800 bg-slate-950/50 px-4 py-3.5">
                      {entry.exercises.map((group) => (
                        <div
                          key={group.exercise.id}
                          className="rounded-xl border border-slate-800/80 bg-slate-900/70 p-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h3 className="text-sm font-semibold text-sky-400">
                              {getExerciseDisplayName(group.exercise, t)}
                            </h3>
                            <div className="flex items-center gap-2 text-xs">
                              {group.exercise.type === 'duration' ? (
                                group.bestDurationSec !== null && (
                                  <span className="rounded-md bg-sky-500/15 px-2 py-0.5 font-semibold text-sky-300">
                                    {t('records.bestDuration')}:{' '}
                                    {t('records.secValue', { seconds: group.bestDurationSec })}
                                  </span>
                                )
                              ) : (
                                group.best1RM !== null && (
                                  <span className="rounded-md bg-sky-500/15 px-2 py-0.5 font-semibold text-sky-300">
                                    {t('records.max1RM')}:{' '}
                                    {t('records.kgValue', { value: group.best1RM })}
                                  </span>
                                )
                              )}
                              <span className="text-slate-400">
                                {t('records.kcalValue', { kcal: group.totalCalories })}
                              </span>
                            </div>
                          </div>

                          <ul className="mt-2 space-y-1 text-xs text-slate-300">
                            {group.sets.map((set) => (
                              <li key={set.id} className="flex items-center justify-between">
                                <span>{formatSetDetail(set, group.exercise.type)}</span>
                                {set.estimated_1rm !== null && group.exercise.type !== 'duration' && (
                                  <span className="font-mono text-[11px] text-slate-400">
                                    {t('records.kgValue', { value: set.estimated_1rm })}
                                  </span>
                                )}
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )
      ) : personalRecords.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/50 px-6 py-10 text-center">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-sky-500/15 text-sky-400">
            <TrophyIcon className="h-5 w-5" />
          </div>
          <h2 className="text-base font-semibold text-slate-200">{t('records.emptyPRsTitle')}</h2>
          <p className="mt-1.5 text-sm text-slate-400">{t('records.emptyPRsDescription')}</p>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('records.searchPlaceholder')}
              className="w-full rounded-xl border border-slate-800 bg-slate-900 py-2.5 pl-9 pr-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
            />
          </div>

          {filteredRecords.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">
              {t('records.noSearchResults')}
            </p>
          ) : (
            <div className="space-y-3">
              {filteredRecords.map((record) => (
                <article
                  key={record.exercise.id}
                  className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4"
                >
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="truncate text-sm font-semibold text-sky-400">
                        {getExerciseDisplayName(record.exercise, t)}
                      </h2>
                      <p className="text-xs text-slate-400">
                        {t(`muscleGroups.${record.exercise.muscle_group}`)} ·{' '}
                        {t(`exerciseTypes.${record.exercise.type}`)}
                      </p>
                    </div>
                  </div>

                  {record.exercise.type === 'duration' ? (
                    <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-2.5">
                      <p className="text-[11px] font-medium text-slate-400">
                        {t('records.prBestDuration')}
                      </p>
                      <p className="mt-0.5 font-mono text-base font-bold text-emerald-400">
                        {record.bestDurationSec
                          ? t('records.secValue', { seconds: record.bestDurationSec.value })
                          : t('workout.noPrevious')}
                      </p>
                      {record.bestDurationSec && (
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {formatShortDate(record.bestDurationSec.date, i18n.language)}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 gap-2">
                      <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-2.5 py-2">
                        <p className="text-[11px] font-medium text-slate-400">
                          {t('records.prBest1RM')}
                        </p>
                        <p className="mt-0.5 font-mono text-sm font-bold text-emerald-400">
                          {record.best1RM
                            ? t('records.kgValue', { value: record.best1RM.value })
                            : t('workout.noPrevious')}
                        </p>
                        {record.best1RM && (
                          <p className="mt-0.5 text-[10px] text-slate-500">
                            {formatShortDate(record.best1RM.date, i18n.language)}
                          </p>
                        )}
                      </div>

                      <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-2.5 py-2">
                        <p className="text-[11px] font-medium text-slate-400">
                          {t('records.prMaxWeight')}
                        </p>
                        <p className="mt-0.5 font-mono text-sm font-bold text-slate-100">
                          {record.maxWeightKg
                            ? t('records.kgValue', { value: record.maxWeightKg.value })
                            : t('workout.noPrevious')}
                        </p>
                        {record.maxWeightKg && (
                          <p className="mt-0.5 text-[10px] text-slate-500">
                            {formatShortDate(record.maxWeightKg.date, i18n.language)}
                          </p>
                        )}
                      </div>

                      <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-2.5 py-2">
                        <p className="text-[11px] font-medium text-slate-400">
                          {t('records.prBestVolume')}
                        </p>
                        <p className="mt-0.5 font-mono text-sm font-bold text-sky-300">
                          {record.bestSetVolume
                            ? t('records.volumeValue', { value: record.bestSetVolume.value })
                            : t('workout.noPrevious')}
                        </p>
                        {record.bestSetVolume && (
                          <p className="mt-0.5 text-[10px] text-slate-500">
                            {formatShortDate(record.bestSetVolume.date, i18n.language)}
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
