import { readingWithin } from '../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { wasCut } from '../../../../kernel/confirmation/counting.ts';
import { from, silent } from '../../../../kernel/failure/mode.ts';
import { cut } from '../../../hypervisor/contract/modes.ts';
import { macOS } from '../domain/machine.ts';
import { clockOf, Silences } from '../domain/silence.ts';
import type { Host } from './gateway/host.ts';

// value: the words of a machine's silence: since when its agent has not answered.
function since(id: string, at: Date): string {
    return `${id}: its agent has not answered since ${clockOf(at)}`;
}

// invariant: a host whose machines' silences are kept, one fact per machine (`Silences`). A reading of a machine found
// silent is refused at once, `failure.silent` saying since when, never run, until its wait has passed; a reading its
// agent does not answer makes it silent, and says so the same way. An act always runs, and its agent's silence is kept
// the same way. Any answer, a start or a stop forgets the silence, and once more as the start or the stop ends: a
// probe asked while a machine boots says nothing of the machine it becomes. A reading whose command was cut while its
// agent answers is told so: that machine is slow, not silent. Every other call is the host's own.
export function silenced(host: Host, clock: () => Date = (): Date => new Date()): Host {
    const silences = new Silences(clock);
    const probing = new Map<string, symbol>();
    const run = running(host, silences, probing);
    const forget = (id: string): void => {
        probing.delete(id);
        silences.forget(id);
    };
    const forgetting =
        <T>(act: (context: Context, id: string) => Promise<T>) =>
        async (context: Context, id: string): Promise<T> => {
            forget(id);
            const ended = host.moves?.begin(id);
            try {
                return await act(context, id);
            } finally {
                ended?.();
                forget(id);
            }
        };
    const start = forgetting(async (context, id) => {
        await host.start(context, id);
    });
    const stop = forgetting(async (context, id) => {
        await host.stop(context, id);
    });
    const remove = forgetting(async (context, id) => await host.delete(context, id));
    const own: Partial<Host> = { run, start, stop, delete: remove };
    return new Proxy(host, {
        get: (target, key): unknown => {
            const mine: unknown = Reflect.get(own, key);
            if (mine !== undefined) {
                return mine;
            }
            const held: unknown = Reflect.get(target, key);
            return typeof held === 'function' ? held.bind(target) : held;
        },
    });
}

function tellCut(context: Context, error: unknown): void {
    if (from(error).mode === cut) {
        wasCut(context);
    }
}

function running(host: Host, silences: Silences, probing: Map<string, symbol>): Host['run'] {
    return async (context, id, command, given = {}) => {
        const { system } = given;
        const reading = readingWithin(context) !== undefined;
        const once = reading && system === macOS;
        if (reading) {
            ready(silences, id, once && probing.has(id));
        }
        const probe = Symbol(id);
        if (once) {
            probing.set(id, probe);
        }
        const current = () => !once || probing.get(id) === probe;
        try {
            const ran = await host.run(context, id, command, given);
            if (current()) {
                probing.delete(id);
                silences.forget(id);
            }
            return ran;
        } catch (error) {
            tellCut(context, error);
            if (from(error).mode !== silent || !current()) {
                throw error;
            }
            const found = silences.found(id, system === macOS);
            throw reading ? silent.because(since(id, found.since), error) : error;
        } finally {
            if (probing.get(id) === probe) {
                probing.delete(id);
            }
        }
    };
}

function ready(silences: Silences, id: string, pending: boolean): void {
    const waiting = silences.waiting(id);
    if (waiting !== undefined) {
        throw silent.of(since(id, waiting.since));
    }
    if (pending) {
        throw silent.of(`${id}: already checking the login for this boot`);
    }
}
