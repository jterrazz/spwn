import { background, newMachine } from '@spwn/core/engine/extensiontest';
import type { Machine } from '@spwn/core/engine/extensiontest';
import type { Context, Extension, Machine as Handle, Ran } from '@spwn/core/extension';

import { declared } from '../../../internal/application/declaration.ts';
import { Ports } from '../../../internal/application/ports.ts';
import { ports as drawn } from '../../../internal/infrastructure/page/ports.ts';
import { unbounded } from './machines.ts';

// value: the name the Mac of the proofs is reached at on its tailnet.
const node = 'mac.tail0.ts.net';

// value: the address a guest of the proofs has on the network its Mac gives it, as the Mac's hypervisor says it.
export const address = '192.168.64.5';

// value: the address of a second guest of the same Mac.
export const neighbour = '192.168.64.6';

// value: the Mac's own addresses: on the network around it, and as the bridge of the network it gives its guests.
export const macAddress = '192.168.1.10';
export const bridgeAddress = '192.168.64.1';

// value: what `ifconfig` says of the Mac of the proofs: its loopback, its address on the network around it, the
// bridge of the network behind it, and its tailnet's tunnel.
const interfaces = [
    'lo0: flags=8049<UP,LOOPBACK,RUNNING,MULTICAST> mtu 16384',
    '\tinet 127.0.0.1 netmask 0xff000000',
    'en0: flags=8863<UP,BROADCAST,SMART,RUNNING,SIMPLEX,MULTICAST> mtu 1500',
    `\tinet ${macAddress} netmask 0xffffff00 broadcast 192.168.1.255`,
    'bridge100: flags=8a63<UP,BROADCAST,SMART,RUNNING,ALLMULTI,SIMPLEX,MULTICAST> mtu 1500',
    `\tinet ${bridgeAddress} netmask 0xffffff00 broadcast 192.168.64.255`,
    'utun4: flags=8051<UP,POINTOPOINT,RUNNING,MULTICAST> mtu 1280',
    '\tinet 100.64.0.1 --> 100.64.0.1 netmask 0xffffffff',
    '',
].join('\n');

// value: what the fake Tailscale of a Mac serves on one port: its target, whether the internet reaches it, and whether
// it is served over plain http.
type Served = { readonly funnel: boolean; readonly plain: boolean; readonly target: string };

// value: what one `serve` or `funnel` asks of the fake Tailscale: its port, its target, and how it serves it.
type Asked = Served & { readonly port: number };

const funnels = new Set([443, 8443, 10_000]);

// value: a Mac signed in to a tailnet, whose Tailscale is a fake that serves any target it is told, its own loopback or
// the address of a guest, on a port nothing serves yet, and prints the link it is reached at; `served` is what it
// serves, `listening` the ports a program of the Mac itself listens on, `ran` every command asked of it, `signOut`
// signs it out and `uninstall` leaves it with no Tailscale; `guests` is where its hypervisor says each guest runs, `dev` and `other` behind it until told.
export type Mac = {
    readonly guests: Map<string, string>;
    readonly handle: Handle;
    readonly listening: Set<number>;
    readonly ran: string[];
    readonly served: Map<number, Served>;
    readonly signOut: () => void;
    readonly uninstall: () => void;
};

function said(output: string, exit = 0): Ran {
    return { exit, output };
}

function at(port: number): string {
    return `${node}:${String(port)}`;
}

function status(served: ReadonlyMap<number, Served>): string {
    const ports = [...served.keys()].toSorted((a, b) => a - b);
    return JSON.stringify({
        TCP: Object.fromEntries(
            ports.map((port) => [
                String(port),
                served.get(port)?.plain === true ? { HTTP: true } : { HTTPS: true },
            ]),
        ),
        Web: Object.fromEntries(
            ports.map((port) => [
                at(port),
                { Handlers: { '/': { Proxy: served.get(port)?.target ?? '' } } },
            ]),
        ),
        AllowFunnel: Object.fromEntries(
            ports
                .filter((port) => served.get(port)?.funnel === true)
                .map((port) => [at(port), true]),
        ),
    });
}

function stop(served: Map<number, Served>, asked: Asked): Ran {
    const was = served.get(asked.port);
    if (was === undefined || was.funnel !== asked.funnel || was.plain !== asked.plain) {
        return said('error: no such serve\n', 1);
    }
    served.delete(asked.port);
    return said('');
}

function serve(served: Map<number, Served>, asked: Asked): Ran {
    const { funnel, plain, port, target } = asked;
    if (served.has(port) || (funnel && !funnels.has(port))) {
        return said('error: port taken\n', 1);
    }
    served.set(port, { funnel, plain, target });
    const link = `${plain ? 'http' : 'https'}://${node}${port === 443 ? '' : `:${String(port)}`}/`;
    return said(`Available within your tailnet:\n\n${link}\n|-- proxy ${target}\n`);
}

function tailscale(served: Map<number, Served>, words: readonly string[]): Ran {
    const [verb = '', ...rest] = words;
    if (verb === 'status') {
        return said('100.64.0.1  mac  admin@  macOS  -\n');
    }
    if (rest.join(' ') === 'status --json') {
        return said(status(served));
    }
    const [scheme = '', port = '', target = ''] = rest[0] === '--bg' ? rest.slice(1) : rest;
    const asked = {
        funnel: verb === 'funnel',
        plain: scheme === '--http',
        port: Number(port),
        target,
    };
    return target === 'off' ? stop(served, asked) : serve(served, asked);
}

// value: what `lsof -Fnc` says of a Mac whose programs listen on those ports, on every interface.
function lsof(listening: ReadonlySet<number>): string {
    return ['p1', ...[...listening].map((port) => `n*:${String(port)}`)].join('\n');
}

// value: where each guest of the Mac runs.
const addresses: readonly (readonly [string, string])[] = [
    ['dev', address],
    ['other', neighbour],
];

// value: This Mac signed in to a tailnet that serves what `served` holds.
export function signedInMac(): Mac {
    const machine = newMachine('This Mac', declared({ bound: unbounded, drawn }), 'macos');
    const served = new Map<number, Served>();
    const [listening, guests] = [new Set<number>(), new Map(addresses)];
    const ran: string[] = [];
    let [out, bare] = [false, false];
    const run: Handle['run'] = async (_context, ...command) => {
        ran.push(command.join(' '));
        if (command[0] === 'ifconfig' || command[0] === 'lsof') {
            const heard = command[0] === 'lsof' ? lsof(listening) : interfaces;
            return await Promise.resolve(said(heard));
        }
        if (command[0] !== 'tailscale' || bare) {
            return await Promise.resolve(said('', 127));
        }
        return await Promise.resolve(
            out ? said('Logged out.\n', 1) : tailscale(served, command.slice(1)),
        );
    };
    const handle: Handle = {
        address: async (_context, name) => await Promise.resolve(guests.get(name) ?? ''),
        configuration: machine.configuration,
        engine: machine.engine,
        entries: machine.entries,
        facts: machine.facts,
        guest: () => false,
        mark: machine.mark,
        now: () => '1970-01-01T00:00:00.000Z',
        history: machine.history,
        home: machine.home,
        installed: machine.installed,
        installedEach: machine.installedEach,
        name: machine.name,
        read: machine.read,
        readEach: machine.readEach,
        remember: machine.remember,
        remove: machine.remove,
        root: machine.root,
        run,
        runGiven: machine.runGiven,
        turn: machine.turn,
        fileNaming: machine.fileNaming,
        turnedHere: machine.turnedHere,
        upheld: machine.upheld,
        turnedOn: machine.turnedOn,
    };
    return {
        guests,
        handle,
        listening,
        ran,
        served,
        signOut: () => {
            out = true;
        },
        uninstall: () => {
            bare = true;
        },
    };
}

// value: each port the fake Tailscale of the Mac serves, one line: its port, its target, `funnel` when the internet
// reaches it, and `http` when it is served over plain http.
export function servedBy(mac: Mac): readonly string[] {
    return [...mac.served.entries()]
        .toSorted(([a], [b]) => a - b)
        .map(
            ([port, one]) =>
                `${String(port)} ${one.target}${one.funnel ? ' funnel' : ''}${one.plain ? ' http' : ''}`,
        );
}

// value: a Linux guest of the Mac, where nothing listens, with no Tailscale of its own unless `own` says what its own
// answers to `tailscale status`; where it runs is its Mac's to say. Its commands are the extension's, one of its own
// opened on no Mac unless one is handed.
export function guestOf(
    name: string,
    own?: Ran,
    extension: Extension = declared({ bound: unbounded, drawn }),
): Machine {
    const guest = newMachine(name, extension, 'linux').hosted().answer('', 0, 'ss', '-Hltn');
    if (own === undefined) {
        return guest;
    }
    const { run } = guest;
    return Object.assign(guest, {
        run: async (context: Context, ...command: readonly string[]): Promise<Ran> => {
            const ran = await run(context, ...command);
            return command.join(' ') === 'tailscale status' ? own : ran;
        },
    });
}

// value: the ports of the engine opened on that Mac, as the engine opens them: before any call, on This Mac.
export async function openedOn(mac: Mac): Promise<Ports> {
    const p = new Ports(unbounded);
    await p.opens(background(), mac.handle);
    return p;
}
