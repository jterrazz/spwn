import type { Context, Machine, Ran } from '@spwn/core/extension';

import {
    batteryLow as batteryLowMode,
    followsItsMac,
    lidNotHeld,
    lidRefused,
    noBattery as noBatteryMode,
    notAMac,
    notKept,
    outOfBounds,
    say,
    unplugged as unpluggedMode,
    unreadable,
} from '../../contract/awake.ts';
import type { Awake as Shown } from '../../contract/awake.ts';
import { ask, batteryLow, holds, judge, noBattery, read, term, unplugged } from '../domain/awake.ts';
import type { Asked, Power } from '../domain/awake.ts';

const battery = ['pmset', '-g', 'batt'];
const clock = ['date', '-u', '+%Y-%m-%dT%H:%M:%SZ'];
const zone = ['date', '+%z'];

// value: the exit of a shell asked for a program it does not have: a machine with no `pmset` is no Mac.
const noProgram = 127;

// value: the history of why each keep-awake of a machine ended, the newest last.
export const ends = 'ends';

// value: the record of the lid of a machine, its last word alone: whether a hold of the lid may still be set, written
// before the lid is held and again once it sleeps again.
export const lid = 'lid';

const lidHeld = '{"held":true}';
const lidFree = '{"held":false}';

// value: the plans of admin steps the extension declares, which the engine alone runs, each asked and given back on
// its own: the one that holds the lid, and the one that lets it sleep again.
export const holdLid = 'hold-lid';
export const freeLid = 'free-lid';

// value: what a refused or failed hold of the lid says when a keep-awake that held the lid was let go before it asked.
const letGo = 'the keep-awake that held the lid was let go first';

// value: one keep-awake that holds on a machine: when it ends, the term it was asked for, whether it stays on battery,
// and what lets the Mac sleep again.
type Session = {
    readonly until: number;
    readonly asked: number;
    readonly battery: boolean;
    readonly lid: boolean;
    readonly stop: () => void;
    readonly done: Promise<void>;
};

// value: a context that ends when its parent ends or when the function handed with it is called.
function withCancel(context: Context): readonly [Context, () => void] {
    const ended = new AbortController();
    return [
        { signal: AbortSignal.any([context.signal, ended.signal]), values: context.values },
        () => {
            ended.abort();
        },
    ];
}

// value: a context that keeps the values of its parent and never ends with it.
function withoutCancel(context: Context): Context {
    return { signal: new AbortController().signal, values: context.values };
}

function joined(...errors: readonly unknown[]): Error | undefined {
    const held = errors.filter((one) => one !== undefined);
    return held.length === 0
        ? undefined
        : new Error(held.map((one) => (one instanceof Error ? one.message : String(one))).join('\n'));
}

async function attempt(act: () => Promise<void>): Promise<unknown> {
    try {
        await act();
        return undefined;
    } catch (error) {
        return error;
    }
}

// invariant: on the Mac the engine runs on, `caffeinate` watches the engine's process, so the Mac lets the hold go
// when the engine ends with no word, killed by SIGKILL or crashed; elsewhere it holds for its term alone.
function hold(engine: number, seconds: number): readonly string[] {
    return engine > 0
        ? ['caffeinate', '-i', '-w', String(engine), '-t', String(seconds)]
        : ['caffeinate', '-i', '-t', String(seconds)];
}

async function ran(context: Context, machine: Machine, command: readonly string[], what: string): Promise<Ran> {
    try {
        return await machine.run(context, ...command);
    } catch (error) {
        throw unreadable.because(`${machine.name()}: ${what}`, error);
    }
}

function instant(said: string): number {
    const at = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/u.test(said)
        ? Date.parse(said)
        : Number.NaN;
    if (Number.isNaN(at)) {
        throw new TypeError(`parsing time ${JSON.stringify(said)} as RFC 3339`);
    }
    return at;
}

function offset(said: string): number {
    const parts = /^([+-])(\d{2})(\d{2})$/u.exec(said);
    if (parts === null) {
        throw new TypeError(`parsing time ${JSON.stringify(said)} as "-0700"`);
    }
    const [, sign, hours, minutes] = parts;
    return (sign === '-' ? -1 : 1) * (Number(hours) * 60 + Number(minutes)) * 60_000;
}

// value: the keep-awakes held while the program runs, by machine: a keep-awake lasts while the program that asked it
// is open, and ends with it. `start` runs the hold beside the call that asked it.
export class Awake {
    start: (hold: () => Promise<void>) => Promise<void> | undefined = (holding) => {
        void holding();
        return undefined;
    };

    readonly #held = new Map<string, Session>();

    async show(context: Context, machine: Machine, _input: unknown): Promise<Shown> {
        const power = await this.#power(context, machine);
        const now = await this.#now(context, machine);
        return await this.#answer(machine.name(), power, now);
    }

    // invariant: a keep-awake is refused before anything runs in a guest of a Mac, whose sleep is its Mac's, so no plan
    // of root is ever asked there, and when the Mac is powered so that it would not hold; a new one replaces the one
    // that held, and holds the Mac by `caffeinate` for its term, which lets go when the term is reached, the
    // keep-awake ends, or the context of the call ends, which the engine ends as it shuts down. One asked with the lid
    // closed asks the engine for its declared plan that holds the lid, run through the one port of root, before the one
    // that held is let go: a refusal is the port's, in its words, and leaves a keep-awake that held without the lid as
    // it was. A keep-awake that holds the lid already is let go first, its lid asleep again through its own plan, so
    // that the plan that lets it sleep never runs after the new hold, nor while it is asked: a refusal then leaves
    // nothing held, and its sentence says the one that held was let go.
    async keep(
        context: Context,
        machine: Machine,
        input: { readonly battery: string; readonly for: string; readonly lid: string },
    ): Promise<Shown> {
        const name = machine.name();
        if (machine.guest()) {
            throw followsItsMac.of(name);
        }
        let asked: Asked;
        try {
            asked = ask(input.for);
        } catch {
            throw outOfBounds.of(input.for);
        }
        const stays = input.battery === 'true';
        const power = await this.#power(context, machine);
        this.#refuse(judge(power, stays), name);
        const now = await this.#now(context, machine);
        const seconds = await this.#term(context, machine, input.for, asked, now);
        const lidded = input.lid === 'true';
        if (lidded) {
            let said = name;
            if (this.#held.get(name)?.lid === true) {
                await this.#end(name);
                said += `: ${letGo}`;
            }
            await this.#holdLid(context, machine, said);
        }
        await this.#end(name);
        const [held, stop] = withCancel(context);
        let finished = (): void => undefined;
        const done = new Promise<void>((resolve) => {
            finished = resolve;
        });
        this.#held.set(name, {
            asked: seconds,
            battery: stays,
            done,
            lid: lidded,
            stop,
            until: now + seconds * 1000,
        });
        await this.start(async () => {
            try {
                await attempt(async () => {
                    await machine.run(held, ...hold(machine.engine(), seconds));
                });
                if (lidded) {
                    await attempt(async () => {
                        await this.#letLid(withoutCancel(held), machine);
                    });
                }
            } finally {
                finished();
            }
        });
        return await this.#answer(name, power, now);
    }

    async off(context: Context, machine: Machine, _input: unknown): Promise<Shown> {
        const power = await this.#power(context, machine);
        const now = await this.#now(context, machine);
        if ((await this.#holding(machine.name(), now)) === undefined) {
            throw notKept.of(machine.name());
        }
        await this.#end(machine.name());
        return await this.#answer(machine.name(), power, now);
    }

    // invariant: as the engine opens, a lid its record says may still be held, by an engine killed before it let it
    // go, is let sleep again once, through the one port of root, and the record cleared; a record that says nothing is
    // held asks nothing.
    async opens(context: Context, machine: Machine): Promise<void> {
        if (this.#held.has(machine.name())) {
            return;
        }
        const said = await machine.history(context, lid);
        if (said.at(-1) !== lidHeld) {
            return;
        }
        await this.#letLid(context, machine);
    }

    // invariant: as the engine ends, every keep-awake ends whole before it returns: each hold is let go and, when it
    // held the lid, the lid sleeps again through the port of root, which the engine waits for before it exits.
    async ends(_context: Context): Promise<void> {
        for (const name of [...this.#held.keys()]) {
            await this.#end(name);
        }
    }

    // invariant: at each beat, a keep-awake whose term is reached is forgotten, and one the Mac's power no longer lets
    // hold ends, its reason remembered; a machine nothing holds is not asked anything.
    async guard(context: Context, machine: Machine, at: Date): Promise<void> {
        const name = machine.name();
        const held = this.#held.get(name);
        if (held === undefined) {
            return;
        }
        if (at.getTime() >= held.until) {
            await this.#end(name);
            await this.#remember(context, machine, 'term');
            return;
        }
        const why = judge(await this.#power(context, machine), held.battery);
        if (why !== holds) {
            await this.#end(name);
            await this.#remember(context, machine, why);
        }
    }

    // value: what the page says on the overview: whether the Mac is kept, and for how long still; a machine that did
    // not say is not read, and a machine that is no Mac follows its Mac.
    async brief(context: Context, machine: Machine): Promise<string> {
        let shown: Shown;
        try {
            shown = await this.show(context, machine, {});
        } catch (error) {
            const said = error instanceof Error ? error.message : '';
            return said.startsWith(`${notAMac.code}:`) || said.startsWith(`${followsItsMac.code}:`)
                ? 'Follows its Mac'
                : 'Not read';
        }
        return shown.kept === undefined || shown.kept === null
            ? 'Sleeps normally'
            : `Awake · ${say(shown.kept.left)} left`;
    }

    #refuse(why: string, name: string): void {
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

    // invariant: the engine runs the plan that holds the lid and gives its authorization back at once, so no plan holds
    // root while the keep-awake lasts; the record that the lid may be held is written before the step runs, so an
    // engine killed while it holds leaves it said. A step that fails lets the lid sleep again through its own plan,
    // and the keep-awake is refused, nothing held.
    async #holdLid(context: Context, machine: Machine, said: string): Promise<void> {
        let plan: Awaited<ReturnType<Machine['root']>>;
        try {
            plan = await machine.root(context, holdLid);
        } catch (error) {
            throw lidRefused.because(said, error);
        }
        try {
            await machine.remember(context, lid, lidHeld);
        } catch (error) {
            await attempt(async () => {
                await plan.end(context);
            });
            throw lidNotHeld.because(said, error);
        }
        const failing = await attempt(async () => {
            await plan.run(context);
        });
        const ending = await attempt(async () => {
            await plan.end(context);
        });
        const failed = joined(failing, ending);
        if (failed !== undefined) {
            await attempt(async () => {
                await this.#letLid(context, machine);
            });
            throw lidNotHeld.because(said, failed);
        }
    }

    // invariant: the lid sleeps again through its own plan, asked of the owner on its own, since no authorization
    // outlives the plan it was given for; the record is cleared only once the plan ran and gave its authorization back.
    async #letLid(context: Context, machine: Machine): Promise<void> {
        let plan: Awaited<ReturnType<Machine['root']>>;
        try {
            plan = await machine.root(context, freeLid);
        } catch (error) {
            throw lidRefused.because(machine.name(), error);
        }
        const failing = await attempt(async () => {
            await plan.run(context);
        });
        const ending = await attempt(async () => {
            await plan.end(context);
        });
        const failed = joined(failing, ending);
        if (failed !== undefined) {
            throw lidNotHeld.because(machine.name(), failed);
        }
        await machine.remember(context, lid, lidFree);
    }

    async #answer(name: string, power: Power, now: number): Promise<Shown> {
        const held = await this.#holding(name, now);
        return {
            machine: name,
            battery: power.battery,
            percent: power.percent,
            'on-battery': power.onBattery,
            kept:
                held === undefined
                    ? null
                    : {
                          for: held.asked,
                          left: Math.trunc((held.until - now) / 1000),
                          battery: held.battery,
                          lid: held.lid,
                      },
        };
    }

    // invariant: a keep-awake whose term the clock has reached holds no more, and is let go.
    async #holding(name: string, now: number): Promise<Session | undefined> {
        const held = this.#held.get(name);
        if (held !== undefined && now >= held.until) {
            await this.#end(name);
            return undefined;
        }
        return held;
    }

    // invariant: a keep-awake ends whole before anything follows it: its hold is let go and, when it held the lid, the
    // lid sleeps again, so a new keep-awake never holds the lid while an older one still lets it go.
    async #end(name: string): Promise<void> {
        const held = this.#held.get(name);
        if (held === undefined) {
            return;
        }
        this.#held.delete(name);
        held.stop();
        await held.done;
    }

    async #remember(context: Context, machine: Machine, why: string): Promise<void> {
        await machine.remember(context, ends, JSON.stringify({ why }));
    }

    // invariant: a virtual machine a Mac runs follows that Mac, and is refused before anything runs in it, whatever
    // power manager it answers with; a machine that has no power manager of a Mac is no Mac, and is refused; one whose
    // power manager does not answer as a Mac's does is unread.
    async #power(context: Context, machine: Machine): Promise<Power> {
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
            throw unreadable.of(`${name}: \`${battery.join(' ')}\` answered exit ${String(answered.exit)}`);
        }
        try {
            return read(answered.output);
        } catch (error) {
            throw unreadable.because(name, error);
        }
    }

    // invariant: an hour is read on the Mac's own day, in its time zone, which its clock says as an offset from UTC; a
    // length needs no zone, and none is read for it.
    async #term(context: Context, machine: Machine, words: string, asked: Asked, now: number): Promise<number> {
        const name = machine.name();
        let shifted = now;
        if (asked.until) {
            const answered = await ran(context, machine, zone, 'its time zone');
            if (answered.exit !== 0) {
                throw unreadable.of(`${name}: its time zone answered exit ${String(answered.exit)}`);
            }
            try {
                shifted = now + offset(answered.output.trim());
            } catch (error) {
                throw unreadable.because(`${name}: its time zone`, error);
            }
        }
        const at = new Date(shifted);
        try {
            return term(asked, at.getUTCHours() * 3600 + at.getUTCMinutes() * 60 + at.getUTCSeconds());
        } catch {
            throw outOfBounds.of(`${words}: less than a minute away`);
        }
    }

    async #now(context: Context, machine: Machine): Promise<number> {
        const name = machine.name();
        const answered = await ran(context, machine, clock, 'its clock');
        if (answered.exit !== 0) {
            throw unreadable.of(`${name}: its clock answered exit ${String(answered.exit)}`);
        }
        try {
            return instant(answered.output.trim());
        } catch (error) {
            throw unreadable.because(`${name}: its clock`, error);
        }
    }
}
