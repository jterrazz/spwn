import { keyAsked } from '@spwn/core/engine/engine';
import { Program } from '@spwn/core/kernel/command/command';
import type { Dialled } from '@spwn/core/kernel/command/lines';
import { remote } from '@spwn/core/kernel/command/wire';
import { app, program } from '@spwn/core/kernel/configuration/place';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { exit, exitOK } from '@spwn/core/kernel/failure/failure';
import type { Exit } from '@spwn/core/kernel/failure/failure';
import { from, unexpected } from '@spwn/core/kernel/failure/mode';

import { closed } from './modes.ts';
import { told } from './opening.ts';

// value: what `devices key` is composed with: whether an engine of this user answers on its socket, trusted and
// dialled once; the dial of a connection to it; the stream it prints on, and the stream of refusals.
export type Keying = {
    readonly answers: () => Promise<boolean>;
    readonly dial: () => Promise<Dialled>;
    readonly err: (text: string) => void;
    readonly out: (text: string) => void;
};

function field(document: unknown, name: string): string {
    const held: unknown =
        typeof document === 'object' && document !== null ? Reflect.get(document, name) : undefined;
    return typeof held === 'string' ? held : '';
}

// invariant: `devices key` is the one command the program inside the app answers for a person (plan amendment 135,
// N8): the line Add a Mac asks on the other Mac is there before any command line is installed. The engine of this
// user that answers on its socket is asked `devices.key` alone, and what it answered is printed as the command line
// prints it: the public line alone on the first line, to be copied whole, then its fingerprint. The private half is
// never asked: the brick hands none. With no engine answering it says Spwn is not open, an answer with no key line is
// refused, never two empty lines that pass for a key, and every refusal is told on the stream of refusals with nothing
// printed.
export async function keyOf(context: Context, keying: Keying): Promise<Exit> {
    try {
        if (!(await keying.answers())) {
            throw closed.of(app);
        }
        let said = '';
        await new Program({ calls: [remote(keyAsked(), keying.dial)], name: program }).answer(
            context,
            ['devices', 'key'],
            (answer) => {
                said = `${field(answer.document, 'key')}\n${field(answer.document, 'fingerprint')}\n`;
            },
        );
        if (said.startsWith('\n') || said === '') {
            throw unexpected.of('the engine answered no device key line');
        }
        keying.out(said);
        return exitOK;
    } catch (error) {
        const refused = from(error);
        keying.err(told(refused));
        return exit(refused.mode.type);
    }
}
