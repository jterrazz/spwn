import type { Activity, Rate, Sample } from '../../contract/activity.ts';
import { rate, streak, summary, within } from '../domain/history.ts';

const instant =
    /^(?<year>\d{4})-(?<month>\d{2})-(?<day>\d{2})T(?<hour>\d{2}):(?<minute>\d{2}):(?<second>\d{2})(?:\.\d+)?(?:Z|(?<sign>[+-])(?<east>\d{2}):(?<past>\d{2}))$/u;

function leap(year: number): boolean {
    return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

function daysIn(year: number, month: number): number {
    if (month === 2) {
        return leap(year) ? 29 : 28;
    }
    return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

// value: the days from the first of January 1970 to that day of the proleptic Gregorian calendar, before it negative.
function daysFromEpoch(year: number, month: number, day: number): number {
    const shifted = month <= 2 ? year - 1 : year;
    const era = Math.floor(shifted / 400);
    const ofEra = shifted - era * 400;
    const ofYear = Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1;
    const ofCycle = ofEra * 365 + Math.floor(ofEra / 4) - Math.floor(ofEra / 100) + ofYear;
    return era * 146_097 + ofCycle - 719_468;
}

// value: whether an hour, a minute, a second and the hours and minutes of an offset are each below what RFC 3339 allows.
function clocked(read: readonly [number, number, number, number, number]): boolean {
    const [hour, minute, second, east, past] = read;
    return hour <= 23 && minute <= 59 && second <= 59 && east <= 23 && past <= 59;
}

function refused(at: string): TypeError {
    return new TypeError(
        `parsing time ${JSON.stringify(at)} as "2006-01-02T15:04:05Z07:00": cannot parse it`,
    );
}

// invariant: a moment kept in a sample is read as Go's RFC 3339 reads it, by its own calendar and no clock of the
// host: an upper-case `T` and `Z`, a day the month has, an hour below 24, a minute and a second below 60, an offset
// below 24 hours; its fraction of a second is dropped, so it is counted in whole seconds.
export function moment(at: string): number {
    const parts = instant.exec(at)?.groups;
    if (parts === undefined) {
        throw refused(at);
    }
    const field = (name: string): number => Number(parts[name] ?? '0');
    const [year, month, day, hour, minute, second, east, past] = [
        field('year'),
        field('month'),
        field('day'),
        field('hour'),
        field('minute'),
        field('second'),
        field('east'),
        field('past'),
    ] as const;
    const offset = (east * 60 + past) * 60;
    const dated = month >= 1 && month <= 12 && day >= 1 && day <= daysIn(year, month);
    if (!dated || !clocked([hour, minute, second, east, past])) {
        throw refused(at);
    }
    const seconds = daysFromEpoch(year, month, day) * 86_400 + hour * 3600 + minute * 60 + second;
    return parts.sign === '-' ? seconds + offset : seconds - offset;
}

// value: a moment written as RFC 3339 writes it, in whole seconds, in UTC.
export function written(at: Date): string {
    return at.toISOString().replace(/\.\d{3}Z$/u, 'Z');
}

const said = /^\{"at":"(?<at>[^"\\]+)"/u;

// value: the moment a sample kept as text says first, or undefined when it says none that reads.
function momentOf(raw: string): number | undefined {
    try {
        return moment(said.exec(raw)?.groups?.at ?? '');
    } catch {
        return undefined;
    }
}

// value: a sample that opens as `written` writes its moment, on a day every month has: two such moments are in the
// order of their letters.
const plain =
    /^\{"at":"\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|1\d|2[0-8])T(?:[01]\d|2[0-3])(?::[0-5]\d){2}Z"/u;

// invariant: a day is kept and an hour is shown: only the samples of the span, and the last the verdict is taken on, are
// worth reading. One whose moment does not read is chosen, so that its reading says what is wrong with it.
export function spanned(span: number): (kept: readonly string[]) => readonly string[] {
    return (documents) => {
        const latest = momentOf(documents.at(-1) ?? '');
        if (latest === undefined) {
            return documents;
        }
        const last = documents.length - streak;
        const before = `{"at":"${written(new Date((latest - span) * 1000))}`;
        return documents.filter((raw, index) => {
            if (index >= last) {
                return true;
            }
            if (plain.test(raw)) {
                return raw.slice(0, before.length) > before;
            }
            const at = momentOf(raw);
            return at === undefined || within(at, latest, span);
        });
    };
}

// value: the last samples alone, as many as are asked.
export function newest(many: number): (kept: readonly string[]) => readonly string[] {
    return (documents) => documents.slice(-many);
}

// invariant: a sample is written as its contract says it, its fields in the order the contract holds them, and what
// was not read left out.
export function kept(held: Sample): Sample {
    const { at, busy, cores, disk, memory, received, system, unread, written: wrote } = held;
    return {
        at,
        ...(system === undefined ? {} : { system }),
        ...(cores === undefined ? {} : { cores }),
        ...(busy === undefined ? {} : { busy }),
        ...(memory === undefined ? {} : { memory: { used: memory.used, total: memory.total } }),
        ...(disk === undefined ? {} : { disk: { used: disk.used, total: disk.total } }),
        ...(wrote === undefined ? {} : { written: wrote }),
        ...(received === undefined ? {} : { received }),
        ...(unread === undefined ? {} : { unread }),
    };
}

// invariant: a rate is taken between two samples kept in a row, each having read both counts; a gap between them, or
// a count that went back, gives none.
function rated(before: Sample | undefined, after: Sample, between: number): Rate | undefined {
    if (
        before?.written === undefined ||
        before.received === undefined ||
        after.written === undefined ||
        after.received === undefined
    ) {
        return undefined;
    }
    const wrote = rate(before.written, after.written, between);
    const came = rate(before.received, after.received, between);
    return wrote === undefined || came === undefined
        ? undefined
        : { at: after.at, written: wrote, received: came };
}

type Figures = Pick<
    Activity,
    'cores' | 'disk' | 'memory' | 'now' | 'received' | 'system' | 'written'
>;

function figuresOf(held: Sample): Figures {
    return {
        ...(held.system === undefined ? {} : { system: held.system }),
        ...(held.cores === undefined ? {} : { cores: held.cores }),
        ...(held.busy === undefined ? {} : { now: held.busy }),
        ...(held.memory === undefined ? {} : { memory: held.memory }),
        ...(held.disk === undefined ? {} : { disk: held.disk }),
    };
}

// value: what a reading holds of the samples kept, within a span counted back from the newest: the samples, the
// rates between two in a row, how busy each read one was, and the figures of the last read.
export type Inside = {
    readonly busy: readonly number[];
    readonly figures: Figures;
    readonly rates: readonly Rate[];
    readonly samples: readonly Sample[];
    readonly stopped?: boolean;
};

// invariant: a machine that is stopped has no figure of now: what it is stays, with what its samples date.
export function resting(taken: Inside): Inside {
    const { cores, system } = taken.figures;
    return {
        ...taken,
        figures: {
            ...(system === undefined ? {} : { system }),
            ...(cores === undefined ? {} : { cores }),
        },
        stopped: true,
    };
}

// invariant: the figures are those of the last sample read in the span, and what it wrote and received those of the
// rate that ends at the last sample, when the sample before it was read too.
export function inside(history: readonly Sample[], span: number): Inside {
    const last = history.at(-1);
    const latest = last === undefined ? 0 : moment(last.at);
    const samples: Sample[] = [];
    const rates: Rate[] = [];
    const busy: number[] = [];
    let figures: Figures = {};
    let before: Sample | undefined;
    let then = 0;
    for (const each of history.map(kept)) {
        const at = moment(each.at);
        if (!within(at, latest, span)) {
            continue;
        }
        samples.push(each);
        if (each.busy !== undefined) {
            busy.push(each.busy);
            figures = figuresOf(each);
        }
        const moved = rated(before, each, at - then);
        if (moved !== undefined) {
            rates.push(moved);
            figures = { ...figures, received: moved.received, written: moved.written };
        }
        before = each;
        then = at;
    }
    return { busy, figures, rates, samples };
}

// invariant: a reading is its figures, its peak and mean when a sample was read, then its samples and its rates.
export function activityOf(machine: string, span: string, taken: Inside): Activity {
    const summed = summary(taken.busy);
    const { cores, disk, memory, now, received, system, written: wrote } = taken.figures;
    return {
        machine,
        span,
        ...(taken.stopped === true ? { stopped: true } : {}),
        ...(system === undefined ? {} : { system }),
        ...(cores === undefined ? {} : { cores }),
        ...(now === undefined ? {} : { now }),
        ...(summed === undefined ? {} : { peak: summed.peak, mean: summed.mean }),
        ...(memory === undefined ? {} : { memory }),
        ...(disk === undefined ? {} : { disk }),
        ...(wrote === undefined ? {} : { written: wrote }),
        ...(received === undefined ? {} : { received }),
        samples: taken.samples,
        rates: taken.rates,
    };
}
