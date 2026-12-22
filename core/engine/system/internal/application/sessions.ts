import type { Answer, Door, Kernel } from '../../contract/kernel.ts';
import type { Sessions as Read, Session } from '../../contract/terminal.ts';

// value: the streams a session is read from, standard input then the stream of errors: standard output is the one a
// pipe most often takes.
const sessionStreams = [0, 2] as const;

// value: the sessions of the terminals of this computer, read from the system itself, through the door for the
// session a process is in, and through the kernel for its streams and for whether a process runs.
// invariant: the start of the computer is read once, as it is the same for as long as this process runs.
// invariant: the door is asked for only once a stream is found to be a terminal, so a process in none loads nothing.
export class Sessions implements Read {
    readonly booted: () => Promise<string>;
    readonly #door: () => Promise<Pick<Door, 'getsid'>>;
    readonly #kernel: Kernel;

    constructor(
        kernel: Kernel,
        door: () => Promise<Pick<Door, 'getsid'>>,
        booted: () => Promise<string>,
    ) {
        let read: Promise<string> | undefined;
        this.booted = async () => await (read ??= booted());
        this.#door = door;
        this.#kernel = kernel;
    }

    async here(): Promise<Session | undefined> {
        const numbers = await this.numbers();
        return numbers === undefined ? undefined : { booted: await this.booted(), ...numbers };
    }

    async numbers(): Promise<Omit<Session, 'booted'> | undefined> {
        for (const fd of sessionStreams) {
            const terminal = await this.#kernel.isatty(fd);
            if ('value' in terminal && terminal.value) {
                const described = this.#told(await this.#kernel.boot.fstat(fd), 'its terminal');
                const door = await this.#door();
                const id = this.#told(await door.getsid(this.#kernel.self.pid), 'its session');
                return { device: described.rdev, id };
            }
        }
        return undefined;
    }

    // invariant: a process in a terminal whose numbers the system does not say is refused, never one in no terminal.
    #told<Value>(answer: Answer<Value>, what: string): Value {
        if ('errno' in answer) {
            throw new Error(`the system does not say ${what}: ${this.#kernel.named(answer.errno)}`);
        }
        return answer.value;
    }

    // invariant: a session runs while a process of its number does: the system's leave to signal it or its refusal to
    // a user who may not both say it is there.
    async alive(id: number): Promise<boolean> {
        if (!Number.isInteger(id) || id <= 0) {
            return false;
        }
        const told = await this.#kernel.kill(id, 0);
        return 'value' in told || this.#kernel.named(told.errno) === 'EPERM';
    }
}
