import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Detail } from '../../contract/documents.ts';
import type { Machine } from '../domain/machine.ts';
import type { Host, Sized } from './gateway/host.ts';
import { askedOf } from './known.ts';
import { leftoverOf } from './leftover.ts';

// value: what a machine was given, for its details: nothing on a host that gives none.
export type Scoped = (
    context: Context,
    machine: string,
) => Promise<Pick<Detail, 'protected' | 'scope'>>;
export const ungiven: Scoped = async () => await Promise.resolve({});

// invariant: missing measurements leave a machine visible.
export async function detailed(
    context: Context,
    host: Host,
    scoped: Scoped,
    machine: Machine,
): Promise<Omit<Detail, 'pages'>> {
    const { id, name, state } = machine;
    const asked = await askedOf(context, host, machine);
    const leftover = await leftoverOf(host, context, machine);
    const { cpus, memory } = await host.sized(context, id).catch((): Sized => ({}));
    return {
        id,
        name,
        state,
        ...(cpus === undefined ? {} : { cpus }),
        ...(memory === undefined ? {} : { memory }),
        ...leftover,
        ...asked,
        ...(await scoped(context, id)),
        ...(machine.maker === undefined ? {} : { maker: machine.maker }),
    };
}
