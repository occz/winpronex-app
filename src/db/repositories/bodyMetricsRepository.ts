import {
  sortBodyMetricsChronologically,
  sortBodyMetricsNewestFirst,
  type ParsedBodyMetricInput,
} from '../../domain/bodyMetricsLogic';
import type { BodyMetric } from '../../domain/types';
import { db, type WinpronexDatabase } from '../database';
import { createBaseMetadata, createSoftDeleteMetadata } from './base';

export type AddBodyMetricInput = ParsedBodyMetricInput;

export const bodyMetricsRepository = {
  async addBodyMetric(
    input: AddBodyMetricInput,
    database: WinpronexDatabase = db,
  ): Promise<BodyMetric> {
    const values = [
      input.weight_kg,
      input.height_cm,
      input.waist_high_cm,
      input.waist_mid_cm,
      input.hip_cm,
    ];
    if (values.some((v) => !Number.isFinite(v) || v <= 0)) {
      throw new Error('Body metric values must be positive numbers');
    }

    const metric: BodyMetric = {
      ...createBaseMetadata(),
      recorded_at: input.recorded_at,
      weight_kg: input.weight_kg,
      height_cm: input.height_cm,
      waist_high_cm: input.waist_high_cm,
      waist_mid_cm: input.waist_mid_cm,
      hip_cm: input.hip_cm,
    };

    await database.body_metrics.add(metric);
    return metric;
  },

  async getBodyMetricsHistory(database: WinpronexDatabase = db): Promise<BodyMetric[]> {
    const all = await database.body_metrics.toArray();
    return sortBodyMetricsChronologically(all);
  },

  async getLatestBodyMetric(database: WinpronexDatabase = db): Promise<BodyMetric | undefined> {
    const all = await database.body_metrics.toArray();
    const newestFirst = sortBodyMetricsNewestFirst(all);
    return newestFirst[0];
  },

  async softDeleteBodyMetric(id: string, database: WinpronexDatabase = db): Promise<void> {
    await database.body_metrics.update(id, createSoftDeleteMetadata());
  },
};
