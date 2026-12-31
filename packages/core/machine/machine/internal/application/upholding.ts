import type { Upheld } from '../../../../extension/machine.ts';
import { program } from '../../../../kernel/configuration/place.ts';
import {
    machineTurn,
    managerOutput,
    recording,
    recordTarget,
} from '../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { doing } from '../../../../kernel/confirmation/doing.ts';
import { start } from '../../contract/machines.ts';
import type { Machine } from '../domain/machine.ts';
import { clockOf } from '../domain/silence.ts';
import {
    isDue,
    lookEvery,
    reasonOf,
    seenDown,
    seenUp,
    spent,
    triedAt,
    untried,
} from '../domain/upheld.ts';
import type { Tried, Word } from '../domain/upheld.ts';
import type { Asked, Asks, Upholds } from './upholds.ts';
import { waitingFor, whyOf } from './waiting.ts';

type Found = { readonly repair: string; readonly says: string };
type Tell = (said: string) => void;

const at = (moment: number): string => new Date(moment).toISOString();

// invariant: a machine an extension keeps is started when its record says its owner last asked it to run, it is
// stopped, and its try is due: as the engine opens, and after it stopped by itself. One start is made at a time, each
// under its machine's own turn, as a person's act is: inside it the record, the switch, the machines, the power and the
// memory are all read again, so a stop, a delete or a switch turned off since the look is obeyed. A turn that is not
// free is no try, nothing waits for it, and the machines after it are still started. A start applies nothing else to the machine.
export class Upholding {
    readonly #given: Upholds;
    readonly #tried = new Map<string, Tried>();
    #held: ReadonlySet<string> = new Set();
    #looking = false;
    #next = Number.NEGATIVE_INFINITY;

    constructor(given: Upholds) {
        this.#given = given;
    }

    // invariant: a tick is a look, one a beat, never beside a look that has not ended; one that fails is told and
    // the next beat looks again. With no machine to keep, only the records are read, and nothing is run.
    async tick(context: Context, asks: Asks, tell: Tell): Promise<void> {
        if (this.#looking) {
            return;
        }
        this.#looking = true;
        this.#next = this.#now() + lookEvery;
        try {
            await this.#look(context, asks, tell);
        } catch (error) {
            tell(`the machines kept running could not be looked at: ${whyOf(error)}`);
        } finally {
            this.#looking = false;
        }
    }

    async #look(context: Context, asks: Asks, tell: Tell): Promise<void> {
        const wanted = await this.#wanted(context, asks);
        this.#held = new Set(wanted.map((one) => one.creation));
        for (const creation of this.#tried.keys()) {
            if (!this.#held.has(creation)) {
                this.#tried.delete(creation);
            }
        }
        if (wanted.length === 0) {
            return;
        }
        const running = runningOf(await this.#given.machines(context));
        const now = this.#now();
        const down: Asked[] = [];
        for (const one of wanted) {
            const before = this.#of(one);
            if (running.has(one.id)) {
                this.#tried.set(one.creation, seenUp(before, now));
                continue;
            }
            this.#tried.set(one.creation, seenDown(before));
            this.#told(one);
            if (isDue(before, now)) {
                down.push(one);
            }
        }
        for (const one of down) {
            if (context.signal.aborted) {
                return;
            }
            await this.#turned(context, one, { asks, tell });
        }
    }

    // invariant: every machine is asked about, one its owner stopped too: what ends a yes is seen on each.
    // value: the machines to keep: a yes keeps them, and their owner last asked them to run.
    async #wanted(context: Context, asks: Asks): Promise<readonly Asked[]> {
        const kept: Asked[] = [];
        for (const one of await this.#given.asked(context)) {
            if ((await asks(context, one.id)) && one.word === 'running') {
                kept.push(one);
            }
        }
        return kept;
    }

    // value: the machines the last look found kept, those whose owner stopped them since left out, and those that do not
    // stay up, so a start that waits never waits for one of them for ever.
    async owed(context: Context): Promise<ReadonlySet<string>> {
        const records = this.#held.size === 0 ? [] : await this.#given.asked(context);
        return new Set(
            records
                .filter((one) => one.word === 'running' && this.#held.has(one.creation))
                .filter((one) => !spent(this.#of(one)))
                .map((one) => one.id),
        );
    }

    // value: one machine started under its own turn, or left when that is not free: the next look, a minute later, asks
    // for it again.
    async #turned(
        context: Context,
        one: Asked,
        given: { readonly asks: Asks; readonly tell: Tell },
    ): Promise<void> {
        const turned = machineTurn(context, one.id, `the start of ${one.name}, kept running,`);
        if (turned === undefined) {
            return;
        }
        try {
            await this.#started(turned.context, one, given);
        } finally {
            turned.release();
        }
    }

    async #started(
        context: Context,
        one: Asked,
        { asks, tell }: { readonly asks: Asks; readonly tell: Tell },
    ): Promise<void> {
        const still = await this.#wanted(context, asks);
        const machines = await this.#given.machines(context);
        const there = machines.some((each) => each.id === one.id && each.state === 'stopped');
        if (!there || !still.some((each) => each.creation === one.creation)) {
            return;
        }
        let waits = await waitingFor(this.#given, context, machines, one.id);
        let failed: unknown;
        try {
            waits ??= await doing(context, [start.name], async () => {
                const lacks = await this.#given.start(context, one.id, (note) => {
                    this.#given.warn?.(`${one.name}: its password`, note);
                });
                return lacks && whyOf(lacks);
            });
        } catch (error) {
            if (context.signal.aborted) {
                return;
            }
            failed = error;
            tell(`${one.name}, kept running, did not start: ${whyOf(error)}`);
        }
        if (waits !== undefined) {
            this.#tried.set(one.creation, { ...this.#of(one), waits });
            return;
        }
        const why = failed === undefined ? undefined : whyOf(failed);
        this.#tried.set(one.creation, triedAt(this.#of(one), this.#now(), why));
        await this.#kept(context, one, failed);
        if (failed !== undefined) {
            this.#told(one);
        }
    }

    // invariant: a start nobody watches writes its own line; one that cannot be written changes nothing of the start.
    async #kept(parent: Context, one: Asked, failed: unknown): Promise<void> {
        const context = recording(parent, start.name);
        recordTarget(context, start.name, one.name);
        managerOutput(context, { output: 'Spwn keeps this machine running' });
        await this.#given
            .journal?.(context, start.name, failed, { actor: 'upkeep' })
            .catch(() => undefined);
    }

    // invariant: its owner is told once that a machine does not stay up, and again only after it stayed up.
    #told(one: Asked): void {
        const tried = this.#of(one);
        if (tried.told || !spent(tried)) {
            return;
        }
        this.#tried.set(one.creation, { ...tried, told: true });
        this.#given.warn?.(`${one.name} does not stay up`, unsteady(tried));
    }

    #of(one: Asked): Tried {
        return this.#tried.get(one.creation) ?? untried;
    }

    #now(): number {
        return this.#given.clock().getTime();
    }

    // invariant: what holds a start is read as it is asked, before any look too, so none is promised that would wait.
    // value: how a machine is kept, as its extension shows it; with `keep`, one that runs is said wanted running.
    async upheld(context: Context, id: string, keep: boolean): Promise<Omit<Upheld, 'asked'>> {
        const machines = await this.#given.machines(context);
        const running = runningOf(machines);
        const runs = running.has(id);
        if (keep && runs) {
            await this.#given.say(context, id, 'running');
        }
        const one = await this.#record(context, id);
        const word = one?.word ?? '';
        const tried = one === undefined ? untried : this.#of(one);
        if (runs || word !== 'running') {
            return { next: '', runs, why: '', word };
        }
        const waits = await waitingFor(this.#given, context, machines, id);
        return {
            next: waits === undefined ? this.#nextOf(tried) : '',
            runs,
            why: waits ?? reasonOf(tried),
            word,
        };
    }

    // invariant: a try is made at a look, so one that is due is said at the next look, never at a time already past.
    #nextOf({ due }: Tried): string {
        const next = Math.max(due, this.#next);
        return Number.isFinite(due) && next > this.#now() ? at(next) : '';
    }

    // value: what a machine that should run and does not needs of its owner; none for any other, and none while the
    // first tries are made.
    async down(context: Context, id: string): Promise<readonly Found[]> {
        const one = await this.#record(context, id);
        if (one?.word !== 'running') {
            return [];
        }
        const tried = this.#tried.get(one.creation);
        if (tried === undefined || tried.up !== undefined) {
            return [];
        }
        if (tried.waits !== undefined) {
            return [
                {
                    repair: `it starts by itself once that has changed, Spwn looks every minute; to leave it stopped, run \`${program} machines stop ${one.name}\``,
                    says: `it is kept running and is stopped: ${tried.waits}`,
                },
            ];
        }
        return spent(tried)
            ? [
                  {
                      repair: `next try at ${clockOf(new Date(Math.max(tried.due, this.#next)))}; to repair it now, read \`${program} machines logs ${one.name}\`, then run \`${program} machines start ${one.name}\``,
                      says: `it is kept running and does not stay up: ${unsteady(tried)}`,
                  },
              ]
            : [];
    }

    // value: the last word its owner said of a machine, kept in its record; what was tried of it before is forgotten.
    async said(context: Context, id: string, word: Word): Promise<void> {
        await this.#given.say(context, id, word);
        const one = await this.#record(context, id);
        if (one !== undefined) {
            this.#tried.delete(one.creation);
        }
    }

    async #record(context: Context, id: string): Promise<Asked | undefined> {
        const records = await this.#given.asked(context);
        return records.find((one) => one.id === id);
    }
}

function runningOf(machines: readonly Machine[]): ReadonlySet<string> {
    return new Set(machines.filter((one) => one.state === 'running').map((one) => one.id));
}

function unsteady(tried: Tried): string {
    return `${reasonOf(tried)}. Spwn goes on trying every hour`;
}
