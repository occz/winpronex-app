import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BottomNav } from './components/BottomNav';
import { Header } from './components/Header';
import { CloseIcon } from './components/Icons';
import { WorkoutSummaryModal } from './components/WorkoutSummaryModal';
import type { AppTab, RoutineDayWithExercises } from './domain/types';
import { useActiveWorkout } from './hooks/useActiveWorkout';
import { useRoutines } from './hooks/useRoutines';
import { ProfilePage } from './pages/ProfilePage';
import { RecordsPage } from './pages/RecordsPage';
import { RoutinesPage } from './pages/RoutinesPage';
import { WorkoutPage } from './pages/WorkoutPage';

export function App() {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<AppTab>('routines');
  const [viewingWorkout, setViewingWorkout] = useState(false);
  const [savedNoticeVisible, setSavedNoticeVisible] = useState(false);

  const routines = useRoutines(t('routines.defaultRoutineName'));
  const activeWorkout = useActiveWorkout();

  const handleStartWorkout = async (day: RoutineDayWithExercises) => {
    setSavedNoticeVisible(false);
    await activeWorkout.startWorkout(day);
    setViewingWorkout(true);
    setActiveTab('routines');
  };

  const handleFinishWorkout = async () => {
    const saved = await activeWorkout.finishWorkout();
    if (saved) {
      setViewingWorkout(false);
      setSavedNoticeVisible(true);
      setActiveTab('routines');
    }
  };

  const handleDiscardWorkout = () => {
    activeWorkout.discardWorkout();
    setViewingWorkout(false);
  };

  const handleSelectTab = (tab: AppTab) => {
    setActiveTab(tab);
    if (tab !== 'routines') {
      setViewingWorkout(false);
    }
  };

  const showActiveWorkoutView =
    viewingWorkout && activeWorkout.workout !== null && activeWorkout.liveMetrics !== null;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <Header />

      <main className="mx-auto max-w-2xl px-4 pt-18 pb-24">
        {activeWorkout.workout && !showActiveWorkoutView && (
          <div
            data-testid="active-workout-banner"
            className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-500/40 bg-sky-500/10 px-4 py-2.5"
          >
            <div className="min-w-0">
              <p className="text-xs font-semibold text-sky-300">
                {activeWorkout.recoveredDraft
                  ? t('workout.recoveredBanner')
                  : t('nav.activeWorkoutBanner')}
              </p>
              <p className="truncate text-sm font-medium text-slate-100">
                {activeWorkout.workout.routineDayName}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {activeWorkout.recoveredDraft && (
                <button
                  type="button"
                  onClick={handleDiscardWorkout}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-800"
                >
                  {t('workout.discard')}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  activeWorkout.acknowledgeRecovery();
                  setActiveTab('routines');
                  setViewingWorkout(true);
                }}
                className="rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400"
              >
                {t('nav.returnToWorkout')}
              </button>
            </div>
          </div>
        )}

        {savedNoticeVisible && !showActiveWorkoutView && (
          <div className="mb-4 flex items-center justify-between rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-300">
            <span>{t('workout.savedBanner')}</span>
            <button
              type="button"
              onClick={() => setSavedNoticeVisible(false)}
              aria-label={t('exercisePicker.close')}
              className="rounded p-0.5 text-emerald-200 hover:text-white"
            >
              <CloseIcon className="h-4 w-4" />
            </button>
          </div>
        )}

        {showActiveWorkoutView && activeWorkout.workout && activeWorkout.liveMetrics ? (
          <WorkoutPage
            workout={activeWorkout.workout}
            globalElapsedSec={activeWorkout.globalElapsedSec}
            restElapsedSec={activeWorkout.restElapsedSec}
            sessionProjection={activeWorkout.liveMetrics.sessionProjection}
            exerciseProjections={activeWorkout.liveMetrics.exerciseProjections}
            validationError={activeWorkout.validationError}
            saving={activeWorkout.saving}
            onUpdateField={activeWorkout.updateSetField}
            onToggleComplete={activeWorkout.toggleSetCompleted}
            onAddSet={activeWorkout.addSet}
            onRemoveSet={activeWorkout.removeSet}
            onFinish={handleFinishWorkout}
            onDiscard={handleDiscardWorkout}
          />
        ) : activeTab === 'routines' ? (
          <RoutinesPage
            loading={routines.loading}
            days={routines.days}
            exercises={routines.exercises}
            hasActiveWorkout={activeWorkout.workout !== null}
            onCreateDay={routines.createDay}
            onRenameDay={routines.updateDayName}
            onDeleteDay={routines.deleteDay}
            onReorderDays={routines.reorderDays}
            onAddExerciseToDay={routines.addExerciseToDay}
            onCreateCustomExerciseAndAdd={routines.createCustomExerciseAndAdd}
            onChangeTargetSets={routines.updateTargetSets}
            onRemoveExercise={routines.removeExerciseFromDay}
            onReorderExercises={routines.reorderExercisesInDay}
            onStartWorkout={(day) => void handleStartWorkout(day)}
          />
        ) : activeTab === 'records' ? (
          <RecordsPage />
        ) : (
          <ProfilePage />
        )}
      </main>

      {activeWorkout.lastCompletedSummary && (
        <WorkoutSummaryModal
          summary={activeWorkout.lastCompletedSummary}
          onClose={activeWorkout.dismissSummary}
        />
      )}

      <BottomNav activeTab={activeTab} onSelectTab={handleSelectTab} />
    </div>
  );
}

export default App;
