import type { Context } from '../../../../kernel/confirmation/context.ts';
import {
    failed,
    interrupted,
    rootUnsupervised,
    tooLoud,
    UnstartedError,
} from '../../contract/errors.ts';
import type { Child, Exit, Kernel } from '../../contract/kernel.ts';
import type { Command, Ending, Ran, Runner as Runs, Talk } from '../../contract/local.ts';
import { environmentOf, resolved } from './resolved.ts';
import { Said } from './said.ts';

// value: the most a program says when its command names no bound, a mebibyte.
export const defaultMost = 1_048_576;

// value: how long the streams of a program that ended are waited for when a child it left still holds them, in
// milliseconds, as the Go waits them; past it, what was read is the answer, and the group is ended.
const waitDelay = 1000;

// value: how long a program asked to stop is given to end by itself before it is killed, in milliseconds: two
// seconds in a session of its own; five in this process's session, where the child of a plan runs its sudo alone,
// whose guard, handed SIGTERM by sudo, gives the step's processes one second to end and then kills them all.
const stopDelay: Readonly<Record<Sessions, number>> = { own: 2000, shared: 5000 };

// value: the exit of a sudo whose program, the guard of a step, was killed: 128 plus SIGKILL.
const killedGuard = 137;

// invariant: a sudo stopped in this process's session that ended killed, by this runner at its bound or by 137, left
// its guard's sweep unproved; any other stop is an interrupt.
function stoppedBy(sessions: Sessions, exit: Exit, program: string): Error {
    const killed = 'signal' in exit ? exit.signal === 'SIGKILL' : exit.code === killedGuard;
    return sessions === 'shared' && killed ? rootUnsupervised.of(program) : interrupted.of(program);
}

// value: where a program runs: in a session of its own, whose group it leads, or in this process's session and group.
// The child of a plan runs its sudo in its own session, since sudo keys the ticket it gives to the session it runs in.
export type Sessions = 'own' | 'shared';

// value: the end of a signal, as a promise that settles once it is aborted, and the letting go of its listener.
function abortion(signal: AbortSignal): {
    readonly aborted: Promise<undefined>;
    readonly release: () => void;
} {
    const { promise, resolve } = Promise.withResolvers<undefined>();
    const told = (): void => {
        resolve(undefined);
    };
    if (signal.aborted) {
        told();
    }
    signal.addEventListener('abort', told, { once: true });
    return {
        aborted: promise,
        release: () => {
            signal.removeEventListener('abort', told);
        },
    };
}

// value: the programs of a computer, each run over the kernel it is handed, in a session of its own by default, so
// that it has no terminal to ask through and ends with everything it started; or in this process's session, for the
// child of a plan, which has no terminal either.
export class Runner implements Runs {
    readonly #kernel: Kernel;
    readonly #sessions: Sessions;

    constructor(kernel: Kernel, sessions: Sessions = 'own') {
        this.#kernel = kernel;
        this.#sessions = sessions;
    }

    // invariant: a command is resolved on its own PATH, started with its environment alone, its input and nothing more
    // to read, in a session of its own whose process group it leads, or in this process's; it is asked to stop when its
    // context ends and when it says more than its bound, then killed past a bound; and in a session of its own, its
    // group is ended once its leader exits, so it answers with nothing it started left, even a child that holds its
    // pipes. A context that ended before the start starts nothing: an engine that stops waits for no new program.
    // One that was never started answers `UnstartedError`, whatever kept it.
    async run(context: Context, command: Command): Promise<Ran> {
        const environment = environmentOf(command);
        const program = await resolved(this.#kernel, command);
        if (context.signal.aborted) {
            throw new UnstartedError(interrupted, command.program);
        }
        const started = await this.#kernel.spawn({
            args: [...(command.args ?? [])],
            environment,
            ...(command.dir === undefined || command.dir === '' ? {} : { folder: command.dir }),
            program,
            session: this.#sessions === 'own',
            streams: 'piped',
        });
        if ('errno' in started) {
            const why = this.#kernel.named(started.errno);
            throw new UnstartedError(failed, command.program, why);
        }
        command.started?.(started.value.pid);
        const most = command.most !== undefined && command.most > 0 ? command.most : defaultMost;
        const { exit, said } = await this.#ended(context, started.value, command, most);
        return this.#answered(context, command.program, exit, said);
    }

    async signalled(leader: number, signal: Ending): Promise<void> {
        await this.#kernel.kill(-leader, signal);
    }

    // invariant: a program too loud or stopped answers its error; in this process's session, a sudo that ended by
    // SIGKILL unasked, killed or killing itself as its guard was, is unproved the same way as one stopped and killed;
    // any other signal is an interrupt or a failure; a program that ended by itself answers what it said.
    #answered(context: Context, program: string, exit: Exit, said: Said): Ran {
        if (said.over) {
            throw tooLoud.of(program);
        }
        if (context.signal.aborted) {
            throw stoppedBy(this.#sessions, exit, program);
        }
        if (!('signal' in exit)) {
            const bytes = said.bytes();
            return {
                ...(bytes === undefined ? {} : { bytes }),
                errors: said.text('errors'),
                exit: exit.code,
                output: said.text('output'),
            };
        }
        if (this.#sessions === 'shared' && exit.signal === 'SIGKILL') {
            throw rootUnsupervised.of(program);
        }
        throw exit.signal === 'SIGINT'
            ? interrupted.of(program)
            : failed.because(program, exit.signal);
    }

    // invariant: once its context ends, or once it says past its bound, the child is asked to stop with SIGTERM, which
    // sudo hands to the command it runs, and is given a bound to end; then what is left is killed with SIGKILL: the
    // group it leads, or the child alone when it runs in this process's group. The group a child leads is killed again
    // once its leader exited and its streams ended or were waited for; a group already gone is no failure. Then this
    // process's ends of the two streams are let go, as Go closes its pipes after its wait, so a child that left the
    // group and holds them costs the engine no descriptor.
    async #ended(
        context: Context,
        child: Child,
        command: Command,
        most: number,
    ): Promise<{ readonly exit: Exit; readonly said: Said }> {
        let gone = false;
        const exited = (async (): Promise<Exit> => {
            const exit = await child.exited;
            gone = true;
            return exit;
        })();
        const swept = async (): Promise<void> => {
            if (this.#sessions === 'own') {
                await this.#kernel.kill(-child.pid, 'SIGKILL');
            } else if (!gone) {
                await this.#kernel.kill(child.pid, 'SIGKILL');
            }
        };
        let stopping: Promise<void> | undefined;
        const stop = async (): Promise<void> => {
            stopping ??= this.#stopped(child.pid, exited, swept);
            await stopping;
        };
        const said = new Said(most, command.bytes === true);
        const fed =
            command.talk === undefined ? this.#fed(child, command) : talked(child, command.talk);
        const reading = Promise.all([
            said.drain(child.output, 'output', {
                end: stop,
                ...(command.heard === undefined ? {} : { heard: command.heard }),
                ...(fed.told === undefined ? {} : { told: fed.told }),
            }),
            said.drain(child.errors, 'errors', { end: stop }),
        ]);
        const stopped = abortion(context.signal);
        try {
            const first = await Promise.race([exited, stopped.aborted]);
            if (first === undefined) {
                await stop();
            }
            const exit = await exited;
            const waited = new AbortController();
            await Promise.race([
                reading,
                this.#kernel.clock.timer(this.#kernel.clock.now() + waitDelay, waited.signal),
            ]);
            waited.abort();
            said.closed = true;
            await swept();
            await child.close();
            await reading;
            await fed.done();
            return { exit, said };
        } finally {
            stopped.release();
        }
    }

    // invariant: a child asked to stop is sent SIGTERM alone, then given the bound to end, then swept.
    async #stopped(pid: number, exited: Promise<Exit>, swept: () => Promise<void>): Promise<void> {
        await this.#kernel.kill(pid, 'SIGTERM');
        const waited = new AbortController();
        await Promise.race([
            exited,
            this.#kernel.clock.timer(
                this.#kernel.clock.now() + stopDelay[this.#sessions],
                waited.signal,
            ),
        ]);
        waited.abort();
        await swept();
    }

    // invariant: the input is written whole then ended, or ended at once when there is none, so the program reads it
    // and nothing past it; a program that ends before it reads its input is no failure, as the Go's.
    #fed(child: Child, command: Command): Fed {
        const feeding = (async (): Promise<void> => {
            const { input } = command;
            const bytes = input === undefined || input.empty() ? undefined : input.reveal();
            if (bytes !== undefined) {
                await child.write(bytes);
            }
            await ended(child);
        })();
        return {
            done: async () => {
                await feeding;
            },
        };
    }
}

// value: the feeding of a program's input: its end, waited once the program ended, and, for a program talked with,
// what is told each chunk of its output as it is read.
type Fed = {
    readonly done: () => Promise<void>;
    readonly told?: (chunk: Uint8Array) => void;
};

async function ended(child: Child): Promise<void> {
    try {
        await child.end();
    } catch {
        return;
    }
}

// invariant: a program talked with is written its first words as it starts, then each answer of its talk to a chunk of
// its output, in the order they were answered, each write after the one before; reading its output never waits on a
// write, so neither side fills a pipe the other waits on. An answer of none, a talk that throws, or the program's own
// end ends its input, once, after every write before it.
function talked(child: Child, talk: Talk): Fed {
    const queue: ('end' | Uint8Array)[] = [talk.first];
    let pushed = Promise.withResolvers<undefined>();
    let over = false;
    const push = (one: 'end' | Uint8Array): void => {
        if (!over) {
            over = one === 'end';
            queue.push(one);
            pushed.resolve(undefined);
        }
    };
    const writing = (async (): Promise<void> => {
        for (;;) {
            const next = queue.shift();
            if (next === 'end') {
                await ended(child);
                return;
            }
            if (next === undefined) {
                await pushed.promise;
                pushed = Promise.withResolvers<undefined>();
            } else {
                await child.write(next);
            }
        }
    })();
    return {
        done: async () => {
            push('end');
            await writing;
        },
        told: (chunk) => {
            if (over) {
                return;
            }
            let answer: Uint8Array | undefined;
            try {
                answer = talk.next(chunk);
            } catch {
                answer = undefined;
            }
            if (answer === undefined) {
                push('end');
            } else if (answer.length > 0) {
                push(answer);
            }
        },
    };
}
