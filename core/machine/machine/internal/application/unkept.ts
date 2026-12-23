import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import { hostFailed } from '../../contract/modes.ts';
import type { Machine } from '../domain/machine.ts';
import type { Host } from './gateway/host.ts';

// value: bring a new guest to this build by name and system, and say what whoever asked the start should know.
export type Keep = (context: Context, name: string, system: string) => Promise<string | undefined>;

// invariant: a machine whose start could not keep its program is stopped, never left running half kept, and its
// failure says so after the machine's name, beside why.
export async function unkept(
    context: Context,
    host: Pick<Host, 'stop'>,
    machine: Machine,
    why: unknown,
): Promise<unknown> {
    const { name } = machine;
    try {
        await host.stop(
            { signal: new AbortController().signal, values: context.values },
            machine.id,
        );
    } catch (error) {
        return new AggregateError(
            [why, hostFailed.because(name, error)],
            `${String(why)}; ${String(error)}`,
        );
    }
    const known = held(why);
    return known === undefined
        ? hostFailed.because(`${name}, so it was stopped`, why)
        : known.mode.because(`${known.subject}, so it was stopped`, known.unwrap());
}
