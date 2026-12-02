// value: a time as Go's `time.Parse` reads it through one of go-yaml's four layouts, held as its parts.
type Parts = {
    readonly year: number;
    readonly month: number;
    readonly day: number;
    readonly hour: number;
    readonly minute: number;
    readonly second: number;
    readonly fraction: string;
    readonly offset: number;
};

// value: a date, a date and a time with a zone after `T` or `t`, or a date and a time with none after a space, as
// go-yaml's `allowedTimestampFormats` list them: `2006-1-2T15:4:5.999999999Z07:00`, the same with `t`,
// `2006-1-2 15:4:5.999999999` and `2006-1-2`. A field of one or two digits is read greedily, as Go's `getnum` reads
// it; a fraction is `.` or `,` and any digits; a zone is `Z` or a sign and two digits, `:`, two digits.
const dated = /^(?<year>\d{4})-(?<month>\d\d?)-(?<day>\d\d?)$/u;
const timed =
    /^(?<year>\d{4})-(?<month>\d\d?)-(?<day>\d\d?)(?<split>[Tt]| +)(?<hour>\d\d?):(?<minute>\d\d?):(?<second>\d\d?)(?:[.,](?<fraction>\d+))?(?<zone>Z|[+-]\d\d:\d\d)?$/u;

function daysIn(month: number, year: number): number {
    if (month === 2) {
        const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
        return leap ? 29 : 28;
    }
    return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

// value: the minutes east of UTC a zone says, or null for a zone Go refuses: an hour past 24 or a minute past 60.
function offsetOf(zone: string): null | number {
    if (zone === 'Z') {
        return 0;
    }
    const hours = Number(zone.slice(1, 3));
    const minutes = Number(zone.slice(4, 6));
    if (hours > 24 || minutes > 60) {
        return null;
    }
    return (zone.startsWith('-') ? -1 : 1) * (hours * 60 + minutes);
}

function partsOf(written: string): null | Parts {
    const day = dated.exec(written)?.groups;
    if (day !== undefined) {
        return {
            day: Number(day.day),
            fraction: '',
            hour: 0,
            minute: 0,
            month: Number(day.month),
            offset: 0,
            second: 0,
            year: Number(day.year),
        };
    }
    const at = timed.exec(written)?.groups;
    if (at === undefined) {
        return null;
    }
    const zoned = !(at.split ?? '').startsWith(' ');
    if (zoned !== (at.zone !== undefined)) {
        return null;
    }
    const offset = offsetOf(at.zone ?? 'Z');
    if (offset === null) {
        return null;
    }
    return {
        day: Number(at.day),
        fraction: (at.fraction ?? '').slice(0, 9),
        hour: Number(at.hour),
        minute: Number(at.minute),
        month: Number(at.month),
        offset,
        second: Number(at.second),
        year: Number(at.year),
    };
}

function two(number: number): string {
    return String(number).padStart(2, '0');
}

// invariant: a time is written as Go's `Time.MarshalJSON` writes it, RFC 3339 with nanoseconds: its own wall clock
// and zone, the fraction with no zero at its end, and `Z` for an offset of none; an offset of 24 hours or more is the
// error Go answers.
function marshalled(parts: Parts): string {
    const fraction = parts.fraction.padEnd(9, '0').replace(/0+$/u, '');
    const sign = parts.offset < 0 ? '-' : '+';
    const east = Math.abs(parts.offset);
    if (east >= 24 * 60) {
        throw new Error('Time.MarshalJSON: timezone hour outside of range [0,23]');
    }
    const zone =
        parts.offset === 0 ? 'Z' : `${sign}${two(Math.floor(east / 60))}:${two(east % 60)}`;
    const date = `${String(parts.year).padStart(4, '0')}-${two(parts.month)}-${two(parts.day)}`;
    const clock = `${two(parts.hour)}:${two(parts.minute)}:${two(parts.second)}`;
    return `${date}T${clock}${fraction === '' ? '' : `.${fraction}`}${zone}`;
}

// value: the text Go's JSON writes for a scalar go-yaml reads as a time, or null for one it reads as no time: four
// digits and a dash first, then a layout of go-yaml's, every field within its range.
export function timeOf(text: string): null | string {
    const parts = partsOf(text);
    if (parts === null) {
        return null;
    }
    const within =
        parts.month >= 1 &&
        parts.month <= 12 &&
        parts.day >= 1 &&
        parts.day <= daysIn(parts.month, parts.year) &&
        parts.hour <= 23 &&
        parts.minute <= 59 &&
        parts.second <= 59;
    return within ? marshalled(parts) : null;
}
