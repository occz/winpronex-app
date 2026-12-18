import { useMemo, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  CheckIcon,
  ClockIcon,
  CloseIcon,
  PencilIcon,
  SearchIcon,
  TrashIcon,
  TrophyIcon,
} from '../components/Icons';
import { getExerciseDisplayName } from '../domain/exerciseDisplay';
import type { ExerciseType, WorkoutSet } from '../domain/types';
import {
  filterPersonalRecordsByLanguage,
  formatElapsedTime,
  formatShortDate,
  validateDraftSetForCompletion,
} from '../domain/workoutLogic';
import { useRecords } from '../hooks/useRecords';

type RecordsSubTab = 'history' | 'prs';

interface EditingSetDraft {
  setId: string;
  type: ExerciseType;
  weightInput: string;
  repsInput: string;
  durationInput: string;
}

export function RecordsPage() {
  const { t, i18n } = useTranslation();
  const { loading, history, personalRecords, editSessionSet, deleteSession } = useRecords();
  const [subTab, setSubTab] = useState<RecordsSubTab>('history');
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(null);
  const [confirmDeleteSessionId, setConfirmDeleteSessionId] = useState<string | null>(null);
  const [editingSet, setEditingSet] = useState<EditingSetDraft | null>(null);
  const [editErrorKey, setEditErrorKey] = useState<string | null>(null);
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

  const handleStartEditSet = (set: WorkoutSet, type: ExerciseType) => {
    setEditErrorKey(null);
    setEditingSet({
      setId: set.id,
      type,
      weightInput: set.weight_kg !== null ? String(set.weight_kg) : '',
      repsInput: set.reps !== null ? String(set.reps) : '',
      durationInput: set.duration_sec !== null ? String(set.duration_sec) : '',
    });
  };

  const handleSaveEditSet = async (event: FormEvent) => {
    event.preventDefault();
    if (!editingSet) return;

    const validation = validateDraftSetForCompletion(
      {
        clientKey: editingSet.setId,
        set_number: 1,
        weightInput: editingSet.weightInput,
        repsInput: editingSet.repsInput,
        durationInput: editingSet.durationInput,
        completed: true,
        completed_at: null,
      },
      editingSet.type,
    );

    if (!validation.valid) {
      setEditErrorKey(validation.errorKey);
      return;
    }

    await editSessionSet({
      setId: editingSet.setId,
      weight_kg: validation.parsedWeightKg,
      reps: validation.parsedReps,
      duration_sec: validation.parsedDurationSec,
    });

    setEditingSet(null);
    setEditErrorKey(null);
  };

  const handleConfirmDeleteSession = async (sessionId: string) => {
    await deleteSession(sessionId);
    setConfirmDeleteSessionId(null);
    if (expandedSessionId === sessionId) {
      setExpandedSessionId(null);
    }
  };

  if (loading) {
    return <div className="py-12 text-center text-sm text-muted">{t('app.loading')}</div>;
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-primary">{t('records.title')}</h1>
        <p className="mt-1 text-sm text-secondary">{t('records.subtitle')}</p>
      </div>

      <div
        role="tablist"
        aria-label={t('records.title')}
        className="grid grid-cols-2 gap-1.5 rounded-2xl border border-subtle bg-surface p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'history'}
          onClick={() => setSubTab('history')}
          className={`min-h-[2.375rem] rounded-xl py-2 text-xs font-semibold transition-colors ${
            subTab === 'history'
              ? 'bg-accent text-accent-contrast shadow-xs'
              : 'text-secondary hover:text-primary'
          }`}
        >
          {t('records.tabHistory')}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'prs'}
          onClick={() => setSubTab('prs')}
          className={`min-h-[2.375rem] rounded-xl py-2 text-xs font-semibold transition-colors ${
            subTab === 'prs'
              ? 'bg-accent text-accent-contrast shadow-xs'
              : 'text-secondary hover:text-primary'
          }`}
        >
          {t('records.tabPRs')}
        </button>
      </div>

      {subTab === 'history' ? (
        history.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-subtle bg-surface px-6 py-10 text-center">
            <h2 className="text-base font-semibold text-primary">
              {t('records.emptyHistoryTitle')}
            </h2>
            <p className="mt-1.5 text-sm text-secondary">
              {t('records.emptyHistoryDescription')}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {history.map((entry) => {
              const isExpanded = expandedSessionId === entry.session.id;
              const isConfirmingDelete = confirmDeleteSessionId === entry.session.id;
              const sessionDate = entry.session.finished_at ?? entry.session.started_at;

              return (
                <article
                  key={entry.session.id}
                  className="overflow-hidden rounded-2xl border border-subtle bg-surface shadow-xs"
                >
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    aria-label={
                      isExpanded ? t('records.collapseSession') : t('records.expandSession')
                    }
                    onClick={() => {
                      setExpandedSessionId((prev) =>
                        prev === entry.session.id ? null : entry.session.id,
                      );
                      setConfirmDeleteSessionId(null);
                      setEditingSet(null);
                      setEditErrorKey(null);
                    }}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-elevated/60"
                  >
                    <div className="min-w-0">
                      <h2 className="truncate text-sm font-bold text-primary">
                        {entry.routineDayName ?? t('records.unknownDay')}
                      </h2>
                      <p className="mt-0.5 text-xs tabular-nums text-muted">
                        {formatShortDate(sessionDate, i18n.language)} ·{' '}
                        {t('records.setsCompleted', { count: entry.completedSetsCount })}
                      </p>
                    </div>

                    <div className="shrink-0 text-right tabular-nums">
                      <p className="flex items-center justify-end gap-1 font-mono text-xs font-semibold text-primary">
                        <ClockIcon className="h-3.5 w-3.5 text-accent" />
                        <span>{formatElapsedTime(entry.session.duration_sec)}</span>
                      </p>
                      <p className="mt-0.5 text-xs font-semibold text-success">
                        {t('records.kcalValue', { kcal: entry.session.total_calories })}
                      </p>
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="space-y-3 border-t border-subtle bg-input/70 px-4 py-3.5">
                      {entry.exercises.map((group) => (
                        <div
                          key={group.exercise.id}
                          className="rounded-xl border border-subtle bg-surface p-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h3 className="text-sm font-bold text-accent">
                              {getExerciseDisplayName(group.exercise, t)}
                            </h3>
                            <div className="flex items-center gap-2 text-xs tabular-nums">
                              {group.exercise.type === 'duration' ? (
                                group.bestDurationSec !== null && (
                                  <span className="rounded-lg bg-accent-soft px-2 py-0.5 font-semibold text-accent">
                                    {t('records.bestDuration')}:{' '}
                                    {t('records.secValue', { seconds: group.bestDurationSec })}
                                  </span>
                                )
                              ) : (
                                group.best1RM !== null && (
                                  <span className="rounded-lg bg-accent-soft px-2 py-0.5 font-semibold text-accent">
                                    {t('records.max1RM')}:{' '}
                                    {t('records.kgValue', { value: group.best1RM })}
                                  </span>
                                )
                              )}
                              <span className="text-muted">
                                {t('records.kcalValue', { kcal: group.totalCalories })}
                              </span>
                            </div>
                          </div>

                          <ul className="mt-2 space-y-1.5 text-xs tabular-nums text-secondary">
                            {group.sets.map((set) => {
                              const isEditingThis = editingSet?.setId === set.id;
                              if (isEditingThis && editingSet) {
                                return (
                                  <li
                                    key={set.id}
                                    className="rounded-xl border border-accent-border bg-input p-2"
                                  >
                                    <form
                                      onSubmit={(e) => void handleSaveEditSet(e)}
                                      className="flex flex-wrap items-center gap-1.5"
                                    >
                                      {group.exercise.type === 'duration' ? (
                                        <input
                                          type="number"
                                          inputMode="numeric"
                                          min="1"
                                          step="1"
                                          aria-label={t('records.editDurationAria')}
                                          value={editingSet.durationInput}
                                          onChange={(e) => {
                                            setEditErrorKey(null);
                                            setEditingSet({
                                              ...editingSet,
                                              durationInput: e.target.value,
                                            });
                                          }}
                                          className="w-24 rounded-lg border border-subtle bg-surface px-2 py-1.5 text-center text-xs font-semibold tabular-nums text-primary focus:border-accent focus:outline-none"
                                        />
                                      ) : (
                                        <>
                                          <input
                                            type="number"
                                            inputMode="decimal"
                                            min="0"
                                            step="0.5"
                                            aria-label={t('records.editWeightAria')}
                                            value={editingSet.weightInput}
                                            onChange={(e) => {
                                              setEditErrorKey(null);
                                              setEditingSet({
                                                ...editingSet,
                                                weightInput: e.target.value,
                                              });
                                            }}
                                            placeholder={t('workout.weightPlaceholder')}
                                            className="w-20 rounded-lg border border-subtle bg-surface px-2 py-1.5 text-center text-xs font-semibold tabular-nums text-primary focus:border-accent focus:outline-none"
                                          />
                                          <input
                                            type="number"
                                            inputMode="numeric"
                                            min="1"
                                            step="1"
                                            aria-label={t('records.editRepsAria')}
                                            value={editingSet.repsInput}
                                            onChange={(e) => {
                                              setEditErrorKey(null);
                                              setEditingSet({
                                                ...editingSet,
                                                repsInput: e.target.value,
                                              });
                                            }}
                                            placeholder={t('workout.repsPlaceholder')}
                                            className="w-20 rounded-lg border border-subtle bg-surface px-2 py-1.5 text-center text-xs font-semibold tabular-nums text-primary focus:border-accent focus:outline-none"
                                          />
                                        </>
                                      )}

                                      <button
                                        type="submit"
                                        aria-label={t('records.saveSetEdit')}
                                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-accent-contrast hover:bg-accent-hover"
                                      >
                                        <CheckIcon className="h-3.5 w-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        aria-label={t('routines.cancel')}
                                        onClick={() => {
                                          setEditingSet(null);
                                          setEditErrorKey(null);
                                        }}
                                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-elevated text-secondary hover:text-primary"
                                      >
                                        <CloseIcon className="h-3.5 w-3.5" />
                                      </button>
                                    </form>
                                    {editErrorKey && (
                                      <p className="mt-1 text-[11px] font-medium text-danger">
                                        {t(editErrorKey)}
                                      </p>
                                    )}
                                  </li>
                                );
                              }

                              return (
                                <li
                                  key={set.id}
                                  className="flex items-center justify-between gap-2"
                                >
                                  <span>{formatSetDetail(set, group.exercise.type)}</span>
                                  <div className="flex items-center gap-2">
                                    {set.estimated_1rm !== null &&
                                      group.exercise.type !== 'duration' && (
                                        <span className="font-mono text-[11px] text-muted">
                                          {t('records.kgValue', { value: set.estimated_1rm })}
                                        </span>
                                      )}
                                    <button
                                      type="button"
                                      onClick={() => handleStartEditSet(set, group.exercise.type)}
                                      aria-label={`${t('records.editSetAria')} ${set.set_number}`}
                                      className="flex h-7 w-7 items-center justify-center rounded-lg text-muted hover:bg-elevated hover:text-accent"
                                    >
                                      <PencilIcon className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      ))}

                      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-subtle/80 pt-2.5">
                        {isConfirmingDelete ? (
                          <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-danger-border bg-danger-soft px-3 py-2.5">
                            <p className="text-xs font-medium text-danger">
                              {t('records.confirmDeleteSession')}
                            </p>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteSessionId(null)}
                                className="rounded-lg bg-surface px-3 py-1.5 text-xs font-semibold text-secondary hover:text-primary"
                              >
                                {t('routines.cancel')}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleConfirmDeleteSession(entry.session.id)}
                                className="rounded-lg bg-danger px-3 py-1.5 text-xs font-semibold text-danger-contrast"
                              >
                                {t('records.deleteSession')}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteSessionId(entry.session.id)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-subtle bg-surface px-3 py-1.5 text-xs font-semibold text-muted hover:border-danger-border hover:text-danger"
                          >
                            <TrashIcon className="h-3.5 w-3.5" />
                            <span>{t('records.deleteSession')}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )
      ) : personalRecords.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-subtle bg-surface px-6 py-10 text-center">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-accent-soft text-accent">
            <TrophyIcon className="h-5 w-5" />
          </div>
          <h2 className="text-base font-semibold text-primary">{t('records.emptyPRsTitle')}</h2>
          <p className="mt-1.5 text-sm text-secondary">{t('records.emptyPRsDescription')}</p>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('records.searchPlaceholder')}
              className="w-full rounded-xl border border-subtle bg-input py-2.5 pl-9 pr-3 text-sm text-primary placeholder:text-muted focus:border-accent focus:outline-none"
            />
          </div>

          {filteredRecords.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted">
              {t('records.noSearchResults')}
            </p>
          ) : (
            <div className="space-y-3">
              {filteredRecords.map((record) => (
                <article
                  key={record.exercise.id}
                  className="rounded-2xl border border-subtle bg-surface p-4 shadow-xs"
                >
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="truncate text-sm font-bold text-accent">
                        {getExerciseDisplayName(record.exercise, t)}
                      </h2>
                      <p className="text-xs text-muted">
                        {t(`muscleGroups.${record.exercise.muscle_group}`)} ·{' '}
                        {t(`exerciseTypes.${record.exercise.type}`)}
                      </p>
                    </div>
                  </div>

                  {record.exercise.type === 'duration' ? (
                    <div className="rounded-xl border border-subtle bg-input px-3.5 py-2.5 tabular-nums">
                      <p className="text-[11px] font-medium text-muted">
                        {t('records.prBestDuration')}
                      </p>
                      <p className="mt-0.5 font-mono text-base font-bold text-success">
                        {record.bestDurationSec
                          ? t('records.secValue', { seconds: record.bestDurationSec.value })
                          : t('workout.noPrevious')}
                      </p>
                      {record.bestDurationSec && (
                        <p className="mt-0.5 text-[11px] text-muted">
                          {formatShortDate(record.bestDurationSec.date, i18n.language)}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 gap-2 tabular-nums">
                      <div className="rounded-xl border border-subtle bg-input px-2.5 py-2">
                        <p className="text-[11px] font-medium text-muted">
                          {t('records.prBest1RM')}
                        </p>
                        <p className="mt-0.5 font-mono text-sm font-bold text-success">
                          {record.best1RM
                            ? t('records.kgValue', { value: record.best1RM.value })
                            : t('workout.noPrevious')}
                        </p>
                        {record.best1RM && (
                          <p className="mt-0.5 text-[10px] text-muted">
                            {formatShortDate(record.best1RM.date, i18n.language)}
                          </p>
                        )}
                      </div>

                      <div className="rounded-xl border border-subtle bg-input px-2.5 py-2">
                        <p className="text-[11px] font-medium text-muted">
                          {t('records.prMaxWeight')}
                        </p>
                        <p className="mt-0.5 font-mono text-sm font-bold text-primary">
                          {record.maxWeightKg
                            ? t('records.kgValue', { value: record.maxWeightKg.value })
                            : t('workout.noPrevious')}
                        </p>
                        {record.maxWeightKg && (
                          <p className="mt-0.5 text-[10px] text-muted">
                            {formatShortDate(record.maxWeightKg.date, i18n.language)}
                          </p>
                        )}
                      </div>

                      <div className="rounded-xl border border-subtle bg-input px-2.5 py-2">
                        <p className="text-[11px] font-medium text-muted">
                          {t('records.prBestVolume')}
                        </p>
                        <p className="mt-0.5 font-mono text-sm font-bold text-accent">
                          {record.bestSetVolume
                            ? t('records.volumeValue', { value: record.bestSetVolume.value })
                            : t('workout.noPrevious')}
                        </p>
                        {record.bestSetVolume && (
                          <p className="mt-0.5 text-[10px] text-muted">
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
