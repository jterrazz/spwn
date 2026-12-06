import { identified, reaches } from '@spwn/core';
import { Program } from '@spwn/core/kernel/command/command';
import type { Dialled } from '@spwn/core/kernel/command/lines';
import { remote } from '@spwn/core/kernel/command/wire';
import { app, program } from '@spwn/core/kernel/configuration/place';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { exit, exitOK } from '@spwn/core/kernel/failure/failure';
import type { Exit } from '@spwn/core/kernel/failure/failure';
import { from } from '@spwn/core/kernel/failure/mode';

import { closed, unreached } from './modes.ts';
import { told } from './opening.ts';

// value: what `internal pipe` is composed with: whether an engine of this user answers on its socket, trusted and
// dialled once; the dial of a connection to it; the carrying of the session to a machine's port 22 at an address; and
// the stream of refusals.
export type Piping = {
    readonly answers: () => Promise<boolean>;
    readonly carry: (context: Context, address: string) => Promise<void>;
    readonly dial: () => Promise<Dialled>;
    readonly err: (text: string) => void;
};

function addressOf(document: unknown): string {
    const held: unknown =
        typeof document === 'object' && document !== null
            ? Reflect.get(document, 'address')
            : undefined;
    return typeof held === 'string' ? held : '';
}

// invariant: a guest is never this Mac: an address that is no host, or that names the loopback (`127.0.0.0/8`, `::1`,
// `localhost`), is no address of a guest, so the session is never carried to a port 22 of this Mac.
function guest(address: string): boolean {
    const host = address.replace(/^\[(?<inner>.*)\]$/u, '$<inner>').toLowerCase();
    if (host === '' || /\s/u.test(host)) {
        return false;
    }
    return !(
        host === 'localhost' ||
        host.endsWith('.localhost') ||
        host === '::1' ||
        host === '0:0:0:0:0:0:0:1' ||
        host.startsWith('127.')
    );
}

function said(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

// invariant: `internal pipe <machine>` is the ProxyCommand of Spwn's own ssh configuration (Go `main.go:137`,
// `reach.go:141`): the machine named is judged a machine's id before anything is asked, so no word of it is read as
// a flag or a help; the engine of this user that answers on its socket is asked where the machine runs now, by
// `machines.ssh` alone, then the session is carried between the standard streams and the machine's port 22, and
// nothing else is printed: every refusal is told on the stream of refusals before the first byte. It verifies nothing
// itself: the host key is the owner's ssh's to hold to the pin.
export async function pipe(context: Context, machine: string, piping: Piping): Promise<Exit> {
    try {
        identified(machine);
        if (!(await piping.answers())) {
            throw closed.of(app);
        }
        const calls = reaches()
            .filter((meta) => meta.name === 'machines.ssh')
            .map((meta) => remote(meta, piping.dial));
        let address = '';
        await new Program({ calls, name: program }).answer(
            context,
            ['machines', 'ssh', machine],
            (answer) => {
                address = addressOf(answer.document) || address;
            },
        );
        if (!guest(address)) {
            throw unreached.of(
                `${machine} at ${JSON.stringify(address)}: not the address of a guest`,
            );
        }
        try {
            await piping.carry(context, address);
        } catch (error) {
            throw unreached.of(`${machine} at ${address}: ${said(error)}`);
        }
        return exitOK;
    } catch (error) {
        const refused = from(error);
        piping.err(told(refused));
        return exit(refused.mode.type);
    }
}
