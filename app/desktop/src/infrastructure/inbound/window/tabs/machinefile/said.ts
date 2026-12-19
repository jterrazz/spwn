import { stamp } from '../../../../../application/fleet/said.ts';

export const lastChecked = (at: number, now: number): string =>
    at === 0 ? 'Not checked yet' : `Last checked ${stamp(at, now)}`;
