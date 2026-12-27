import { hour } from '../../contract/rules.ts';

export function override(raw: string): string | undefined {
    if (raw === '' || raw === 'null') {
        return undefined;
    }
    const invalid = new Error('Invalid update-at. Use HH:MM or never.');
    let value: unknown;
    try {
        value = JSON.parse(raw);
    } catch {
        throw invalid;
    }
    if (typeof value !== 'string' || (value !== 'never' && !hour.test(value))) {
        throw invalid;
    }
    return value;
}

// invariant: a claim is a local date, its month and its day unpadded. A malformed claim cannot permit replay.
export function calendar(date: string): number {
    if (!/^\d{4}-(?:0?[1-9]|1[0-2])-(?:0?[1-9]|[12]\d|3[01])$/u.test(date)) {
        return Number.NaN;
    }
    const [year, month, day] = date.split('-').map(Number);
    return Number(year) * 10_000 + Number(month) * 100 + Number(day);
}

export function windowOf(at: Date, scheduled: string) {
    if (scheduled === 'never') {
        return;
    }
    if (!hour.test(scheduled)) {
        throw new Error('Invalid upkeep hour.');
    }
    const [h, m] = scheduled.split(':').map(Number);
    const minutes = (at.getHours() - Number(h)) * 60 + at.getMinutes() - Number(m);
    if (!Number.isFinite(minutes) || (minutes + 1440) % 1440 >= 5) {
        return;
    }
    const start = new Date(
        at.getFullYear(),
        at.getMonth(),
        at.getDate() - (minutes < 0 ? 1 : 0),
        12,
    );
    return {
        date: [start.getFullYear(), start.getMonth() + 1, start.getDate()].join('-'),
        sunday: start.getDay() === 0,
    };
}
