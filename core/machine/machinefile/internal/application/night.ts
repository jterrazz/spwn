import type { Night } from '../../contract/documents.ts';
import { badNightly } from '../../contract/modes.ts';

const hour = /^(?:[01]\d|2[0-3]):[0-5]\d$/u;

// invariant: the hour of a nightly update is a time of day as HH:MM, from 00:00 to 23:59, and nothing else.
export function hourOf(said: string): void {
    if (!hour.test(said)) {
        throw badNightly.of(said);
    }
}

// value: the last time the hour came, at or before `at`, in the time zone of this computer, as the engine's clock
// tells it.
function lastNight(said: string, at: Date): Date {
    const [hours, minutes] = said.split(':').map(Number);
    const night = new Date(at.getFullYear(), at.getMonth(), at.getDate(), hours, minutes);
    if (night.getTime() > at.getTime()) {
        night.setDate(night.getDate() - 1);
    }
    return night;
}

function twoDigits(value: number): string {
    return String(Math.trunc(value)).padStart(2, '0');
}

// value: a moment as Go's `time.RFC3339` writes it in the time zone of this computer: to the second, with its offset.
export function rfc3339(moment: Date): string {
    const offset = -moment.getTimezoneOffset();
    const zone =
        offset === 0
            ? 'Z'
            : `${offset > 0 ? '+' : '-'}${twoDigits(Math.abs(offset) / 60)}:${twoDigits(Math.abs(offset) % 60)}`;
    return `${String(moment.getFullYear()).padStart(4, '0')}-${twoDigits(moment.getMonth() + 1)}-${twoDigits(moment.getDate())}T${twoDigits(moment.getHours())}:${twoDigits(moment.getMinutes())}:${twoDigits(moment.getSeconds())}${zone}`;
}

// invariant: a night is taken once. The first time a machine's hour is read, at any time of the day, the night that
// last came is taken as passed, so setting the hour runs nothing; from then on, each time the hour comes again it is
// taken, and nights missed while the engine was not running are taken as one, at the first beat after it runs again.
export function due(
    said: string,
    last: Night | undefined,
    at: Date,
): { readonly night: Date; readonly seen: boolean; readonly taken: boolean } {
    const night = lastNight(said, at);
    if (last?.hour !== said) {
        return { night, seen: true, taken: false };
    }
    const before = Date.parse(last.at);
    if (Number.isNaN(before)) {
        return { night, seen: true, taken: false };
    }
    return night.getTime() > before
        ? { night, seen: true, taken: true }
        : { night, seen: false, taken: false };
}
