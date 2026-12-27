import type { Context, Machine } from '@spwn/core/extension';

import {
    audience,
    audiences,
    notAPort,
    reserved,
    schemes,
    unknownAudience,
    unknownScheme,
    unnamed,
} from '../../contract/ports.ts';
import { port, shareable } from '../domain/ports.ts';
import type { Networks } from './networks.ts';
import type { Runner } from './runner.ts';
import { instead } from './tailscale.ts';

// value: a share as it is asked: its port, and the audience it names.
export type Wanted = { readonly shared: number; readonly to: string };

// invariant: a share and its plan refuse the same words, before anything is read of the machine; one that names no
// audience is asked for the private network.
export function wanted(
    name: string,
    input: { readonly port: string; readonly to: string },
): Wanted {
    const shared = shareable(input.port);
    if (shared === 'reserved') {
        throw reserved.of(`${name}: ${input.port}`);
    }
    if (shared === 'not-a-port') {
        throw notAPort.of(input.port);
    }
    const to = input.to === '' ? unnamed : input.to;
    if (!audiences.includes(to)) {
        throw unknownAudience.of(input.to);
    }
    return { shared, to };
}

export function portOf(word: string): number {
    const asked = port(word);
    if (asked === undefined) {
        throw notAPort.of(word);
    }
    return asked;
}

// value: whether the word of a switch of scheme asks for plain http.
export function plainOf(state: string): boolean {
    if (!schemes.includes(state)) {
        throw unknownScheme.of(state);
    }
    return state === 'off';
}

// value: what asks a machine which network would serve a share.
export type Asking = { readonly networks: Networks; readonly runner: Runner };

// invariant: a share beyond the machine is served by a machine whose Tailscale says it is signed in, asked before
// anything else; one with the machine alone asks nothing.
export async function serverOf(
    asking: Asking,
    context: Context,
    machine: Machine,
    { shared, to }: Wanted,
): Promise<Machine> {
    if (to === audience.local) {
        return machine;
    }
    const name = machine.name();
    const server = await asking.networks.server(context, machine);
    const said = server === machine ? name : instead(server.name(), name, shared);
    await asking.runner.signedIn(context, server, said);
    return server;
}
