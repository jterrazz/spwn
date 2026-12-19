import { readingWithin } from '../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { from, silent } from '../../../../kernel/failure/mode.ts';
import { clockOf, Silences } from '../domain/silence.ts';
import type { Host, Ran } from './gateway/host.ts';

// value: the words of a machine's silence: since when its agent has not answered.
function since(id: string, at: Date): string {
    return `${id}: its agent has not answered since ${clockOf(at)}`;
}

// invariant: a host whose machines' silences are kept, one fact per machine (`Silences`). A reading of a machine found
// silent is refused at once, `failure.silent` saying since when, never run, until its wait has passed; a reading its
// agent does not answer makes it silent, and says so the same way. An act always runs, and its agent's silence is kept
// the same way. Any answer, a start or a stop forgets the silence; every other call is the host's own.
export function silenced(host: Host, clock: () => Date = (): Date => new Date()): Host {
    const silences = new Silences(clock);
    const run = async (context: Context, id: string, command: readonly string[]): Promise<Ran> => {
        const reading = readingWithin(context) !== undefined;
        const waiting = silences.waiting(id);
        if (reading && waiting !== undefined) {
            throw silent.of(since(id, waiting.since));
        }
        try {
            const ran = await host.run(context, id, command);
            silences.forget(id);
            return ran;
        } catch (error) {
            if (from(error).mode !== silent) {
                throw error;
            }
            const found = silences.found(id);
            throw reading ? silent.because(since(id, found.since), error) : error;
        }
    };
    const forgetting =
        (act: (context: Context, id: string) => Promise<void>) =>
        async (context: Context, id: string): Promise<void> => {
            silences.forget(id);
            await act(context, id);
        };
    const start = forgetting(async (context, id) => {
        await host.start(context, id);
    });
    const stop = forgetting(async (context, id) => {
        await host.stop(context, id);
    });
    const own: Partial<Host> = { run, start, stop };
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
