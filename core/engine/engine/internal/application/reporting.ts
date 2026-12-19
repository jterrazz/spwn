import type { Reporter } from '../../../findings/composition.ts';
import { list } from '../../../findings/contract/findings.ts';
import type { Link } from '../../../link/composition.ts';

// invariant: the Macs that report their needs here are the far Macs the link dialed whose verdict lets the needs
// through, each asked its own `needs.list` over the link and nothing it relays: a Mac asked over the link answers its
// own needs alone, so two engines that dial each other never ask each other in a loop. With no link joined, none.
export function reporting(linked: Link | undefined): readonly Reporter[] {
    if (linked === undefined) {
        return [];
    }
    return linked
        .peers()
        .filter((peer) => peer.verdict().on('needs'))
        .map((peer) => ({
            mac: peer.device.name,
            read: async (context) => {
                const listed = await linked.ask(context, peer, list, {});
                return listed.needs;
            },
        }));
}
