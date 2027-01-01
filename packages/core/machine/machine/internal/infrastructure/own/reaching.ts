import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Reaching } from '../../application/reaching.ts';
import type { Host } from './host.ts';
import { hostKeyOf } from './record.ts';

// invariant: a host key is shared with any other machine this Mac made, whatever its scope, its secrets or its state; a
// record that cannot be read may hold it, so none is said to be a machine's own until every record can.
async function shared(context: Context, host: Host, hostKey: string): Promise<boolean> {
    const [rows, damaged] = await host.book.list(context);
    if (damaged.length > 0) {
        throw new Error(
            'a record of another machine cannot be read, and may hold the same host key',
        );
    }
    return rows.filter((row) => row.document.host_key === hostKey).length > 1;
}

// value: how the machines of a host are entered, with the path of Spwn's own ssh configuration.
export function reachingOn(host: Host, config: string): Reaching {
    return {
        address: async (context, name) => await host.address(context, name),
        config,
        hostKey: async (context, name) => await hostKeyOf(context, host.book, name),
        keyShared: async (context, hostKey) => await shared(context, host, hostKey),
        pinned: async (context, name) => await host.pinned(context, name),
        spell: async (context) => {
            await host.spell(context);
        },
    };
}
