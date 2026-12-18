import type { Table } from 'dexie';
import type {
  SyncBatchPayload,
  SyncRecord,
  SyncTableName,
} from '../../sync/CloudSyncAdapter';
import { SYNC_TABLES } from '../../sync/CloudSyncAdapter';
import { db, type WinpronexDatabase } from '../database';

function getTable(database: WinpronexDatabase, tableName: SyncTableName): Table<SyncRecord, string> {
  return database[tableName] as unknown as Table<SyncRecord, string>;
}

function isSyncableRecord(tableName: SyncTableName, record: SyncRecord): boolean {
  // Never sync preloaded catalog seed exercises; only user-created custom exercises
  if (tableName === 'exercises') {
    return record.is_custom === true;
  }
  return true;
}

export const syncRepository = {
  /**
   * Assigns `user_id` to all locally created offline records (`user_id === null`),
   * excluding preloaded seed exercises (`is_custom === false`), and marks them pending.
   */
  async adoptOfflineRecords(
    userId: string,
    database: WinpronexDatabase = db,
  ): Promise<number> {
    if (!userId.trim()) {
      return 0;
    }

    const tables = SYNC_TABLES.map((name) => getTable(database, name));

    return database.transaction('rw', tables, async () => {
      let adoptedCount = 0;
      const now = new Date().toISOString();

      for (const tableName of SYNC_TABLES) {
        const table = getTable(database, tableName);
        const rows = await table.toArray();

        for (const row of rows) {
          if (row.user_id !== null) continue;
          if (!isSyncableRecord(tableName, row)) continue;

          await table.update(row.id, {
            user_id: userId,
            updated_at: now,
            sync_status: 'pending',
          });
          adoptedCount += 1;
        }
      }

      return adoptedCount;
    });
  },

  /**
   * Collects all pending records belonging to `userId` (including soft-deleted rows)
   * ready to push to the remote adapter.
   */
  async getPendingRecords(
    userId: string,
    database: WinpronexDatabase = db,
  ): Promise<SyncBatchPayload> {
    const payload: SyncBatchPayload = {};

    for (const tableName of SYNC_TABLES) {
      const table = getTable(database, tableName);
      const rows = await table.toArray();
      const pending = rows.filter(
        (row) =>
          row.user_id === userId &&
          row.sync_status === 'pending' &&
          isSyncableRecord(tableName, row),
      );
      if (pending.length > 0) {
        payload[tableName] = pending;
      }
    }

    return payload;
  },

  async countPendingRecords(
    userId: string | null,
    database: WinpronexDatabase = db,
  ): Promise<number> {
    let count = 0;

    for (const tableName of SYNC_TABLES) {
      const table = getTable(database, tableName);
      const rows = await table.toArray();
      for (const row of rows) {
        if (!isSyncableRecord(tableName, row)) continue;
        if (row.sync_status !== 'pending') continue;
        if (userId === null) {
          if (row.user_id === null) count += 1;
        } else if (row.user_id === userId || row.user_id === null) {
          count += 1;
        }
      }
    }

    return count;
  },

  /**
   * Marks only confirmed pushed record IDs as `sync_status: 'synced'`.
   */
  async markRecordsSynced(
    idsByTable: Partial<Record<SyncTableName, string[]>>,
    database: WinpronexDatabase = db,
  ): Promise<void> {
    const tables = SYNC_TABLES.map((name) => getTable(database, name));

    await database.transaction('rw', tables, async () => {
      for (const tableName of SYNC_TABLES) {
        const ids = idsByTable[tableName];
        if (!ids || ids.length === 0) continue;
        const table = getTable(database, tableName);
        for (const id of ids) {
          await table.update(id, { sync_status: 'synced' });
        }
      }
    });
  },

  /**
   * Applies remote records using deterministic last-write-wins by ISO `updated_at`,
   * preserving `deleted_at` propagation across devices.
   */
  async applyPulledRecords(
    recordsByTable: SyncBatchPayload,
    database: WinpronexDatabase = db,
  ): Promise<{ appliedCount: number; skippedCount: number }> {
    const tables = SYNC_TABLES.map((name) => getTable(database, name));

    return database.transaction('rw', tables, async () => {
      let appliedCount = 0;
      let skippedCount = 0;

      for (const tableName of SYNC_TABLES) {
        const remoteRecords = recordsByTable[tableName];
        if (!remoteRecords || remoteRecords.length === 0) continue;

        const table = getTable(database, tableName);

        for (const remote of remoteRecords) {
          if (!isSyncableRecord(tableName, remote)) {
            skippedCount += 1;
            continue;
          }

          const local = await table.get(remote.id);

          if (!local) {
            await table.put({ ...remote, sync_status: 'synced' });
            appliedCount += 1;
            continue;
          }

          const remoteUpdated = typeof remote.updated_at === 'string' ? remote.updated_at : '';
          const localUpdated = typeof local.updated_at === 'string' ? local.updated_at : '';

          const remoteIsNewer = remoteUpdated > localUpdated;
          const sameTimestampRemoteDelete =
            remoteUpdated === localUpdated &&
            remote.deleted_at !== null &&
            local.deleted_at === null;

          if (remoteIsNewer || sameTimestampRemoteDelete) {
            await table.put({ ...remote, sync_status: 'synced' });
            appliedCount += 1;
          } else {
            skippedCount += 1;
          }
        }
      }

      return { appliedCount, skippedCount };
    });
  },
};
