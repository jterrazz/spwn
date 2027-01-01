import { withCancel } from '../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { unlessEnded } from '../../../../kernel/confirmation/racing.ts';
import {
    differs,
    forbidden,
    placed,
    prepare,
    readBack,
    told,
    waitAfter,
    ways,
} from '../domain/door.ts';
import type { Way } from '../domain/door.ts';
import type { Shell } from './gateway/guest.ts';
import { ShutError, wordsOf } from './shut.ts';
import { limited, within } from './timed.ts';

// value: one connection a program of a guest opened on the socket of its door. `carries` says that a session the engine
// allowed crosses it, until what it answers is called: what it brings is then a command's.
export type Inward = {
    readonly carries?: () => () => void;
    readonly close: () => void;
    readonly drained: () => Promise<void>;
    readonly read: () => Promise<Uint8Array | undefined>;
    readonly write: (bytes: Uint8Array) => void;
};

// value: a guest's sshd as its door is opened through it: what runs there, what it says it allows, the connections made
// to a socket of it, and its end.
export type Doorway = Shell & {
    readonly allows: (context: Context) => Promise<string>;
    readonly gone: Promise<Error | undefined>;
    readonly inward: (
        context: Context,
        path: string,
        take: (connection: Inward) => void,
    ) => Promise<void>;
};

// value: who calls through a door: one machine, by its creation and its id.
export type Caller = { readonly creation: string; readonly id: string };

// value: a machine made whole that runs now, with the identity of the disk its record keeps, empty when
// it keeps none, the system it runs, and why no door ever opens in it when its record alone says so.
export type Running = Caller & {
    readonly barred?: string | undefined;
    readonly disk: string;
    readonly system: string;
};

// value: what answers one connection of a machine, by the way it came, until it ends or its context does.
export type Answer = (context: Context, connection: Inward, caller: Caller, way: Way) => void;

export type DoorPorts = {
    // value: a new connection to a machine, by the key pinned for it.
    readonly dial: (context: Context, id: string) => Promise<Doorway>;
    // value: brings a machine to the program of this build, and says why it has not got it, none when it has.
    readonly keep: (context: Context, one: Running) => Promise<string | undefined>;
    readonly now: () => number;
    // value: every machine made whole, run or not, as the records of this Mac say it.
    readonly kept: (context: Context) => Promise<readonly Running[]>;
    // value: whether the disk under a machine is the one its record keeps, none when it could not be read.
    readonly proved: (context: Context, one: Running) => Promise<boolean | undefined>;
    readonly running: (context: Context) => Promise<readonly Running[]>;
    readonly wait: (signal: AbortSignal, milliseconds: number) => Promise<void>;
};

type Held = {
    creation: string;
    readonly leave: () => void;
    standing?: Promise<void>;
    why: string | undefined;
};

// value: how long a step of an opening is given, and how long a door stood open before its next cut counts as a first
// one, in milliseconds.
const stepTime = 30_000;
const steady = 60_000;

const opening = 'Spwn is opening it';

const decoder = new TextDecoder();

async function said(context: Context, shell: Shell, words: readonly string[]): Promise<string> {
    const { errors, exit, output } = await shell.run(context, words);
    if (exit !== 0) {
        throw new Error(
            `\`${words[0]}\` failed in the machine: ${told(errors) || 'it said nothing'}`,
        );
    }
    return decoder.decode(output);
}

// invariant: a refusal of the socket names no cause, so what the guest's sshd allows is read there, and a setting that
// forbids it is the reason said.
async function refused(context: Context, shell: Doorway, error: unknown): Promise<Error> {
    const setting = forbidden(await shell.allows(context).catch(() => ''));
    return new Error(setting ?? `the machine refused its socket: ${wordsOf(error)}`, {
        cause: error,
    });
}

async function socketOf(
    context: Context,
    shell: Doorway,
    { system }: Running,
    take: (connection: Inward, way: Way) => void,
): Promise<void> {
    const path = placed(await said(context, shell, prepare()));
    if (path === undefined) {
        throw new Error('the machine did not say where its socket goes');
    }
    try {
        for (const [way, at] of ways(path)) {
            await shell.inward(context, at, (connection) => {
                take(connection, way);
            });
        }
    } catch (error) {
        throw await refused(context, shell, error);
    }
    const wrong = differs(await said(context, shell, readBack(system, path)));
    if (wrong !== undefined) {
        throw new Error(wrong);
    }
}

// invariant: each machine made whole that runs has one door, private sockets in it that lead to this engine over a
// connection of its own, which the engine opens: nothing listens on a port. A door opens only on the very disk its
// record keeps, over the key pinned for it, with the program of this build in it, and only when its folder and its
// sockets read back as the user's alone. It is opened after each start, and again after a cut or a step that failed,
// each time later, only while its machine runs: nothing but another disk, no pinned key, no program or no room for it
// keeps it shut until the next start. What stands in the way is kept, inert and cut, for whoever shows the machine. A caller is the creation the
// opening read on this Mac, held beside its connection: nothing a guest writes names it.
export class Doors {
    readonly #given: DoorPorts;
    readonly #held = new Map<string, Held>();
    readonly #step: number;
    #listing = false;
    #begun: undefined | { readonly answer: Answer; readonly context: Context };

    constructor(given: DoorPorts, step = stepTime) {
        this.#given = given;
        this.#step = step;
    }

    // invariant: nothing opens before something answers; from then on the machines already running get theirs too, so an
    // engine updated under them reaches them again. Ending the context shuts every door.
    readonly begin = async (context: Context, answer: Answer): Promise<void> => {
        this.#begun = { answer, context };
        this.#listing = true;
        for (let failed = 1; !context.signal.aborted; failed += 1) {
            try {
                for (const { id } of await this.#given.running(context)) {
                    if (!this.#held.has(id)) {
                        this.started(id);
                    }
                }
                this.#listing = false;
                return;
            } catch {
                await this.#given.wait(context.signal, waitAfter(failed));
            }
        }
    };

    // value: why the door of a machine is shut, none when it is open or nothing was tried.
    readonly why = (id: string): string | undefined => this.#held.get(id)?.why;

    // value: why the door of a running machine is shut, as a person is told it.
    // invariant: a door is said to be opening only once its record lets one open: what bars it for good is said from the
    // first answer, before its opening read anything, and before the machines that run were listed.
    readonly told = async (context: Context, id: string): Promise<string | undefined> => {
        const before = this.#held.get(id);
        if (before === undefined ? !this.#listing : before.why !== opening) {
            return before?.why;
        }
        const kept = await this.#given.kept(context).catch(() => []);
        const one = kept.find((each) => each.id === id);
        const now = this.#held.get(id);
        if (now !== undefined) {
            return now.why === opening ? (one?.barred ?? opening) : now.why;
        }
        return one === undefined || !this.#listing ? undefined : (one.barred ?? opening);
    };

    // invariant: a machine just started gets a new door in the place of the one before, and its start waits for nothing
    // of it.
    readonly started = (id: string): void => {
        if (this.#begun === undefined) {
            return;
        }
        const { answer, context } = this.#begun;
        this.#held.get(id)?.leave();
        const [lived, leave] = withCancel(context);
        const held: Held = { creation: '', leave, why: opening };
        this.#held.set(id, held);
        held.standing = this.#stand(lived, { answer, held, id });
    };

    // invariant: a creation forgotten loses its door, its calls and its watches at once, one still being opened too;
    // another machine made under its name since keeps its own.
    readonly forget = (creation: string): void => {
        for (const [id, held] of this.#held) {
            if (
                held.creation === creation ||
                (held.creation === '' && creation.startsWith(`${id}@`))
            ) {
                held.leave();
                this.#held.delete(id);
            }
        }
    };

    async #stand(
        context: Context,
        asked: { readonly answer: Answer; readonly held: Held; readonly id: string },
    ): Promise<void> {
        const { held, id } = asked;
        for (let failed = 0; !context.signal.aborted;) {
            let stood = 0;
            try {
                const running = await this.#given.running(context);
                const one = running.find((each) => each.id === id);
                if (one === undefined || (held.creation !== '' && held.creation !== one.creation)) {
                    this.#drop(id, held);
                    return;
                }
                held.creation = one.creation;
                stood = await this.#open(context, one, asked);
                held.why = 'its connection ended, and Spwn opens it again';
            } catch (error) {
                held.why = told(wordsOf(error));
                if (error instanceof ShutError) {
                    return;
                }
            }
            failed = stood > steady ? 1 : failed + 1;
            await this.#given.wait(context.signal, waitAfter(failed));
        }
    }

    #drop(id: string, held: Held): void {
        if (this.#held.get(id) === held) {
            this.#held.delete(id);
        }
    }

    // value: one opening, from its proofs to the end of its connection, and how long it stood open: the time it took to
    // open buys nothing, so a guest that is slow on purpose waits longer each time.
    async #open(
        context: Context,
        one: Running,
        { answer, held }: { readonly answer: Answer; readonly held: Held },
    ): Promise<number> {
        if (one.barred !== undefined) {
            throw new ShutError(one.barred);
        }
        const proved = await this.#given.proved(context, one);
        if (proved === undefined) {
            throw new Error('its disk could not be read');
        }
        if (!proved) {
            throw new ShutError('its disk is not proved to be the one Spwn made');
        }
        const lacking = await this.#given.keep(context, one);
        if (lacking !== undefined) {
            throw new ShutError(lacking);
        }
        const shell = limited(
            await this.#given.dial(within(context, this.#step), one.id),
            this.#step,
        );
        const [lived, leave] = withCancel(context);
        const caller = { creation: one.creation, id: one.id };
        try {
            await socketOf(lived, shell, one, (connection, way) => {
                if (held.why !== undefined || lived.signal.aborted) {
                    connection.close();
                    return;
                }
                answer(lived, connection, caller, way);
            });
            held.why = undefined;
            const from = this.#given.now();
            await unlessEnded(lived.signal, shell.gone);
            return this.#given.now() - from;
        } finally {
            leave();
            await shell.close();
        }
    }
}
