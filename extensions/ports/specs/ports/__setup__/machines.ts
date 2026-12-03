import type { Context, Machine as Handle } from '@spwn/core/extension';
import { background, newMachine, systemsOf } from '@spwn/core/extensiontest';
import type { Machine, System } from '@spwn/core/extensiontest';

import type { Ports as Answered } from '../../../contract/ports.ts';
import { ports } from '../../../extension.ts';
import type { Ports } from '../../../internal/application/ports.ts';

// value: the name the node of every signed-in machine is reached at on its tailnet.
export const node = 'box.tail0.ts.net';

// value: what the tailnet serves on one port: the port of the machine's loopback it proxies to, whether the internet
// reaches it, and whether it is served over plain http.
export type Served = { readonly funnel: boolean; readonly plain?: boolean; readonly port: number };

// value: one listener a program of the machine holds: its address and its port.
export type Listener = { readonly address: string; readonly port: number };

// value: a machine whose commands may be made to fail: a command named in `down` could not run, as on a machine whose
// Tailscale does not answer, until it is taken out; one named in `hung` never ends until it is told to stop. `machine`
// is the machine of the harness under it, which runs every other command and keeps what ran.
export type Flaky = {
    readonly down: Set<string>;
    readonly handle: Handle;
    readonly hung: Set<string>;
    readonly machine: Machine;
};

function hanging(context: Context): Promise<never> {
    return new Promise((_resolve, reject) => {
        context.signal.addEventListener(
            'abort',
            () => {
                reject(new Error('told to stop'));
            },
            { once: true },
        );
    });
}

function flaky(machine: Machine): Flaky {
    const down = new Set<string>();
    const hung = new Set<string>();
    const handle: Handle = {
        configuration: machine.configuration,
        engine: machine.engine,
        entries: machine.entries,
        guest: machine.guest,
        history: machine.history,
        home: machine.home,
        installed: machine.installed,
        name: machine.name,
        read: machine.read,
        remember: machine.remember,
        remove: machine.remove,
        root: machine.root,
        run: async (context, ...command) => {
            const said = command.join(' ');
            if (down.has(said)) {
                throw new Error('tailscale does not answer');
            }
            if (hung.has(said)) {
                return await hanging(context);
            }
            return await machine.run(context, ...command);
        },
        turn: machine.turn,
        turnedOn: machine.turnedOn,
    };
    return { down, handle, hung, machine };
}

function on(system: System | undefined): Flaky {
    if (system === undefined) {
        throw new Error('the harness has no such system');
    }
    return flaky(newMachine('box', ports()).on(system));
}

function systems(
    shares: Readonly<Record<string, Served>>,
    listening: readonly Listener[],
): readonly System[] {
    return systemsOf({
        network: {
            listening: listening.map((one) => ({ address: one.address, http: 0, port: one.port })),
            node,
            shares: Object.fromEntries(
                Object.entries(shares).map(([port, served]) => [
                    port,
                    { funnel: served.funnel, plain: served.plain ?? false, port: served.port },
                ]),
            ),
        },
    });
}

// value: a Mac signed in to a tailnet that serves what `served` says, each port by its target and whether it funnels.
export function signedIn(served: Readonly<Record<string, Served>> = {}): Flaky {
    return on(systems(served, [])[1]);
}

// value: an Ubuntu signed in to no tailnet.
export function signedOut(): Flaky {
    return on(systemsOf({})[0]);
}

// value: each system of the harness by its name, signed in to a tailnet, whose programs listen on each address and
// port said.
export function listening(...listeners: readonly Listener[]): readonly (readonly [string, () => Flaky])[] {
    return systems({}, listeners).map((system) => [system.name, () => on(system)] as const);
}

// value: what the tailnet of the machine serves, one line an entry: its port, its target, `funnel` when the internet
// reaches it, and `http` when it is served over plain http, read through the model's own `serve status`.
export async function tailnet(machine: Machine): Promise<readonly string[]> {
    const ran = await machine.run(background(), 'tailscale', 'serve', 'status', '--json');
    if (ran.exit !== 0) {
        throw new Error(`the tailnet was not read: ${JSON.stringify(ran)}`);
    }
    const said = JSON.parse(ran.output) as {
        readonly AllowFunnel?: Readonly<Record<string, boolean>>;
        readonly TCP?: Readonly<Record<string, { readonly HTTP?: boolean }>>;
        readonly Web?: Readonly<
            Record<string, { readonly Handlers: Readonly<Record<string, { readonly Proxy: string }>> }>
        >;
    };
    const web = said.Web ?? {};
    return Object.keys(web)
        .toSorted()
        .map((at) => {
            const port = at.slice(at.indexOf(':') + 1);
            const funnel = said.AllowFunnel?.[at] === true ? ' funnel' : '';
            const http = said.TCP?.[port]?.HTTP === true ? ' http' : '';
            return `${port} ${web[at]?.Handlers['/']?.Proxy ?? ''}${funnel}${http}`;
        });
}

// value: each share of an answer, one line: its port, its audience and its link.
export function shared(answered: Answered): readonly string[] {
    return answered.shares.map((one) => `${String(one.port)} ${one.to} ${one.link}`);
}

// value: each port of an answer that listens, one line: its port, who reaches it and where it listens.
export function listed(answered: Answered): readonly string[] {
    return answered.listening.map(
        (one) => `${String(one.port)} ${one.reach} ${one.on.join(',')}`,
    );
}

// value: what a call failed with, or `answered` when it did not.
export async function failure(promise: Promise<unknown>): Promise<string> {
    try {
        await promise;
        return 'answered';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

export async function share(
    p: Ports,
    machine: Handle,
    port: string,
    to: string,
): Promise<Answered> {
    return await p.share(background(), machine, { port, to });
}
