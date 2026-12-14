import { stamp } from '../../../../../application/fleet/said.ts';

export const lastChecked = (at: number, now: number): string => `Last checked ${stamp(at, now)}`;
