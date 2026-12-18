import { WorkoutExerciseCard } from '../components/WorkoutExerciseCard';
import { WorkoutTimerBar } from '../components/WorkoutTimerBar';
import type { ActiveWorkoutState } from '../domain/types';
import { countWorkoutSetsProgress } from '../domain/workoutLogic';
import type { DraftSetField } from '../hooks/useActiveWorkout';

interface WorkoutPageProps {
  workout: ActiveWorkoutState;
  globalElapsedSec: number;
  restElapsedSec: number | null;
  validationError: { setKey: string; errorKey: string } | null;
  saving: boolean;
  onUpdateField: (
    routineExerciseId: string,
    setKey: string,
    field: DraftSetField,
    value: string,
  ) => void;
  onToggleComplete: (routineExerciseId: string, setKey: string) => void;
  onAddSet: (routineExerciseId: string) => void;
  onRemoveSet: (routineExerciseId: string, setKey: string) => void;
  onFinish: () => Promise<void>;
  onDiscard: () => void;
}

export function WorkoutPage({
  workout,
  globalElapsedSec,
  restElapsedSec,
  validationError,
  saving,
  onUpdateField,
  onToggleComplete,
  onAddSet,
  onRemoveSet,
  onFinish,
  onDiscard,
}: WorkoutPageProps) {
  const { done, total } = countWorkoutSetsProgress(workout);

  return (
    <div className="space-y-4">
      <WorkoutTimerBar
        dayName={workout.routineDayName}
        globalElapsedSec={globalElapsedSec}
        restElapsedSec={restElapsedSec}
        completedSets={done}
        totalSets={total}
        saving={saving}
        onFinish={onFinish}
        onDiscard={onDiscard}
      />

      <div className="space-y-4">
        {workout.exercises.map((item) => (
          <WorkoutExerciseCard
            key={item.routine_exercise_id}
            item={item}
            validationError={validationError}
            onUpdateField={onUpdateField}
            onToggleComplete={onToggleComplete}
            onAddSet={onAddSet}
            onRemoveSet={onRemoveSet}
          />
        ))}
      </div>
    </div>
  );
}
