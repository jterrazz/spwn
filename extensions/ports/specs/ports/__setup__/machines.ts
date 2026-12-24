import { background, newMachine, refusal } from '@spwn/core/engine/extensiontest';
import type { Machine, System } from '@spwn/core/engine/extensiontest';
import { macos, systemsOf } from '@spwn/core/engine/extensiontest/systems';
import type { Machine as Handle } from '@spwn/core/extension';

import type { Ports as Answered } from '../../../contract/answered.ts';
import { declared } from '../../../internal/application/declaration.ts';
import type { Ports } from '../../../internal/application/ports.ts';
import type { Bound } from '../../../internal/application/runner.ts';
import { ports as drawn } from '../../../internal/infrastructure/page/ports.ts';

// value: a bound that never ends a run: on the emulator a program answers or fails at once, and the bound is proved
// apart, on the real clock (`bound/`).
export const unbounded: Bound = { after: () => new AbortController().signal, spoken: 'never' };

// value: the name the node of every signed-in machine is reached at on its tailnet.
const node = 'box.tail0.ts.net';

// value: what the tailnet serves on one port: the port of the machine's loopback it proxies to, whether the internet
// reaches it, and whether it is served over plain http.
type Served = { readonly funnel: boolean; readonly plain?: boolean; readonly port: number };

// value: one listener a program of the machine holds: its address and its port.
type Listener = { readonly address: string; readonly port: number };

// value: a machine whose commands may be made to fail: a command named in `down` could not run, as on a machine whose
// Tailscale does not answer, until it is taken out. `machine` is the machine of the harness under it, which runs every
// other command and keeps what ran.
export type Flaky = {
    readonly down: Set<string>;
    readonly handle: Handle;
    readonly machine: Machine;
};

function flaky(machine: Machine): Flaky {
    const down = new Set<string>();
    const handle: Handle = {
        address: machine.address,
        configuration: machine.configuration,
        engine: machine.engine,
        entries: machine.entries,
        facts: machine.facts,
        guest: machine.guest,
        history: machine.history,
        home: machine.home,
        installed: machine.installed,
        installedEach: machine.installedEach,
        name: machine.name,
        mark: machine.mark,
        now: machine.now,
        read: machine.read,
        readEach: machine.readEach,
        remember: machine.remember,
        remove: machine.remove,
        root: machine.root,
        run: async (context, ...command) => {
            const said = command.join(' ');
            if (down.has(said)) {
                throw new Error('tailscale does not answer');
            }
            return await machine.run(context, ...command);
        },
        runGiven: machine.runGiven,
        turn: machine.turn,
        fileNaming: machine.fileNaming,
        turnedHere: machine.turnedHere,
        upheld: machine.upheld,
        turnedOn: machine.turnedOn,
    };
    return { down, handle, machine };
}

function on(system: System | undefined): Flaky {
    if (system === undefined) {
        throw new Error('the harness has no such system');
    }
    return flaky(
        newMachine(
            'box',
            declared({ bound: unbounded, drawn }),
            system.name === macos.name ? 'macos' : 'linux',
        ).on(system),
    );
}

function systems(
    shares: Readonly<Record<string, Served>>,
    listeners: readonly Listener[],
): readonly System[] {
    return systemsOf({
        network: {
            listening: listeners.map((one) => ({ address: one.address, http: 0, port: one.port })),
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

// value: each system by its name, signed in, its programs listening on each address and port said.
export function listening(
    ...listeners: readonly Listener[]
): readonly (readonly [string, () => Flaky])[] {
    return systems({}, listeners).map((system) => [system.name, () => on(system)] as const);
}

// value: what the tailnet of the machine serves, one line an entry: its port, its target, `funnel` when the internet
// reaches it, and `http` when it is served over plain http, read through the model's own `serve status`.
export async function tailnet(machine: Machine): Promise<readonly string[]> {
    const ran = await machine.run(background(), 'tailscale', 'serve', 'status', '--json');
    if (ran.exit !== 0) {
        throw new Error(`the tailnet was not read: ${JSON.stringify(ran)}`);
    }
    const said = fields(JSON.parse(ran.output));
    const web = fields(said.Web);
    return Object.keys(web)
        .toSorted()
        .map((at) => {
            const port = at.slice(at.indexOf(':') + 1);
            const proxy = fields(fields(fields(web[at]).Handlers)['/']).Proxy;
            const funnel = fields(said.AllowFunnel)[at] === true ? ' funnel' : '';
            const http = fields(fields(said.TCP)[port]).HTTP === true ? ' http' : '';
            return `${port} ${typeof proxy === 'string' ? proxy : ''}${funnel}${http}`;
        });
}

function fields(value: unknown): Readonly<Record<string, unknown>> {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        return {};
    }
    return Object.fromEntries(Object.entries(value));
}

// value: each share of an answer, one line: its port, its audience and its link.
export function shared(answered: Answered): readonly string[] {
    return answered.shares.map((one) => `${String(one.port)} ${one.to} ${one.link}`);
}

// value: each port of an answer that listens, one line: its port, who reaches it and where it listens.
export function listed(answered: Answered): readonly string[] {
    return answered.listening.map((one) => `${String(one.port)} ${one.reach} ${one.on.join(',')}`);
}

// value: what a call failed with, or `answered` when it did not.
export async function failure(promise: Promise<unknown>): Promise<string> {
    return await refusal(promise);
}

export async function share(
    p: Ports,
    machine: Handle,
    port: string,
    to: string,
): Promise<Answered> {
    return await p.share(background(), machine, { port, to });
}
