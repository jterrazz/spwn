import type { Own, Worded } from '../../../facts/contract/lasting.ts';
import type { Given, Lasting, Reporter } from '../../../findings/composition.ts';
import { list } from '../../../findings/contract/findings.ts';
import type { Link } from '../../../link/composition.ts';
import { closedIn } from './closed.ts';
import type { Process } from './gateway/process.ts';
import type { Keeping } from './keeping.ts';
import type { Parts } from './parts.ts';
import { ready } from './reach.ts';
import type { Late } from './reach.ts';
import { outdatedIn } from './renewing.ts';

// value: what the needs read: every check and what keeps its last word, the machines there, whether one is stopped and
// what it needs then, what the engine finds wrong of itself, whether Spwn starts or stops one now, and the clock that dates it.
export function readOn(
    held: Parts,
    clock: { readonly now: () => Date },
    late: Late,
    running?: Process,
): Pick<Parts, 'checks' | 'machines' | 'moving' | 'stopped'> & {
    readonly clock: typeof clock;
    readonly down: Keeping['down'] | undefined;
    readonly lasting: Lasting;
    readonly owned: NonNullable<Given['owned']>;
} {
    return {
        checks: held.checks,
        clock,
        down: held.keeping?.down,
        lasting: {
            creation: held.creation,
            // invariant: the table is composed over the calls, the needs' among them, so it is asked at the first read.
            last: <T extends object>(own: Own<T>) => {
                let last: undefined | Worded<T>;
                return async (context, key) => {
                    last ??= ready(late.last)(own);
                    return await last(context, key);
                };
            },
        },
        machines: held.machines,
        moving: held.moving,
        owned: async (context) => [
            ...(running === undefined ? [] : await outdatedIn(running)),
            ...(await closedIn(context, ready(late.devices).closed)),
        ],
        stopped: held.stopped,
    };
}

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
