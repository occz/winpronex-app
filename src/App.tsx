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
import { ThemesPage } from './pages/ThemesPage';
import { WorkoutPage } from './pages/WorkoutPage';
import { ThemeProvider } from './theme/ThemeContext';

function AppContent() {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<AppTab>('routines');
  const [viewingWorkout, setViewingWorkout] = useState(false);
  const [savedNoticeVisible, setSavedNoticeVisible] = useState(false);
  const [routinesResetToken, setRoutinesResetToken] = useState(0);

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

  const handleDataReset = async () => {
    activeWorkout.discardWorkout();
    activeWorkout.dismissSummary();
    setViewingWorkout(false);
    setSavedNoticeVisible(false);
    await routines.reload();
  };

  const handleSelectTab = (tab: AppTab) => {
    if (tab === 'routines' && activeTab === 'routines') {
      setRoutinesResetToken((prev) => prev + 1);
    }
    setActiveTab(tab);
    if (tab !== 'routines') {
      setViewingWorkout(false);
    }
  };

  const showActiveWorkoutView =
    viewingWorkout && activeWorkout.workout !== null && activeWorkout.liveMetrics !== null;

  return (
    <div className="min-h-screen bg-app text-primary transition-colors duration-200">
      <Header />

      <main className="mx-auto max-w-2xl px-4 pt-18 pb-24">
        {activeWorkout.workout && !showActiveWorkoutView && (
          <div
            data-testid="active-workout-banner"
            className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent-border bg-accent-soft px-4 py-3"
          >
            <div className="min-w-0">
              <p className="text-xs font-semibold text-accent">
                {activeWorkout.recoveredDraft
                  ? t('workout.recoveredBanner')
                  : t('nav.activeWorkoutBanner')}
              </p>
              <p className="truncate text-sm font-semibold text-primary">
                {activeWorkout.workout.routineDayName}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {activeWorkout.recoveredDraft && (
                <button
                  type="button"
                  onClick={handleDiscardWorkout}
                  className="rounded-xl border border-subtle bg-surface px-3 py-1.5 text-xs font-semibold text-secondary hover:bg-elevated"
                >
                  {t('workout.discard')}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  activeWorkout.acknowledgeRecovery();
                  void activeWorkout.refreshBodyWeightSnapshot();
                  setActiveTab('routines');
                  setViewingWorkout(true);
                }}
                className="rounded-xl bg-accent px-3.5 py-1.5 text-xs font-semibold text-accent-contrast hover:bg-accent-hover"
              >
                {t('nav.returnToWorkout')}
              </button>
            </div>
          </div>
        )}

        {savedNoticeVisible && !showActiveWorkoutView && (
          <div className="mb-4 flex items-center justify-between rounded-2xl border border-success-border bg-success-soft px-4 py-3 text-sm font-medium text-success">
            <span>{t('workout.savedBanner')}</span>
            <button
              type="button"
              onClick={() => setSavedNoticeVisible(false)}
              aria-label={t('exercisePicker.close')}
              className="rounded-lg p-1 text-success hover:bg-surface/40"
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
            resetSelectionToken={routinesResetToken}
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
        ) : activeTab === 'profile' ? (
          <ProfilePage
            onBodyMetricsChanged={activeWorkout.refreshBodyWeightSnapshot}
            onDataImported={routines.reload}
            onDataReset={handleDataReset}
          />
        ) : (
          <ThemesPage />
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

export function App() {
  return (
    <ThemeProvider>
      <AppContent />
    </ThemeProvider>
  );
}

export default App;
