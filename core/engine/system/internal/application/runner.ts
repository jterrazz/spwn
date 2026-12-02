import type { Context } from '../../../../kernel/confirmation/context.ts';
import { failed, interrupted, noProgram, tooLoud } from '../../contract/errors.ts';
import type { Child, Exit, Kernel } from '../../contract/kernel.ts';
import type { Command, Ran, Runner as Runs } from '../../contract/local.ts';
import { Said } from './said.ts';

// value: the most a program says when its command names no bound, a mebibyte.
export const defaultMost = 1_048_576;

// value: how long the streams of a program that ended are waited for when a child it left still holds them, in
// milliseconds, as the Go waits them; past it, what was read is the answer, and the group is ended.
const waitDelay = 1000;

// value: a path from the root, made clean: no empty name, no `.`, and a `..` taking the name before it away.
function cleaned(path: string): string {
    const kept: string[] = [];
    for (const name of path.split('/')) {
        if (name === '..') {
            kept.pop();
        } else if (name !== '' && name !== '.') {
            kept.push(name);
        }
    }
    return `/${kept.join('/')}`;
}

// value: the environment a command is handed, as the child receives it: each line `NAME=value`, a name written twice
// the last of its values; a line with no `=` or no name is refused before anything runs. The names are gathered in a
// map and its entries made own properties, so a name such as `__proto__` is a variable like any other.
function environmentOf(command: Command): Readonly<Record<string, string>> {
    const environment = new Map<string, string>();
    for (const line of command.env ?? []) {
        const at = line.indexOf('=');
        if (at < 1) {
            throw failed.because(command.program, 'a line of its environment is no NAME=value');
        }
        environment.set(line.slice(0, at), line.slice(at + 1));
    }
    return Object.fromEntries(environment);
}

// value: the folders a bare name is looked for in: those of each `PATH=` line of the command's environment, in the
// order the lines are written, as the Go looks.
function paths(command: Command): readonly string[] {
    return (command.env ?? [])
        .filter((line) => line.startsWith('PATH='))
        .flatMap((line) => line.slice('PATH='.length).split(':'));
}

// value: whether a mode lets someone run the file: any of its three bits of running.
function runnable(mode: number): boolean {
    return [1, 8, 64].some((bit) => Math.floor(mode / bit) % 2 === 1);
}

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

// value: the programs of a computer, each run in a session of its own over the kernel it is handed, so that it has no
// terminal to ask through and ends with everything it started.
export class Runner implements Runs {
    readonly #kernel: Kernel;

    constructor(kernel: Kernel) {
        this.#kernel = kernel;
    }

    // invariant: a command is resolved on its own PATH, started in a session of its own, whose process group it leads,
    // with its environment alone, its input and nothing more to read, and no controlling terminal; and the group is
    // ended when its leader exits, when its context ends, and when it says more than its bound; so it answers with
    // nothing it started left, even a child that holds its pipes.
    async run(context: Context, command: Command): Promise<Ran> {
        const environment = environmentOf(command);
        const program = await this.#resolve(command.program, paths(command));
        const started = await this.#kernel.spawn({
            args: [...(command.args ?? [])],
            environment,
            ...(command.dir === undefined || command.dir === '' ? {} : { folder: command.dir }),
            program,
            session: true,
            streams: 'piped',
        });
        if ('errno' in started) {
            throw failed.because(command.program, this.#kernel.named(started.errno));
        }
        const most = command.most !== undefined && command.most > 0 ? command.most : defaultMost;
        const { exit, said } = await this.#ended(context, started.value, command, most);
        if (said.over) {
            throw tooLoud.of(command.program);
        }
        if (context.signal.aborted) {
            throw interrupted.of(command.program);
        }
        if ('signal' in exit) {
            throw exit.signal === 'SIGINT'
                ? interrupted.of(command.program)
                : failed.because(command.program, exit.signal);
        }
        return { errors: said.text('errors'), exit: exit.code, output: said.text('output') };
    }

    // invariant: the group the child leads is ended with SIGKILL: once its context ends, once it says past its bound,
    // and once its leader exited and its streams ended or were waited for; a group already gone is no failure. Then this
    // process's ends of the two streams are let go, as Go closes its pipes after its wait, so a child that left the
    // group and holds them costs the engine no descriptor.
    async #ended(
        context: Context,
        child: Child,
        command: Command,
        most: number,
    ): Promise<{ readonly exit: Exit; readonly said: Said }> {
        const group = child.pid;
        const end = async (): Promise<void> => {
            await this.#kernel.kill(-group, 'SIGKILL');
        };
        const said = new Said(most);
        const reading = Promise.all([
            said.drain(child.output, 'output', end),
            said.drain(child.errors, 'errors', end),
        ]);
        const fed = this.#fed(child, command);
        const stopped = abortion(context.signal);
        try {
            const first = await Promise.race([child.exited, stopped.aborted]);
            if (first === undefined) {
                await end();
            }
            const exit = await child.exited;
            const waited = new AbortController();
            await Promise.race([
                reading,
                this.#kernel.clock.timer(this.#kernel.clock.now() + waitDelay, waited.signal),
            ]);
            waited.abort();
            said.closed = true;
            await end();
            await child.close();
            await reading;
            await fed;
            return { exit, said };
        } finally {
            stopped.release();
        }
    }

    // invariant: the input is written whole then ended, or ended at once when there is none, so the program reads it
    // and nothing past it; a program that ends before it reads its input is no failure, as the Go's.
    async #fed(child: Child, command: Command): Promise<void> {
        const { input } = command;
        const bytes = input === undefined || input.empty() ? undefined : input.reveal();
        if (bytes !== undefined) {
            await child.write(bytes);
        }
        try {
            await child.end();
        } catch {
            return;
        }
    }

    // invariant: a bare name is found on the PATHs the command is given, never on the engine's, each folder of them taken
    // only from the root; a name with a `/` is taken only whole, from the root; `.`, `..` and an empty name are no
    // program; what is found is a plain file, its links followed, that someone may run.
    async #resolve(name: string, folders: readonly string[]): Promise<string> {
        if (name.includes('/')) {
            if (!name.startsWith('/') || !(await this.#runs(name))) {
                throw noProgram.of(name);
            }
            return name;
        }
        if (name !== '' && name !== '.' && name !== '..') {
            for (const folder of folders) {
                const candidate = cleaned(`${folder}/${name}`);
                if (folder.startsWith('/') && (await this.#runs(candidate))) {
                    return candidate;
                }
            }
        }
        throw noProgram.of(name);
    }

    async #runs(file: string): Promise<boolean> {
        const told = await this.#kernel.boot.stat(file);
        return 'value' in told && told.value.kind === 'file' && runnable(told.value.mode % 0o1000);
    }
}
