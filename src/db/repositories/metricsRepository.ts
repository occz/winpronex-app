import type { BodyMetric } from '../../domain/types';
import { db, type WinpronexDatabase } from '../database';
import {
  bodyMetricsRepository,
  type AddBodyMetricInput,
} from './bodyMetricsRepository';

export type CreateBodyMetricInput = AddBodyMetricInput;

export const metricsRepository = {
  async getAllActive(database: WinpronexDatabase = db): Promise<BodyMetric[]> {
    const chronological = await bodyMetricsRepository.getBodyMetricsHistory(database);
    return chronological.reverse();
  },

  async getLatest(database: WinpronexDatabase = db): Promise<BodyMetric | undefined> {
    return bodyMetricsRepository.getLatestBodyMetric(database);
  },

  async create(
    input: CreateBodyMetricInput,
    database: WinpronexDatabase = db,
  ): Promise<BodyMetric> {
    return bodyMetricsRepository.addBodyMetric(input, database);
  },

  async softDelete(id: string, database: WinpronexDatabase = db): Promise<void> {
    return bodyMetricsRepository.softDeleteBodyMetric(id, database);
  },
};
