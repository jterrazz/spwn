import type { Command } from '../../../../../engine/system/contract/local.ts';
import { withCancel } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import type { Guest } from '../../../contract/hypervisor.ts';
import { full, halted } from '../../../contract/modes.ts';
import { runBound } from './consoles.ts';
import type { Consoles } from './consoles.ts';
import type { Runs } from './run.ts';
import { refusal, thrown, withoutCancel } from './said.ts';

// value: how many looks a boot takes before it is late, and how many stops a guest being quieted is asked.
const looks = 300;
const stops = 3;

type Run = {
    readonly at: number;
    readonly ended: Promise<Error>;
    readonly over: AbortController;
    seen: boolean;
};

// value: the runs of `tart` this engine started and has not seen end, one per guest.
export class Live {
    readonly #runs: Runs;
    readonly #consoles: Consoles;
    readonly #guests: (context: Context) => Promise<readonly Guest[]>;
    readonly #live = new Map<string, Run>();
    // value: the guests macOS refused to run beside the two it runs, by the word of their last run, which ends a moment
    // after its guest was listed running.
    readonly #refused = new Map<string, Error>();
    #begun = 0;

    constructor(
        runs: Runs,
        consoles: Consoles,
        guests: (context: Context) => Promise<readonly Guest[]>,
    ) {
        this.#runs = runs;
        this.#consoles = consoles;
        this.#guests = guests;
    }

    // value: how a guest's run ended, once it did: what it said is kept as the hypervisor's own lines of its console.
    // The run is forgotten then, unless a later one of the guest took its place.
    async #ended(context: Context, name: string, run: Command, at: number): Promise<Error> {
        try {
            const ran = await this.#runs.run(withoutCancel(context), { ...run, most: runBound });
            this.#consoles.remember(name, ran.output + ran.errors);
            return ran.exit === 0
                ? new Error('tart run: the run ended as it began')
                : refusal(name, run.args?.[0] ?? '', ran);
        } catch (error) {
            return thrown(error);
        } finally {
            if (this.#live.get(name)?.at === at) {
                this.#live.delete(name);
            }
        }
    }

    #tracked(context: Context, name: string, command: Command): Run {
        this.#begun += 1;
        const at = this.#begun;
        this.#refused.delete(name);
        const over = new AbortController();
        const ended = this.#told(context, name, command, { at, over });
        const run: Run = { at, ended, over, seen: false };
        this.#live.set(name, run);
        return run;
    }

    // value: how a run ended, once whoever waits for its guest was told.
    async #told(
        context: Context,
        name: string,
        command: Command,
        { at, over }: Pick<Run, 'at' | 'over'>,
    ): Promise<Error> {
        const why = await this.#ended(context, name, command, at);
        if (held(why)?.mode.code === full.code && this.#begunOf(name) <= at) {
            this.#refused.set(name, why);
        }
        over.abort(why);
        return why;
    }

    #begunOf(name: string): number {
        return this.#live.get(name)?.at ?? 0;
    }

    // value: why macOS refused a guest, forgotten once that guest is listed running, as one started outside Spwn is.
    async #refusedStill(context: Context, name: string): Promise<Error | undefined> {
        const refused = this.#refused.get(name);
        if (refused === undefined || !(await this.#running(context, name).catch(() => false))) {
            return refused;
        }
        this.#refused.delete(name);
        return undefined;
    }

    // invariant: a guest is waited for no longer than its run: once that ended, the wait ends with what the run said.
    async during<T>(
        context: Context,
        name: string,
        ask: (context: Context) => Promise<T>,
    ): Promise<T> {
        const refused = await this.#refusedStill(context, name);
        if (refused !== undefined) {
            throw refused;
        }
        const over = this.#live.get(name)?.over.signal;
        if (over === undefined) {
            return await ask(context);
        }
        const [asked, end] = withCancel(context);
        over.addEventListener('abort', end, { once: true });
        try {
            return await ask(asked);
        } catch (error) {
            throw over.aborted && !context.signal.aborted ? thrown(over.reason) : error;
        } finally {
            over.removeEventListener('abort', end);
            end();
        }
    }

    // value: why a guest that takes no command does not run, when macOS refused it.
    unrun(name: string, error: unknown): unknown {
        return held(error)?.mode.code === halted.code ? (this.#refused.get(name) ?? error) : error;
    }

    async #running(context: Context, name: string): Promise<boolean> {
        const guests = await this.#guests(context);
        return guests.some((guest) => guest.name === name && guest.running);
    }

    // invariant: `tart run` lives as long as its guest, so it is left running on a context no caller ends, and a boot
    // returns once the guest is listed running, or with what the run said when it ended first.
    async start(context: Context, name: string, command: Command, poll: number): Promise<void> {
        const run = this.#tracked(context, name, command);
        for (let look = 0; look < looks; look += 1) {
            const waited = this.#runs.hosting.wait(poll, context.signal);
            const first = await Promise.race([run.ended, waited]);
            if (first !== undefined) {
                throw first;
            }
            if (context.signal.aborted) {
                throw new Error(`tart run ${name}: its boot was ended`, {
                    cause: context.signal.reason,
                });
            }
            if (await this.#running(context, name)) {
                run.seen = true;
                return;
            }
        }
        throw new Error('tart run: the guest is still not running');
    }

    // invariant: a guest listed stopped is not proof while a run of it was never seen: a boot whose caller ended may
    // still bring it up. It is quiet once that run ended, or was seen and is listed no more. It is stopped meanwhile,
    // and a guest that neither comes up nor ends in its looks is not said quiet.
    async quiet(
        context: Context,
        name: string,
        poll: number,
        stop: () => Promise<void>,
    ): Promise<boolean> {
        let asked = 0;
        for (let look = 0; look < looks; look += 1) {
            const run = this.#live.get(name);
            if (await this.#running(context, name)) {
                if (run !== undefined) {
                    run.seen = true;
                }
                if (asked === stops) {
                    return false;
                }
                asked += 1;
                await Promise.allSettled([stop()]);
                continue;
            }
            if (run === undefined || run.seen) {
                return true;
            }
            await Promise.race([run.ended, this.#runs.hosting.wait(poll, context.signal)]);
        }
        return false;
    }
}
