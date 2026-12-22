import type { Context, Machine } from '@spwn/core/extension';

import {
    followsItsMac,
    lidStillHeld,
    notAMac,
    notKept,
    outOfBounds,
    say,
} from '../../contract/awake.ts';
import type { Awake as Shown } from '../../contract/awake.ts';
import { ask, holds, judge } from '../domain/awake.ts';
import type { Asked, Power } from '../domain/awake.ts';
import { attempt, holdTheLid, letLid, lid, lidHeld } from './lid.ts';
import { hold, now, power, refuse, termOf } from './power.ts';

export { freeLid, holdLid, lid, lidOwed } from './lid.ts';

// value: the history of why each keep-awake of a machine ended, the newest last.
export const ends = 'ends';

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

// value: a hold begun: what ends once it let the Mac go, which the keep-awake keeps to wait for at its end.
export type Begun = { readonly done: Promise<void> };

// value: a hold run beside the call that asked it, which the call keeps and does not wait for now.
async function beside(holding: () => Promise<void>): Promise<Begun> {
    return await Promise.resolve({ done: holding() });
}

// value: a term as it was asked, out of bounds before anything is read.
function asking(words: string): Asked {
    try {
        return ask(words);
    } catch {
        throw outOfBounds.of(words);
    }
}

type KeepInput = { readonly battery: string; readonly for: string; readonly lid: string };

// value: the keep-awakes held while the program runs, by machine: a keep-awake lasts while the program that asked it
// is open, and ends with it. `start` runs the hold beside the call that asked it.
export class Awake {
    start: (hold: () => Promise<void>) => Promise<Begun> = beside;

    readonly #held = new Map<string, Session>();

    async show(context: Context, machine: Machine, _input: unknown): Promise<Shown> {
        const read = await power(context, machine);
        const clock = await now(context, machine);
        const at = machine.now().toISOString();
        return { ...(await this.#answer(machine.name(), read, clock)), at };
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
    async keep(context: Context, machine: Machine, input: KeepInput): Promise<Shown> {
        const name = machine.name();
        if (machine.guest()) {
            throw followsItsMac.of(name);
        }
        const asked = asking(input.for);
        const stays = input.battery === 'true';
        const read = await power(context, machine);
        refuse(judge(read, stays), name);
        const at = await now(context, machine);
        const seconds = await termOf(context, machine, { at, term: asked, words: input.for });
        const lidded = input.lid === 'true';
        if (lidded) {
            await this.#lidFirst(context, machine);
        }
        await this.#end(name);
        const [held, stop] = withCancel(context);
        const { done } = await this.start(async () => {
            await attempt(async () => {
                await machine.run(held, ...hold(machine.engine(), seconds));
            });
            if (lidded) {
                await attempt(async () => {
                    await letLid(withoutCancel(held), machine);
                });
            }
        });
        this.#held.set(name, {
            asked: seconds,
            battery: stays,
            done,
            lid: lidded,
            stop,
            until: at + seconds * 1000,
        });
        return await this.#answer(name, read, at);
    }

    async off(context: Context, machine: Machine, _input: unknown): Promise<Shown> {
        const read = await power(context, machine);
        const at = await now(context, machine);
        await this.#holding(machine.name(), at);
        if (!(await this.#freed(context, machine))) {
            throw notKept.of(machine.name());
        }
        return await this.#answer(machine.name(), read, at);
    }

    // invariant: as the engine opens, a lid its record says may still be held, by an engine killed before it let it
    // go, is let sleep again once, through the one port of root, and the record cleared; a record that says nothing is
    // held asks nothing.
    async opens(context: Context, machine: Machine): Promise<void> {
        if (this.#held.has(machine.name())) {
            return;
        }
        const said = await machine.history(context, lid);
        if (said.at(-1) === lidHeld) {
            await letLid(context, machine);
        }
    }

    // invariant: as its switch turns off, only that machine's hold is let go.
    readonly leaves = async (context: Context, machine: Machine): Promise<void> => {
        await this.#freed(context, machine);
    };

    // invariant: as the engine ends, every keep-awake ends whole before it returns: each hold is let go and, when it
    // held the lid, the lid sleeps again through the port of root, which the engine waits for before it exits.
    async ends(_context: Context): Promise<void> {
        for (const name of this.#held.keys()) {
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
        const why =
            at.getTime() >= held.until
                ? 'term'
                : judge(await power(context, machine), held.battery);
        if (why !== holds) {
            await this.#end(name);
            await machine.remember(context, ends, JSON.stringify({ why }));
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

    // invariant: a keep-awake that holds the lid is let go, its lid asleep again, before the lid is asked again.
    async #lidFirst(context: Context, machine: Machine): Promise<void> {
        let said = machine.name();
        if (this.#held.get(said)?.lid === true) {
            await this.#end(said);
            said += `: ${letGo}`;
        }
        await holdTheLid(context, machine, said);
    }

    async #answer(name: string, read: Power, at: number): Promise<Shown> {
        const held = await this.#holding(name, at);
        return {
            machine: name,
            battery: read.battery,
            percent: read.percent,
            'on-battery': read.onBattery,
            kept:
                held === undefined
                    ? null
                    : {
                          for: held.asked,
                          left: Math.trunc((held.until - at) / 1000),
                          battery: held.battery,
                          lid: held.lid,
                      },
        };
    }

    // invariant: a keep-awake whose term the clock has reached holds no more, and is let go.
    async #holding(name: string, at: number): Promise<Session | undefined> {
        const held = this.#held.get(name);
        if (held !== undefined && at >= held.until) {
            await this.#end(name);
            return undefined;
        }
        return held;
    }

    // invariant: what holds the Mac is let go, and its lid's record is read after: one that still says held is said,
    // never passed over. Asked again with nothing left to end, it asks the lid's own plan once more, so a release the
    // owner refused is tried again by the same command. It answers whether there was anything to let go.
    async #freed(context: Context, machine: Machine): Promise<boolean> {
        const name = machine.name();
        const held = this.#held.has(name);
        await this.#end(name);
        const said = await machine.history(context, lid);
        if (said.at(-1) !== lidHeld) {
            return held;
        }
        if (held) {
            throw lidStillHeld.of(name);
        }
        try {
            await letLid(context, machine);
        } catch (error) {
            throw lidStillHeld.because(name, error);
        }
        return true;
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
}
