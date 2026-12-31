import type { Context } from '../../../../kernel/confirmation/context.ts';
import { from } from '../../../../kernel/failure/mode.ts';
import { roomless } from '../domain/machine.ts';
import type { Machine } from '../domain/machine.ts';
import { waitsFor } from '../domain/upheld.ts';
import type { Upholds } from './upholds.ts';

export function whyOf(error: unknown): string {
    const { mode, subject } = from(error);
    return `${mode.when}${subject === '' ? '' : ` (${subject})`}`;
}

// value: what a start of a machine nobody watches would wait for now, none when nothing holds it.
export async function waitingFor(
    given: Pick<Upholds, 'ground' | 'sized'>,
    context: Context,
    machines: readonly Machine[],
    id: string,
): Promise<string | undefined> {
    const sized = async (one: string) => await given.sized(context, one).catch(() => undefined);
    const holding = machines.filter((one) => one.state === 'running');
    const waits = waitsFor(await given.ground(context), {
        running: await Promise.all(
            holding.map(async (one) => ({
                id: one.id,
                name: one.name,
                size: await sized(one.id),
            })),
        ),
        wanted: await sized(id),
    });
    const wanted = machines.find((one) => one.id === id);
    const full = wanted && roomless(machines, wanted);
    return waits ?? (full && whyOf(full));
}
