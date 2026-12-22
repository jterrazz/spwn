import type { Door, Kernel } from '../../contract/kernel.ts';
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
        for (const fd of sessionStreams) {
            const terminal = await this.#kernel.isatty(fd);
            const described =
                'value' in terminal && terminal.value
                    ? await this.#kernel.boot.fstat(fd)
                    : undefined;
            if (described !== undefined && 'value' in described) {
                const door = await this.#door();
                const id = await door.getsid(this.#kernel.self.pid);
                return 'errno' in id
                    ? undefined
                    : {
                          booted: await this.booted(),
                          device: described.value.rdev,
                          id: id.value,
                      };
            }
        }
        return undefined;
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
