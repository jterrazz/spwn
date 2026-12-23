import type { Ran } from '@spwn/core/extension';

import { audience, noFunnelPort, stillShared, taken } from '../../contract/ports.ts';
import type { Entry, Share } from '../domain/ports.ts';
import { macPorts, mostPerGuest, onMac, reaching, target } from '../domain/ports.ts';
import { spoken } from '../domain/spoken.ts';
import type { Table } from '../domain/table.ts';
import type { Tailnet } from '../domain/tailnet.ts';

// value: the exit of a shell asked for a program it does not have.
export const noProgram = 127;

// value: the line of `tailscale status` on a machine signed in to no tailnet.
const loggedOut = 'Logged out.';

export const status: readonly string[] = ['tailscale', 'status'];
export const served: readonly string[] = ['tailscale', 'serve', 'status', '--json'];

function verb(entry: Entry): string {
    return entry.funnel ? 'funnel' : 'serve';
}

function scheme(entry: Entry): string {
    return entry.plain === true ? '--http' : '--https';
}

// value: the run that serves an entry, by the verb and the scheme of its mode.
export function set(entry: Entry): readonly string[] {
    return ['tailscale', verb(entry), '--bg', scheme(entry), String(entry.served), entry.target];
}

// value: the run that takes an entry back, by the verb and the scheme it was served by.
export function off(entry: Entry): readonly string[] {
    return ['tailscale', verb(entry), scheme(entry), String(entry.served), 'off'];
}

// invariant: a machine clearly has no Tailscale of its own when no program answers by that name, or when Tailscale says
// it is logged out by its own line; any other failure says nothing of who would share.
export function without(ran: Ran): boolean {
    return (
        ran.exit === noProgram || ran.output.split('\n').some((line) => line.trim() === loggedOut)
    );
}

// value: the first line a run says, on its errors when its output is empty, or its exit when it says nothing.
export function firstLine(ran: Ran): string {
    const words = ran.output.trim() === '' ? (ran.errors ?? '') : ran.output;
    const line = spoken(words);
    return line === '' ? `exit ${String(ran.exit)}` : line;
}

export function still(name: string, share: Share, through: string | undefined): Error {
    const by = through === undefined ? share.to : `${share.to} through ${through}`;
    return stillShared.of(`${name}: ${String(share.port)}, still reached by ${by}`);
}

// value: where a share is asked: the machine's name, what its network serves, its table, its port and its audience.
export type Asked = {
    readonly name: string;
    readonly net: Tailnet;
    readonly shared: number;
    readonly table: Table;
    readonly to: string;
};

// invariant: a private share is served on its own port, by the machine's scheme, and refused when the network serves
// anything there; a public share on the first port the internet reaches that nothing serves, over https.
export function placed(asked: Asked): Entry {
    const { name, net, shared, table, to } = asked;
    const entry = {
        funnel: to === audience.public,
        port: shared,
        served: shared,
        target: target(shared),
    };
    if (entry.funnel) {
        const free = net.funnel();
        if (free === undefined) {
            throw noFunnelPort.of(`${name}: ${String(shared)}`);
        }
        return { ...entry, served: free };
    }
    if (net.holds(shared)) {
        throw taken.of(`${name}: ${String(shared)}`);
    }
    return table.plain ? { ...entry, plain: true } : entry;
}

// value: the machine a refusal of a guest's share is about, its Mac, and what it was asked for.
export function instead(mac: string, guest: string, shared: number): string {
    return `${mac}, which would share ${String(shared)} of ${guest}`;
}

// value: where a guest's share is asked of its Mac: the share as `placed` takes it, the guest's address, the Mac's
// name, and the ports a program of the Mac itself listens on.
export type Through = Asked & {
    readonly address: string;
    readonly busy: ReadonlySet<number>;
    readonly mac: string;
};

// invariant: a guest's share is served by its Mac, proxied to the guest's address: a public one on the first port the
// internet reaches that nothing serves, over https; a private one on the lowest port of the Mac's range that nothing
// serves and no program of the Mac listens on, by the guest's scheme, a guest holding twenty such ports at most.
export function throughMac(asked: Through): Entry {
    const { address, busy, mac, name, net, shared, table, to } = asked;
    const proxied = { port: shared, target: reaching(address, shared) };
    const said = `${name}: ${String(shared)}`;
    if (to === audience.public) {
        const free = net.funnel();
        if (free === undefined) {
            throw noFunnelPort.of(instead(mac, name, shared));
        }
        return { ...proxied, funnel: true, served: free };
    }
    const held = table.shares.filter((one) => one.entry !== undefined && onMac(one.entry));
    if (held.length >= mostPerGuest) {
        throw taken.of(
            `${said}, ${String(mostPerGuest)} ports shared through ${mac}, the most a guest may`,
        );
    }
    const free = macPorts.find((one) => !net.holds(one) && !busy.has(one));
    if (free === undefined) {
        const [low = 0] = macPorts;
        const high = macPorts.at(-1) ?? 0;
        throw taken.of(`${said}, every port ${String(low)}-${String(high)} of ${mac} is served`);
    }
    const entry = { ...proxied, funnel: false, served: free };
    return table.plain ? { ...entry, plain: true } : entry;
}

// value: what a share asks of a network: the table of the machine, its port, its audience, and the entry it leaves
// first, when it is not taken back yet.
export type Sharing = {
    readonly leaving?: Entry | undefined;
    readonly shared: number;
    readonly table: Table;
    readonly to: string;
};

// value: a promise that rejects once the signal ends, for a run that would not end by itself.
export async function ended(signal: AbortSignal): Promise<never> {
    return await new Promise((_resolve, reject) => {
        signal.addEventListener(
            'abort',
            () => {
                reject(new Error('ended'));
            },
            { once: true },
        );
    });
}
