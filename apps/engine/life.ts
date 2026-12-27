import type { Line, Log as Logged, Process } from '@spwn/core/engine/engine';
import type { Refused } from '@spwn/core/engine/engine/contract/status';
import type { Held, Hold, Local, Stat } from '@spwn/core/engine/system/contract';
import { program, socket as socketName } from '@spwn/core/kernel/configuration/place';
import { withCancel } from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { dirname, isAbsolute, join } from 'node:path';

import { One } from './guarded.ts';
import { commandLine, firstOf } from './linked.ts';
import { Log, logFile, logFolder } from './log.ts';
import { renewal } from './renewed.ts';

// value: what the system answers of a path, or the number of its refusal.
type Probed = { readonly errno: number } | { readonly value: Stat };

// value: what the process's life reads of the system, through the kernel and nothing else: a path stated with every
// link followed or none at its end, a dial of a socket, the program this process runs from, and whether another replaced it since.
export type Senses = {
    readonly dial: (
        path: string,
    ) => Promise<{ readonly errno: number } | { readonly value: { readonly end: () => void } }>;
    readonly executable: string;
    readonly lstat: (path: string) => Promise<Probed>;
    readonly replaced?: () => Promise<boolean>;
    readonly stat: (path: string) => Promise<Probed>;
};

// value: the engine as it is held, once its run holds its place: its turn, what ends its run once a call asked it,
// its folder, and the wait its log follows on.
export type Holding = {
    readonly ask: () => void;
    readonly folder: Held;
    readonly one: One;
    readonly wait: Local['wait'];
};

// value: the end a call asked of the engine: nothing yet, a quit, or a restart.
type Ending = 'again' | 'none' | 'quit';

// value: the line a call refused once a restart closed the turn says.
export const restarting = 'the engine starts again, and takes no call before it has';

// value: the line a call refused once a quit closed the turn says.
export const quitting = 'Spwn closes, and takes no call after it';

// value: the process the program runs in, as the calls of its own life ask it, for the engine held open: the folder of
// the program's state it reads, whether it holds the engine, and the end a call asked, nothing, a quit or a restart.
// The log it reads is the one the engine writes in that folder.
// invariant: an end is asked only of an engine held open, and once: the first one asked is the one kept, and each
// asking is told whether its end was kept. A quit and a restart close the engine's turn as they are asked, from within
// the turn they hold, so no call asked after either runs once it answered: a call behind a quit never runs after the
// quit said what it stopped, and none behind a restart runs before the engine starts again; the one before it ended,
// since the turn is one. No act of this run ever runs beside an act of the next.
export class Life implements Process {
    readonly #senses: Senses;
    readonly #state: string;
    readonly #foreign: () => Promise<string>;
    readonly #links: string;
    readonly #refused: (context: Context) => Promise<Refused | undefined>;
    #anew = false;
    #ending: Ending = 'none';
    #holding: Holding | undefined;

    constructor(given: {
        readonly foreign: () => Promise<string>;
        readonly links?: string;
        readonly refused?: (context: Context) => Promise<Refused | undefined>;
        readonly senses: Senses;
        readonly state: string;
    }) {
        this.#senses = given.senses;
        this.#state = given.state;
        this.#foreign = given.foreign;
        this.#links = given.links ?? '';
        this.#refused =
            given.refused ?? (async () => await Promise.resolve<Refused | undefined>(undefined));
    }

    hold(holding: Holding): void {
        this.#ending = 'none';
        this.#holding = holding;
    }

    letGo(): void {
        this.#holding = undefined;
    }

    end(again: boolean, anew = false): boolean {
        if (this.#holding === undefined || this.#ending !== 'none') {
            return false;
        }
        this.#anew = anew;
        this.#ending = again ? 'again' : 'quit';
        this.#holding.one.close(again ? restarting : quitting);
        return true;
    }

    // value: once a call answered, the run ends when that call asked it.
    answered(): void {
        if (this.#ending !== 'none') {
            this.#holding?.ask();
        }
    }

    asked(): boolean {
        return this.#ending !== 'none';
    }

    again(): boolean {
        return this.#ending === 'again';
    }

    // value: whether the run that ended was asked to start again here, which is forgotten as it is read, and the status
    // the process ends with: the one that has the app open the program that replaced this one, or none.
    restarted(): boolean {
        const again = this.#ending === 'again' && !this.#anew;
        this.#ending = 'none';
        return again;
    }

    status(): number {
        return this.#anew ? renewal : 0;
    }

    answers(): boolean {
        return this.#holding !== undefined;
    }

    running(): readonly string[] {
        return this.#holding?.one.running() ?? [];
    }

    held(): boolean {
        return this.#holding !== undefined;
    }

    async refused(context: Context): Promise<Refused | undefined> {
        return await this.#refused(context);
    }

    async foreign(): Promise<string> {
        return await this.#foreign();
    }

    // invariant: a socket is left when one stands at the engine's place, read with no link followed, and nothing
    // answers on it; it is never removed here.
    async stale(): Promise<string> {
        const socket = join(this.#state, socketName);
        const there = await this.#senses.lstat(socket);
        if (!('value' in there) || there.value.kind !== 'socket') {
            return '';
        }
        const dialled = await this.#senses.dial(socket);
        if ('value' in dialled) {
            dialled.value.end();
            return '';
        }
        return socket;
    }

    bundled(): string {
        const { executable } = this.#senses;
        const folder = dirname(executable);
        return isAbsolute(executable) && folder.endsWith('.app/Contents/Resources/bin')
            ? join(folder, commandLine)
            : '';
    }

    // invariant: the app starts the engine of its bundle again, held open, after every end it did not ask itself.
    comesBack(): boolean {
        return this.held() && this.bundled() !== '';
    }

    async replaced(): Promise<boolean> {
        return this.comesBack() && (await this.#senses.replaced?.()) === true;
    }

    async linked(): Promise<string> {
        const { own } = await this.first(program, [this.#links]);
        return own ? this.#links : '';
    }

    async first(
        name: string,
        search: readonly string[],
    ): Promise<{ readonly own: boolean; readonly path: string }> {
        return await firstOf(this.#senses, name, search);
    }

    // value: the log the engine writes in its folder, read through the folder its run holds; with none held, no line.
    log(): Logged {
        return {
            file: () => (this.#state === '' ? '' : join(this.#state, logFolder, logFile)),
            read: async (
                context: Context,
                follow: boolean,
                each: (lines: readonly Line[]) => void,
            ) => {
                const holding = this.#holding;
                if (holding === undefined) {
                    each([]);
                    return;
                }
                await new Log({
                    ended: () => this.#holding !== holding || this.asked(),
                    folder: holding.folder,
                    wait: holding.wait,
                }).read(context, follow, each);
            },
        };
    }
}

// value: what a run of the engine is handed of its life: its turn, the context it serves in and the one its watches
// answer in, what it does once a call answered, the line it closes with, and its end, which lets go of its life.
export type Living = {
    readonly letGo: () => void;
    readonly one: One;
    readonly said: { readonly answered: () => void; readonly closing: () => string };
    readonly serving: Context;
    readonly watching: Context;
};

// invariant: once a call that asked an end has answered, the run takes no new connection and ends its watches; every
// call it took then answers, within its grace, and its log says `quit`, or `restarting` with its pid, where an end it
// was not asked says `closed`.
export function living(
    life: Life | undefined,
    context: Context,
    run: {
        readonly folder: Held;
        readonly listener: { readonly stop: () => void };
        readonly local: Pick<Local, 'pid' | 'wait'>;
    },
): Living {
    const [serving, end] = withCancel(context);
    const [watching, unwatch] = withCancel(serving);
    const one = new One();
    life?.hold({
        ask: () => {
            unwatch();
            run.listener.stop();
        },
        folder: run.folder,
        one,
        wait: run.local.wait,
    });
    return {
        letGo: () => {
            life?.letGo();
            unwatch();
            end();
        },
        one,
        said: {
            answered: () => life?.answered(),
            closing: () => {
                if (life?.asked() !== true) {
                    return 'closed';
                }
                return life.again() ? `restarting, pid ${String(run.local.pid)}` : 'quit';
            },
        },
        serving,
        watching,
    };
}

// value: the stream the process is held by, taken once for every run of the engine in this process: each run is
// handed a hold that ends with the stream, or when that run lets it go, which lets go of nothing but itself.
export function heldOnce(held: () => Hold): () => Hold {
    let taken: Hold | undefined;
    return () => {
        taken ??= held();
        const stream = taken;
        const { promise, resolve } = Promise.withResolvers<undefined>();
        return {
            ended: Promise.race([stream.ended, promise]),
            release: async () => {
                resolve(undefined);
                await Promise.resolve();
            },
        };
    };
}

// invariant: the engine is run again in this process, by its own composition, for as long as a run ends on a
// restart, so the pid and the stream the parent holds stay the same; what a run is refused ends them all.
export async function lived<Refusal>(
    life: Life,
    run: () => Promise<Refusal | undefined>,
): Promise<Refusal | undefined> {
    for (;;) {
        const refused = await run();
        if (refused !== undefined || !life.restarted()) {
            return refused;
        }
    }
}
