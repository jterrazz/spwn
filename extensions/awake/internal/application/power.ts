import type { Context, Machine, Ran } from '@spwn/core/extension';

import {
    batteryLow as batteryLowMode,
    followsItsMac,
    noBattery as noBatteryMode,
    notAMac,
    outOfBounds,
    unplugged as unpluggedMode,
    unreadable,
} from '../../contract/awake.ts';
import { batteryLow, noBattery, read, term, unplugged } from '../domain/awake.ts';
import type { Asked, Power, Why } from '../domain/awake.ts';

const battery = ['pmset', '-g', 'batt'];
const clock = ['date', '-u', '+%Y-%m-%dT%H:%M:%SZ'];
const zone = ['date', '+%z'];

// value: the exit of a shell asked for a program it does not have: a machine with no `pmset` is no Mac.
const noProgram = 127;

const instantSaid = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/u;
const offsetSaid = /^(?<sign>[+-])(?<hours>\d{2})(?<minutes>\d{2})$/u;

// invariant: on the Mac the engine runs on, `caffeinate` watches the engine's process, so the Mac lets the hold go
// when the engine ends with no word, killed by SIGKILL or crashed; elsewhere it holds for its term alone.
export function hold(engine: number, seconds: number): readonly string[] {
    return engine > 0
        ? ['caffeinate', '-i', '-w', String(engine), '-t', String(seconds)]
        : ['caffeinate', '-i', '-t', String(seconds)];
}

// value: the refusal of a start on a Mac powered so, none when it holds.
export function refuse(why: Why, name: string): void {
    if (why === noBattery) {
        throw noBatteryMode.of(name);
    }
    if (why === unplugged) {
        throw unpluggedMode.of(name);
    }
    if (why === batteryLow) {
        throw batteryLowMode.of(name);
    }
}

async function ran(
    context: Context,
    machine: Machine,
    command: readonly string[],
    what: string,
): Promise<Ran> {
    let answered: Ran;
    try {
        answered = await machine.run(context, ...command);
    } catch (error) {
        throw unreadable.because(`${machine.name()}: ${what}`, error);
    }
    if (answered.exit !== 0) {
        throw unreadable.of(`${machine.name()}: ${what} answered exit ${String(answered.exit)}`);
    }
    return answered;
}

// invariant: a virtual machine a Mac runs follows that Mac, and is refused before anything runs in it, whatever power
// manager it answers with; a machine that has no power manager of a Mac is no Mac, and is refused; one whose power
// manager does not answer as a Mac's does is unread.
export async function power(context: Context, machine: Machine): Promise<Power> {
    const name = machine.name();
    if (machine.guest()) {
        throw followsItsMac.of(name);
    }
    let answered: Ran;
    try {
        answered = await machine.run(context, ...battery);
    } catch (error) {
        throw notAMac.because(name, error);
    }
    if (answered.exit === noProgram) {
        throw notAMac.of(name);
    }
    if (answered.exit !== 0) {
        throw unreadable.of(
            `${name}: \`${battery.join(' ')}\` answered exit ${String(answered.exit)}`,
        );
    }
    try {
        return read(answered.output);
    } catch (error) {
        throw unreadable.because(name, error);
    }
}

// value: the moment the Mac's clock says, in milliseconds since the epoch.
export async function now(context: Context, machine: Machine): Promise<number> {
    const answered = await ran(context, machine, clock, 'its clock');
    const said = answered.output.trim();
    const at = instantSaid.test(said) ? Date.parse(said) : Number.NaN;
    if (Number.isNaN(at)) {
        throw unreadable.because(
            `${machine.name()}: its clock`,
            new Error(`parsing time ${JSON.stringify(said)} as RFC 3339`),
        );
    }
    return at;
}

async function offsetOf(context: Context, machine: Machine): Promise<number> {
    const answered = await ran(context, machine, zone, 'its time zone');
    const said = answered.output.trim();
    const parts = offsetSaid.exec(said)?.groups;
    if (parts === undefined) {
        throw unreadable.because(
            `${machine.name()}: its time zone`,
            new Error(`parsing time ${JSON.stringify(said)} as "-0700"`),
        );
    }
    const minutes = Number(parts.hours) * 60 + Number(parts.minutes);
    return (parts.sign === '-' ? -1 : 1) * minutes * 60_000;
}

// invariant: an hour is read on the Mac's own day, in its time zone, which its clock says as an offset from UTC; a
// length needs no zone, and none is read for it.
export async function termOf(
    context: Context,
    machine: Machine,
    asked: { readonly at: number; readonly term: Asked; readonly words: string },
): Promise<number> {
    const shifted = asked.term.until ? asked.at + (await offsetOf(context, machine)) : asked.at;
    const day = new Date(shifted);
    try {
        return term(
            asked.term,
            day.getUTCHours() * 3600 + day.getUTCMinutes() * 60 + day.getUTCSeconds(),
        );
    } catch {
        throw outOfBounds.of(`${asked.words}: less than a minute away`);
    }
}
