import type { Handler } from '../../../../../kernel/call/call.ts';
import { marshal } from '../../../../../kernel/call/json.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { failed } from '../../../../../kernel/failure/failure.ts';
import { Mode } from '../../../../../kernel/failure/mode.ts';
import { document } from '../../../../../kernel/page/page.ts';
import type { Document } from '../../../../../kernel/page/page.ts';
import type { Given, Machines } from '../../../composition.ts';

export const asleep = new Mode({
    code: 'disk.asleep',
    repair: 'wake it',
    type: failed,
    when: 'the machine is asleep',
});

// value: what a proof hands the brick: a page of blocks of the Machine space, a page of code of the core, a page of
// blocks of the Agent space, a page of code of the Machine space given after the one it is listed before, and two
// machines, one of which refuses.
export function given(machines?: Machines): Given {
    const disk = async (_context: Context, machine: string): Promise<Document> => {
        if (machine === 'lab') {
            throw asleep.of(machine);
        }
        if (machine === 'odd') {
            throw new Error('block 1 is a tiles, which the pattern table does not hold');
        }
        return await Promise.resolve(document({ says: `The disk of ${machine}.` }));
    };
    return {
        machines,
        pages: [
            { icon: 'database', id: 'disk', order: 2, read: disk, space: 'machine', title: 'Disk' },
            { icon: 'grid', id: 'overview', order: 1, title: 'Overview' },
            { icon: 'server', id: 'team', order: 1, read: disk, space: 'agent', title: 'Team' },
            { icon: 'arrows', id: 'lamp', order: 1, space: 'machine', title: 'Lamp' },
        ],
    };
}

// value: machines that are there, by their names.
export function these(...names: readonly string[]): Machines {
    return async () => await Promise.resolve(names);
}

// value: machines that could not be listed.
export const unlisted: Machines = async () => {
    throw await Promise.resolve(asleep.of('the host'));
};

export const two = these('dev', 'lab');

// value: what one call of the brick answers an input, written as the wire carries it, or the failure it threw.
export async function asked(
    handlers: readonly Handler[],
    name: string,
    input: string,
): Promise<readonly [written: string, error: unknown]> {
    const handler = handlers.find((one) => one.meta().name === name);
    if (handler === undefined) {
        throw new Error(`no call ${name}`);
    }
    try {
        return [marshal(await handler.invoke(background(), input)), undefined];
    } catch (error) {
        return ['', error];
    }
}
