import type {
  BaseEntity,
  BodyMetric,
  Exercise,
  Routine,
  RoutineDay,
  RoutineExercise,
  WorkoutSession,
  WorkoutSet,
} from './types';

export const BACKUP_SCHEMA_VERSION = 1;

export interface WinpronexBackupTables {
  exercises: Exercise[];
  routines: Routine[];
  routine_days: RoutineDay[];
  routine_exercises: RoutineExercise[];
  workout_sessions: WorkoutSession[];
  workout_sets: WorkoutSet[];
  body_metrics: BodyMetric[];
}

export interface WinpronexBackupFile {
  app: 'winpronex';
  schemaVersion: typeof BACKUP_SCHEMA_VERSION;
  exportedAt: string;
  tables: WinpronexBackupTables;
}

export type BackupValidationResult =
  | { valid: true; data: WinpronexBackupFile }
  | { valid: false; errorKey: string };

const REQUIRED_TABLE_KEYS: readonly (keyof WinpronexBackupTables)[] = [
  'exercises',
  'routines',
  'routine_days',
  'routine_exercises',
  'workout_sessions',
  'workout_sets',
  'body_metrics',
];

function isRecordObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isValidBaseEntity(row: unknown): row is BaseEntity {
  if (!isRecordObject(row)) return false;
  return (
    isNonEmptyString(row.id) &&
    (row.user_id === null || typeof row.user_id === 'string') &&
    isNonEmptyString(row.created_at) &&
    isNonEmptyString(row.updated_at) &&
    (row.deleted_at === null || typeof row.deleted_at === 'string')
  );
}

function isValidExercise(row: unknown): row is Exercise {
  if (!isValidBaseEntity(row)) return false;
  const r = row as unknown as Record<string, unknown>;
  return (
    isNonEmptyString(r.name) &&
    (r.i18n_key === null || typeof r.i18n_key === 'string') &&
    isNonEmptyString(r.muscle_group) &&
    (r.type === 'weight_reps' || r.type === 'bodyweight' || r.type === 'duration') &&
    isFiniteNumber(r.met) &&
    isFiniteNumber(r.sec_per_rep) &&
    r.is_custom === true
  );
}

function isValidRoutine(row: unknown): row is Routine {
  if (!isValidBaseEntity(row)) return false;
  const r = row as unknown as Record<string, unknown>;
  return isNonEmptyString(r.name);
}

function isValidRoutineDay(row: unknown): row is RoutineDay {
  if (!isValidBaseEntity(row)) return false;
  const r = row as unknown as Record<string, unknown>;
  return (
    isNonEmptyString(r.routine_id) &&
    isNonEmptyString(r.name) &&
    isFiniteNumber(r.order_index)
  );
}

function isValidRoutineExercise(row: unknown): row is RoutineExercise {
  if (!isValidBaseEntity(row)) return false;
  const r = row as unknown as Record<string, unknown>;
  return (
    isNonEmptyString(r.routine_day_id) &&
    isNonEmptyString(r.exercise_id) &&
    isFiniteNumber(r.order_index) &&
    isFiniteNumber(r.target_sets)
  );
}

function isValidWorkoutSession(row: unknown): row is WorkoutSession {
  if (!isValidBaseEntity(row)) return false;
  const r = row as unknown as Record<string, unknown>;
  return (
    isNonEmptyString(r.routine_day_id) &&
    isNonEmptyString(r.started_at) &&
    (r.finished_at === null || typeof r.finished_at === 'string') &&
    isFiniteNumber(r.duration_sec) &&
    isFiniteNumber(r.total_calories) &&
    isFiniteNumber(r.body_weight_snapshot)
  );
}

function isValidWorkoutSet(row: unknown): row is WorkoutSet {
  if (!isValidBaseEntity(row)) return false;
  const r = row as unknown as Record<string, unknown>;
  const validCalcModel =
    r.calculation_model === undefined ||
    r.calculation_model === 'legacy' ||
    r.calculation_model === 'one_rm_estimated';
  const validOneRmSnapshot =
    r.one_rm_snapshot === undefined ||
    r.one_rm_snapshot === null ||
    isFiniteNumber(r.one_rm_snapshot);
  const validRirSnapshot =
    r.estimated_rir_snapshot === undefined ||
    r.estimated_rir_snapshot === null ||
    isFiniteNumber(r.estimated_rir_snapshot);
  const validCalcVersion =
    r.calculation_version === undefined || typeof r.calculation_version === 'string';

  return (
    isNonEmptyString(r.session_id) &&
    isNonEmptyString(r.exercise_id) &&
    isFiniteNumber(r.set_number) &&
    (r.weight_kg === null || isFiniteNumber(r.weight_kg)) &&
    (r.reps === null || isFiniteNumber(r.reps)) &&
    (r.duration_sec === null || isFiniteNumber(r.duration_sec)) &&
    (r.estimated_1rm === null || isFiniteNumber(r.estimated_1rm)) &&
    isFiniteNumber(r.calories) &&
    validCalcModel &&
    validOneRmSnapshot &&
    validRirSnapshot &&
    validCalcVersion &&
    typeof r.completed === 'boolean' &&
    (r.completed_at === null || typeof r.completed_at === 'string')
  );
}

function isValidBodyMetric(row: unknown): row is BodyMetric {
  if (!isValidBaseEntity(row)) return false;
  const r = row as unknown as Record<string, unknown>;
  return (
    isNonEmptyString(r.recorded_at) &&
    isFiniteNumber(r.weight_kg) &&
    r.weight_kg > 0 &&
    isFiniteNumber(r.height_cm) &&
    r.height_cm > 0 &&
    isFiniteNumber(r.waist_high_cm) &&
    r.waist_high_cm > 0 &&
    isFiniteNumber(r.waist_mid_cm) &&
    r.waist_mid_cm > 0 &&
    isFiniteNumber(r.hip_cm) &&
    r.hip_cm > 0
  );
}

export function validateAndParseBackupJson(rawText: string): BackupValidationResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { valid: false, errorKey: 'backup.errorInvalidJson' };
  }

  if (!isRecordObject(parsed)) {
    return { valid: false, errorKey: 'backup.errorInvalidStructure' };
  }

  if (parsed.app !== 'winpronex' || parsed.schemaVersion !== BACKUP_SCHEMA_VERSION) {
    return { valid: false, errorKey: 'backup.errorUnsupportedVersion' };
  }

  if (!isNonEmptyString(parsed.exportedAt) || !isRecordObject(parsed.tables)) {
    return { valid: false, errorKey: 'backup.errorInvalidStructure' };
  }

  const tables = parsed.tables;
  for (const key of REQUIRED_TABLE_KEYS) {
    if (!Array.isArray(tables[key])) {
      return { valid: false, errorKey: 'backup.errorInvalidStructure' };
    }
  }

  const exercises = tables.exercises as unknown[];
  const routines = tables.routines as unknown[];
  const routine_days = tables.routine_days as unknown[];
  const routine_exercises = tables.routine_exercises as unknown[];
  const workout_sessions = tables.workout_sessions as unknown[];
  const workout_sets = tables.workout_sets as unknown[];
  const body_metrics = tables.body_metrics as unknown[];

  if (
    !exercises.every(isValidExercise) ||
    !routines.every(isValidRoutine) ||
    !routine_days.every(isValidRoutineDay) ||
    !routine_exercises.every(isValidRoutineExercise) ||
    !workout_sessions.every(isValidWorkoutSession) ||
    !workout_sets.every(isValidWorkoutSet) ||
    !body_metrics.every(isValidBodyMetric)
  ) {
    return { valid: false, errorKey: 'backup.errorInvalidRecords' };
  }

  return {
    valid: true,
    data: {
      app: 'winpronex',
      schemaVersion: BACKUP_SCHEMA_VERSION,
      exportedAt: parsed.exportedAt,
      tables: {
        exercises,
        routines,
        routine_days,
        routine_exercises,
        workout_sessions,
        workout_sets,
        body_metrics,
      },
    },
  };
}

export function buildBackupFilename(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `winpronex-backup-${year}-${month}-${day}.json`;
}
