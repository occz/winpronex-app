import type { BaseEntity } from '../../domain/types';

export function createBaseMetadata(): BaseEntity {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    user_id: null,
    created_at: now,
    updated_at: now,
    deleted_at: null,
    sync_status: 'pending',
  };
}

export function createUpdateMetadata(): Pick<BaseEntity, 'updated_at' | 'sync_status'> {
  return {
    updated_at: new Date().toISOString(),
    sync_status: 'pending',
  };
}

export function createSoftDeleteMetadata(): Pick<
  BaseEntity,
  'deleted_at' | 'updated_at' | 'sync_status'
> {
  const now = new Date().toISOString();
  return {
    deleted_at: now,
    updated_at: now,
    sync_status: 'pending',
  };
}
