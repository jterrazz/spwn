import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Fleet } from '../../contract/documents.ts';
import type { Machine } from '../domain/machine.ts';
import type { Host } from './gateway/host.ts';
import { shown } from './shown.ts';

// value: why a host whose list was refused could read none of its machines, as each is then told; none when the refusal
// itself is the answer.
export type Unplaced = (error: unknown) => string | undefined;

function told(fleet: readonly Machine[]): Fleet['machines'] {
    return fleet.filter((one) => one.build !== true).map((one) => shown(one));
}

// invariant: a host whose tart is not placed lists the machines its memory holds, each unread and saying why, so an
// empty list says it holds none; any other refusal is said.
export async function listed(
    host: Host,
    unplaced: Unplaced,
    context: Context,
    fleet: () => Promise<readonly Machine[]>,
): Promise<Fleet> {
    try {
        return { machines: told(await fleet()) };
    } catch (error) {
        const note = unplaced(error);
        if (note === undefined || host.recorded === undefined) {
            throw error;
        }
        const known = told(await host.recorded(context));
        return { machines: known.map((one) => ({ ...one, note })) };
    }
}
