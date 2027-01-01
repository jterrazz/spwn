import type { Handler } from '@spwn/core/kernel/call/call';
import { helpWord, Program } from '@spwn/core/kernel/command/command';
import type { Dialled } from '@spwn/core/kernel/command/lines';
import { remote } from '@spwn/core/kernel/command/wire';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { dialled, trusted } from '@spwn/engine/dialled';
import type { Look } from '@spwn/engine/dialled';

import { asksHelp } from '../../../application/command/options.ts';
import { closed } from '../../../application/gateway/engine.ts';
import type { Answer, Engine } from '../../../application/gateway/engine.ts';

// value: how long the dial that asks whether the engine is open may take, the Go's `net.DialTimeout` of one second.
export const dialBound = 1000;

type Dial = (path: string) => Promise<{ readonly close: () => void }>;

// value: the wait of the dial's bound, handed by the composition root, which ends at once when its signal is aborted.
export type Bound = (cancelled: AbortSignal) => Promise<void>;

async function opened(path: string, dial: Dial): Promise<boolean> {
    try {
        const connection = await dial(path);
        connection.close();
        return true;
    } catch {
        return false;
    }
}

async function late(bound: Bound, cancelled: AbortSignal): Promise<boolean> {
    await bound(cancelled);
    return false;
}

// invariant: the engine is open when a dial to its socket opens within the bound; a dial that fails, or does not end
// within it, finds Spwn closed. A connection that opens late is still closed. The bound's wait is let go once the
// answer is known, so no timer outlives the question.
export async function reached(path: string, bound: Bound, dial: Dial = dialled): Promise<boolean> {
    if (path === '') {
        return false;
    }
    const answered = new AbortController();
    try {
        return await Promise.race([opened(path, dial), late(bound, answered.signal)]);
    } finally {
        answered.abort();
    }
}

// value: the engine as the command line reaches it: the program it composed, for the declaration of each call, the
// socket the engine answers on, the dial that opens a connection to it, and how its socket and folder are looked at
// for the user the command line runs as. `listing` holds the calls the command line answers alone, which the list of every
// command and the help name beside the engine's.
export class Socket implements Engine {
    readonly bound: Bound;
    readonly dial: (path: string) => Promise<Dialled>;
    readonly listing: readonly Handler[];
    readonly look: Look;
    readonly path: string;
    readonly program: Program;
    readonly uid: number;
    readonly unheard: () => boolean;

    constructor(socket: {
        readonly bound: Bound;
        readonly dial?: (path: string) => Promise<Dialled>;
        readonly look: Look;
        readonly listing?: readonly Handler[];
        readonly path: string;
        readonly program: Program;
        readonly uid: number;
        readonly unheard?: () => boolean;
    }) {
        this.bound = socket.bound;
        this.dial = socket.dial ?? dialled;
        this.look = socket.look;
        this.listing = socket.listing ?? [];
        this.path = socket.path;
        this.program = socket.program;
        this.uid = socket.uid;
        this.unheard = socket.unheard ?? (() => false);
    }

    // invariant: every dial of the engine's socket, the one that asks whether it is open and the one a call crosses,
    // is made only once the socket is judged trusted; one that is not refuses as a socket nothing answers on.
    private async guarded(path: string): Promise<Dialled> {
        if (!(await trusted(path, this.look, this.uid))) {
            throw closed;
        }
        return await this.dial(path);
    }

    // invariant: every call the command line asks is answered by the engine, through its socket, under the
    // declaration the program composed here: nothing the command line runs answers a call itself. The list of every
    // command and the help of one are the words of the machinery, said here. With nothing answering on the socket, a
    // call it declares is `closed`, and the terminal never starts an engine. So is one that opened a connection which
    // never said a byte, where `unheard` tells it.
    async ask(
        context: Context,
        words: readonly string[],
        each: (answer: Answer) => void,
    ): Promise<void> {
        if (
            words.length > 0 &&
            !asksHelp(words) &&
            this.names(words) &&
            !(await reached(this.path, this.bound, async (path) => await this.guarded(path)))
        ) {
            throw closed;
        }
        const asked = this.program.calls.map((handler) =>
            remote(handler.meta(), async () => await this.guarded(this.path)),
        );
        const listed =
            words.length === 0 || words[0] === helpWord || asksHelp(words) ? this.listing : [];
        const program = new Program({
            alone: this.program.alone,
            calls: [...asked, ...listed],
            excepted: this.program.excepted,
            hidden: this.program.hidden,
            name: this.program.name,
        });
        try {
            await program.answer(context, words, each);
        } catch (error) {
            throw this.unheard() && !context.signal.aborted ? closed : error;
        }
    }

    // value: whether the words name a call the program declares: the command line knows it from its own table, so a
    // command no call answers is unknown whether the engine is open or not.
    private names(words: readonly string[]): boolean {
        const [, found] = this.program.named(words);
        return found;
    }
}
