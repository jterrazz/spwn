import type { Reaching } from '../../application/reaching.ts';
import type { Host } from './host.ts';
import { hostKeyOf } from './record.ts';

// value: how the machines of a host are entered, with the path of Spwn's own ssh configuration.
export function reachingOn(host: Host, config: string): Reaching {
    return {
        address: async (context, name) => await host.address(context, name),
        config,
        hostKey: async (context, name) => await hostKeyOf(context, host.book, name),
        keyShared: async (context, hostKey) => {
            const [rows] = await host.book.list(context);
            return rows.filter((row) => row.document.host_key === hostKey).length > 1;
        },
        pinned: async (context, name) => await host.pinned(context, name),
        spell: async (context) => {
            await host.spell(context);
        },
    };
}
