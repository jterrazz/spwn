import { marshal } from '../../../../kernel/call/json.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { declare, kept, open } from '../../../../kernel/record/record.ts';
import type { Shelf } from '../../../../kernel/record/record.ts';
import { addressOf } from '../../contract/address.ts';
import type { Address, Reached } from '../../contract/address.ts';
import type { Listing } from '../../contract/device.ts';
import { duplicate, unaddressed, unknown, unreached } from '../../contract/modes.ts';
import { destination } from '../domain/target.ts';
import type { Clock } from './gateway/gateway.ts';

export const addresses = declare('device.addresses', kept, addressOf);

export type Route = {
    readonly target?: (context: Context) => Promise<unknown>;
    readonly connect?: (context: Context, target: string) => Promise<string>;
};

// value: the host a new route would be made to, or the refusal of a name taken and of a host no route takes.
async function aimed(
    route: Route,
    context: Context,
    name: string,
    listed: Listing,
): Promise<string> {
    const reserved = [...listed.devices, ...listed.broken, ...(listed.linked ?? [])];
    if (reserved.some((row) => row.name === name)) {
        throw duplicate.of(name);
    }
    return destination(await route.target?.(context));
}

export function routes(shelf: Shelf, clock: Clock, route: Route) {
    const book = open<Address>(addresses, addressOf, shelf);
    const probe = async (context: Context, name: string, target: string): Promise<Reached> => {
        const build = await route.connect?.(context, target).catch(() => undefined);
        const at = clock.now().toISOString();
        return build !== undefined && build !== ''
            ? { answers: true, at, build, name }
            : {
                  answers: false,
                  at,
                  name,
                  says: 'Open Spwn on the other Mac and check SSH access.',
              };
    };
    return {
        aimed: async (context: Context, name: string, listed: Listing) =>
            await aimed(route, context, name, listed),
        book,
        async has(context: Context, name: string) {
            const [, found] = await book.get(context, name);
            return found;
        },
        async list(context: Context) {
            const [entries] = await book.list(context);
            return entries
                .filter((row) => row.key === row.document.name)
                .map(({ document: { name, target } }) => ({ name, target }));
        },
        async reach(context: Context, name: string, listed: Listing): Promise<Reached> {
            const found = listed.linked?.find((row) => row.name === name);
            if (found === undefined) {
                throw listed.devices.some((row) => row.name === name)
                    ? unaddressed.of(name)
                    : unknown.of(name);
            }
            const target = destination(await route.target?.(context), found.target);
            return await probe(context, name, target);
        },
        add: async (context: Context, name: string, listed: Listing): Promise<Address> => {
            const target = await aimed(route, context, name, listed);
            const result = await probe(context, name, target);
            if (!result.answers) {
                throw unreached.of(name);
            }
            await book.amend(context, name, (_current, found) => {
                if (found) {
                    throw duplicate.of(name);
                }
                return new TextEncoder().encode(marshal({ kind: addressOf.kind, name, target }));
            });
            return { name, target };
        },
    };
}
