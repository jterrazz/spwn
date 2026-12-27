import { marked, unchanged } from '@spwn/core/extension';
import type { Context, Machine } from '@spwn/core/extension';

import { share } from '../../contract/ports.ts';
import type { Share } from '../domain/ports.ts';

// value: what a share to the internet is about: the port, the machine that would serve it, and who reaches it now.
export type Opened = {
    readonly current: Share | undefined;
    readonly machine: Machine;
    readonly server: Machine;
    readonly shared: number;
};

// value: how a question says that a guest's Mac would serve its port.
export function throughMac(machine: Machine, mac: string): string {
    return `, through ${mac}, as ${machine.name()} has no Tailscale signed in`;
}

// value: what a share to the internet says it opens, and the guest's Mac when that serves it.
function openedBy({ machine, server, shared }: Opened): string {
    const { consequence } = share.confirm({ port: String(shared) });
    return server === machine ? consequence : `${consequence}${throughMac(machine, server.name())}`;
}

export function markOf({ current, machine, server, shared }: Opened): string {
    return marked([machine.name(), String(shared), server.name(), current?.to ?? '']);
}

// value: the mark of a share a stop would take back: who it reaches, by which link, and the entry that serves it.
export function closedMark(machine: Machine, { entry, link, port, to }: Share): string {
    const served =
        entry === undefined
            ? []
            : [entry.funnel, entry.plain === true, entry.port, entry.served, entry.target];
    return marked([machine.name(), String(port), to, link, ...served.map(String)]);
}

// invariant: the yes stops the share its question showed: one opened to others since, or by another link, is asked again.
export function asClosed(context: Context, machine: Machine, current: Share): void {
    unchanged(
        context,
        `port ${String(current.port)} of ${machine.name()}, shared as ${current.to} now`,
        closedMark(machine, current),
    );
}

// value: the mark of a port whose reach could not be read when it was asked about, which no port that is read has.
export function unreadOf(machine: Machine, shared: number): string {
    return marked(['unread', machine.name(), String(shared)]);
}

// invariant: the word typed opens what its question showed: another machine that would serve the port, or another reach
// it has since, asks again before anything opens.
export function asShown(context: Context, opened: Opened): void {
    const { current } = opened;
    const reached = current === undefined ? '' : `; it is shared as ${current.to} now`;
    unchanged(context, `${openedBy(opened)}${reached}`, markOf(opened));
}
