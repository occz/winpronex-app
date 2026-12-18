import type { Table } from 'dexie';
import {
  BACKUP_SCHEMA_VERSION,
  validateAndParseBackupJson,
  type WinpronexBackupFile,
  type WinpronexBackupTables,
} from '../../domain/backupLogic';
import type { BaseEntity } from '../../domain/types';
import { db, type WinpronexDatabase } from '../database';
import { seedExercises } from '../seedExercises';

const BACKUP_TABLE_KEYS: readonly (keyof WinpronexBackupTables)[] = [
  'exercises',
  'routines',
  'routine_days',
  'routine_exercises',
  'workout_sessions',
  'workout_sets',
  'body_metrics',
];

function getTable(
  database: WinpronexDatabase,
  key: keyof WinpronexBackupTables,
): Table<BaseEntity, string> {
  return database[key] as unknown as Table<BaseEntity, string>;
}

export interface BackupImportResult {
  importedCount: number;
  skippedCount: number;
}

export const backupRepository = {
  /**
   * Exports all active user tables into a versioned JSON structure,
   * excluding preloaded catalog seed exercises (`is_custom: false`).
   */
  async exportBackup(database: WinpronexDatabase = db): Promise<WinpronexBackupFile> {
    const [
      exercises,
      routines,
      routineDays,
      routineExercises,
      workoutSessions,
      workoutSets,
      bodyMetrics,
    ] = await Promise.all([
      database.exercises.toArray(),
      database.routines.toArray(),
      database.routine_days.toArray(),
      database.routine_exercises.toArray(),
      database.workout_sessions.toArray(),
      database.workout_sets.toArray(),
      database.body_metrics.toArray(),
    ]);

    return {
      app: 'winpronex',
      schemaVersion: BACKUP_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      tables: {
        exercises: exercises.filter((e) => e.deleted_at === null && e.is_custom),
        routines: routines.filter((r) => r.deleted_at === null),
        routine_days: routineDays.filter((d) => d.deleted_at === null),
        routine_exercises: routineExercises.filter((re) => re.deleted_at === null),
        workout_sessions: workoutSessions.filter((s) => s.deleted_at === null),
        workout_sets: workoutSets.filter((s) => s.deleted_at === null),
        body_metrics: bodyMetrics.filter((m) => m.deleted_at === null),
      },
    };
  },

  /**
   * Validates the JSON strictly BEFORE touching Dexie, then merges records atomically
   * using last-write-wins and marking imported rows `sync_status: 'pending'`.
   */
  async importBackup(
    rawJson: string,
    database: WinpronexDatabase = db,
  ): Promise<BackupImportResult> {
    const validation = validateAndParseBackupJson(rawJson);
    if (!validation.valid) {
      throw new Error(validation.errorKey);
    }

    const tables = BACKUP_TABLE_KEYS.map((key) => getTable(database, key));

    return database.transaction('rw', tables, async () => {
      let importedCount = 0;
      let skippedCount = 0;

      for (const key of BACKUP_TABLE_KEYS) {
        const table = getTable(database, key);
        const rows = validation.data.tables[key] as BaseEntity[];

        for (const row of rows) {
          const existing = await table.get(row.id);
          if (existing && existing.updated_at > row.updated_at) {
            skippedCount += 1;
            continue;
          }

          await table.put({
            ...row,
            sync_status: 'pending',
          });
          importedCount += 1;
        }
      }

      return { importedCount, skippedCount };
    });
  },

  /**
   * Permanently clears all local user tables in Dexie and re-seeds the
   * preloaded exercise catalog so the app returns to a clean initial state.
   */
  async resetAllData(database: WinpronexDatabase = db): Promise<void> {
    const tables = BACKUP_TABLE_KEYS.map((key) => getTable(database, key));
    await database.transaction('rw', tables, async () => {
      for (const table of tables) {
        await table.clear();
      }
    });
    await seedExercises(database);
  },
};
