import type { BodyMetric } from '../../domain/types';
import { db, type WinpronexDatabase } from '../database';
import { createBaseMetadata, createSoftDeleteMetadata } from './base';

export interface CreateBodyMetricInput {
  recorded_at: string;
  weight_kg: number;
  height_cm: number;
  waist_high_cm: number;
  waist_mid_cm: number;
  hip_cm: number;
}

export const metricsRepository = {
  async getAllActive(database: WinpronexDatabase = db): Promise<BodyMetric[]> {
    const all = await database.body_metrics.toArray();
    return all
      .filter((m) => m.deleted_at === null)
      .sort((a, b) => b.recorded_at.localeCompare(a.recorded_at));
  },

  async getLatest(database: WinpronexDatabase = db): Promise<BodyMetric | undefined> {
    const all = await this.getAllActive(database);
    return all[0];
  },

  async create(
    input: CreateBodyMetricInput,
    database: WinpronexDatabase = db,
  ): Promise<BodyMetric> {
    const metric: BodyMetric = {
      ...createBaseMetadata(),
      ...input,
    };
    await database.body_metrics.add(metric);
    return metric;
  },

  async softDelete(id: string, database: WinpronexDatabase = db): Promise<void> {
    await database.body_metrics.update(id, createSoftDeleteMetadata());
  },
};
