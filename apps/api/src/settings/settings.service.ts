import { Injectable } from '@nestjs/common';
import { defaultSettings, SETTING_KEYS, settingProblem, type SettingKey, type SettingValues } from '@buildom/shared';
import { badRequest } from '../common/errors';
import { PrismaService } from '../common/prisma.service';

const CACHE_MS = 30_000;

/** Business rules staff edit in the admin panel. Definitions live in packages/shared. */
@Injectable()
export class SettingsService {
  private cache: { at: number; values: SettingValues } | null = null;

  constructor(private readonly prisma: PrismaService) {}

  async all(): Promise<SettingValues> {
    if (this.cache && Date.now() - this.cache.at < CACHE_MS) return this.cache.values;
    const rows = await this.prisma.appSetting.findMany();
    const values = defaultSettings() as Record<SettingKey, unknown>;
    for (const row of rows) {
      const key = row.key as SettingKey;
      // Ignore rows for settings that were removed or whose limits changed since.
      if (SETTING_KEYS.includes(key) && settingProblem(key, row.value) === null) values[key] = row.value;
    }
    this.cache = { at: Date.now(), values: values as SettingValues };
    return this.cache.values;
  }

  async get<K extends SettingKey>(key: K): Promise<SettingValues[K]> {
    return (await this.all())[key];
  }

  /** Validates and saves a set of changes. Returns only what actually changed, for the audit log. */
  async update(patch: Record<string, unknown>, staffId: string) {
    const current = await this.all();
    const changes: { key: SettingKey; from: number | boolean; to: number | boolean }[] = [];
    for (const [rawKey, value] of Object.entries(patch)) {
      const key = rawKey as SettingKey;
      if (!SETTING_KEYS.includes(key)) throw badRequest('UNKNOWN_SETTING', 'common.somethingWrong', { [rawKey]: 'Unknown setting.' });
      const problem = settingProblem(key, value);
      if (problem) throw badRequest('INVALID_SETTING', 'common.somethingWrong', { [key]: problem });
      if (current[key] !== value) changes.push({ key, from: current[key], to: value as number | boolean });
    }
    const next = { ...current, ...patch } as SettingValues;
    if (next.maxHourlyRate > 0 && next.minHourlyRate > next.maxHourlyRate) {
      throw badRequest('INVALID_SETTING', 'common.somethingWrong', {
        maxHourlyRate: 'Highest hourly rate must be more than the lowest.',
      });
    }
    await this.prisma.$transaction(
      changes.map((c) =>
        this.prisma.appSetting.upsert({
          where: { key: c.key },
          create: { key: c.key, value: c.to, updatedById: staffId },
          update: { value: c.to, updatedById: staffId },
        }),
      ),
    );
    this.cache = null;
    return changes;
  }
}
