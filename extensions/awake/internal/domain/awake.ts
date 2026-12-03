// value: the shortest and the longest term, in minutes.
export const shortest = 1;
export const longest = 24 * 60;

// value: the charge at or under which a Mac on its battery ends every keep-awake and starts none.
export const batteryEnds = 20;

export const errOutOfBounds = new Error('not a length from 1 minute to 24 hours');

const length = /^(?:(?<hours>\d+)h)?(?:(?<minutes>\d+)m)?$/u;
const hourOf = /^until (?<hour>[01]?\d|2[0-3]):(?<minute>[0-5]\d)$/u;

// value: a term as it was asked: a length in seconds, or the hour and the minute of the Mac's own day it ends at.
export type Asked = {
    readonly seconds: number;
    readonly until: boolean;
    readonly hour: number;
    readonly minute: number;
};

// value: the seconds of a day and of a minute.
const day = 24 * 60 * 60;
const minuteLong = 60;

// invariant: a term is hours and minutes, as 30m, 4h or 1h30m, from 1 minute to 24 hours; or `until 18:00`, an hour
// of the Mac's own day, from 00:00 to 23:59. Anything else is out of bounds before anything is read.
export function ask(words: string): Asked {
    const trimmed = words.trim();
    const at = hourOf.exec(trimmed)?.groups;
    if (at !== undefined) {
        return { hour: Number(at.hour), minute: Number(at.minute), seconds: 0, until: true };
    }
    const { hours, minutes } = length.exec(trimmed)?.groups ?? {};
    if (hours === undefined && minutes === undefined) {
        throw errOutOfBounds;
    }
    const total = Number(hours ?? 0) * 60 + Number(minutes ?? 0);
    if (total < shortest || total > longest) {
        throw errOutOfBounds;
    }
    return { hour: 0, minute: 0, seconds: total * minuteLong, until: false };
}

// invariant: a length is its own term, in seconds; an hour ends at its next coming on the Mac's clock, given as the
// seconds past midnight of the Mac's own day: later the same day when it is still to come, the next day when it has
// passed or is now, so the term is never more than a day; one less than a minute away is out of bounds.
export function term(asked: Asked, secondOfDay: number): number {
    if (!asked.until) {
        return asked.seconds;
    }
    const left = ((asked.hour * 60 + asked.minute) * minuteLong - secondOfDay + day) % day;
    const whole = left === 0 ? day : left;
    if (whole < shortest * minuteLong) {
        throw errOutOfBounds;
    }
    return whole;
}

// value: how a Mac is powered, as its power manager said it.
export type Power = {
    readonly battery: boolean;
    readonly percent: number;
    readonly onBattery: boolean;
};

const charge = /^ -InternalBattery-\d+ \(id=\d+\)\t(?<percent>\d+)%;/mu;

// invariant: the source is the first line, `Now drawing from '<source>'`; a battery is a line of its own that says its
// charge. Anything else is no reading.
export function read(output: string): Power {
    const cut = output.indexOf('\n');
    const first = cut === -1 ? output : output.slice(0, cut);
    const rest = cut === -1 ? '' : output.slice(cut + 1);
    const opening = "Now drawing from '";
    if (!first.startsWith(opening) || !first.endsWith("'") || first.length <= opening.length) {
        throw new Error('the power manager named no source');
    }
    const source = first.slice(opening.length, -1);
    const found = charge.exec(rest)?.groups;
    const power: Power = {
        battery: found !== undefined,
        onBattery: source === 'Battery Power',
        percent: Number(found?.percent ?? 0),
    };
    if (power.onBattery && !power.battery) {
        throw new Error('the power manager said it draws from a battery it did not name');
    }
    return power;
}

// value: why a keep-awake may not start, or must end, on a Mac powered so: none when it holds.
export type Why = '' | 'battery-low' | 'no-battery' | 'unplugged';

export const holds: Why = '';
export const noBattery: Why = 'no-battery';
export const unplugged: Why = 'unplugged';
export const batteryLow: Why = 'battery-low';

// invariant: a keep-awake that stays on battery needs a battery; on battery, one not asked to stay there does not
// hold, and none holds at 20 % or less. The same rule refuses a start and ends one that holds.
export function judge(p: Power, battery: boolean): Why {
    if (battery && !p.battery) {
        return noBattery;
    }
    if (p.onBattery && !battery) {
        return unplugged;
    }
    return p.onBattery && p.percent <= batteryEnds ? batteryLow : holds;
}
