import type { Door, Kernel } from '../../contract/kernel.ts';
import type { Sessions as Read, Session } from '../../contract/terminal.ts';

// value: the streams a session is read from, standard input then the stream of errors: standard output is the one a
// pipe most often takes.
const sessionStreams = [0, 2] as const;

// value: the sessions of the terminals of this computer, read from the system itself, through the door for the
// session a process is in, and through the kernel for its streams and for whether a process runs.
export class Sessions implements Read {
    readonly #door: Door;
    readonly #kernel: Kernel;

    constructor(kernel: Kernel, door: Door) {
        this.#door = door;
        this.#kernel = kernel;
    }

    async here(): Promise<Session | undefined> {
        const id = await this.#door.getsid(this.#kernel.self.pid);
        if ('errno' in id) {
            return undefined;
        }
        for (const fd of sessionStreams) {
            const terminal = await this.#kernel.isatty(fd);
            const described =
                'value' in terminal && terminal.value
                    ? await this.#kernel.boot.fstat(fd)
                    : undefined;
            if (described !== undefined && 'value' in described) {
                return { device: described.value.rdev, id: id.value };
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
        return 'value' in told || told.errno === this.#door.constants.EPERM;
    }
}
