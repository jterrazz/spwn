import { phased } from '../../../../../kernel/call/phased.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { silent } from '../../../../../kernel/failure/mode.ts';
import type { Mode } from '../../../../../kernel/failure/mode.ts';
import { noImage, noMachine, running, unlocked } from '../../../contract/modes.ts';
import type { Host as Port, Ran, Sized } from '../../../internal/application/gateway/host.ts';
import { disk as sizedDisk } from '../../../internal/domain/machine.ts';
import type { Machine, Order, Size } from '../../../internal/domain/machine.ts';
import { free } from '../../../internal/domain/name.ts';

function byId(one: Machine, other: Machine): number {
    return one.id < other.id ? -1 : one.id > other.id ? 1 : 0;
}

// value: a machine as a proof lays it: its id its name when it gives none.
export type Laid = Omit<Machine, 'id'> & { readonly id?: string };

function laid(one: Laid): Machine {
    return { ...one, id: one.id ?? one.name };
}

// value: a host held in memory. `changes` are what happens to the fleet while it is watched, one notice each;
// `images` the images a machine is made from, none being any image at all; `disk` the disk of every image, in
// gigabytes; `consoles` the console of each machine by id, line by line; `unlocked` the machines whose start is not
// read locked down, which stay stopped; `fails` the machines whose start fails in a mode of the brick, which stay
// stopped; `sizes` the size each machine holds now, by id; `silent` the machines whose agent answers no command, and
// `ran` the id of each machine a command was run on, in order.
export class Host implements Port {
    readonly silent = new Set<string>();
    readonly ran: string[] = [];
    changes: readonly Laid[] = [];
    consoles = new Map<string, readonly string[]>();
    disk = 0;
    fails = new Map<string, Mode>();
    images: readonly string[] | undefined;
    sizes = new Map<string, Sized>();
    unlocked: readonly string[] = [];
    #fleet: Machine[];
    readonly #says = new Map<string, Ran>();

    constructor(...fleet: readonly Laid[]) {
        this.#fleet = fleet.map(laid);
    }

    // invariant: a command the host was not told answers exit 127, as a shell does for a program it does not have.
    says(output: string, exit: number, ...command: readonly string[]): this {
        this.#says.set(command.join(' '), { exit, output });
        return this;
    }

    async run(_context: Context, id: string, command: readonly string[]): Promise<Ran> {
        this.ran.push(id);
        if (this.silent.has(id)) {
            throw silent.of(id);
        }
        return await Promise.resolve(
            this.#says.get(command.join(' ')) ?? { exit: 127, output: '' },
        );
    }

    async machines(): Promise<readonly Machine[]> {
        return await Promise.resolve(this.#fleet.toSorted(byId));
    }

    async start(_context: Context, id: string): Promise<void> {
        if (this.unlocked.includes(id)) {
            throw unlocked.of(id);
        }
        const failing = this.fails.get(id);
        if (failing !== undefined) {
            throw failing.of(id);
        }
        this.#set({ id, name: id, state: 'running' });
        await Promise.resolve();
    }

    async stop(_context: Context, id: string): Promise<void> {
        this.#set({ id, name: id, state: 'stopped' });
        await Promise.resolve();
    }

    async delete(_context: Context, id: string): Promise<undefined> {
        if (this.#fleet.some((one) => one.id === id && one.state === 'running')) {
            throw running.of(id);
        }
        const failing = this.fails.get(id);
        if (failing !== undefined) {
            throw failing.of(id);
        }
        this.#fleet = this.#fleet.filter((one) => one.id !== id);
        await Promise.resolve();
        return undefined;
    }

    // invariant: a machine is made with the disk its order gives, else the one of the image, under the order's id or
    // the next number free.
    async create(context: Context, order: Order): Promise<string> {
        return await phased(context).claimed(async () => {
            if (this.images !== undefined && !this.images.includes(order.image)) {
                throw noImage.of(order.image);
            }
            const id = free(order.id, (one) => this.#fleet.some((held) => held.id === one));
            const given = sizedDisk(order.name, '', this.disk, order.size.disk);
            this.#fleet.push({
                disk: given === 0 ? this.disk : given,
                ephemeral: order.ephemeral,
                id,
                name: order.name,
                state: 'stopped',
            });
            return await Promise.resolve(id);
        }, order.image);
    }

    async resize(_context: Context, id: string, size: Size): Promise<void> {
        const at = this.#fleet.findIndex((one) => one.id === id);
        const found = this.#fleet[at];
        if (found === undefined) {
            throw noMachine.of(id);
        }
        if (found.state === 'running') {
            throw running.of(id);
        }
        this.#fleet[at] = size.disk === 0 ? found : { ...found, disk: size.disk };
        await Promise.resolve();
    }

    // invariant: a machine holds the size `sizes` says of it, none when it says none; one not there is refused.
    async sized(_context: Context, id: string): Promise<Sized> {
        if (!this.#fleet.some((one) => one.id === id)) {
            throw noMachine.of(id);
        }
        return await Promise.resolve(this.sizes.get(id) ?? {});
    }

    async rename(_context: Context, id: string, name: string): Promise<void> {
        const at = this.#fleet.findIndex((one) => one.id === id);
        const found = this.#fleet[at];
        if (found === undefined) {
            throw noMachine.of(id);
        }
        this.#fleet[at] = { ...found, name };
        await Promise.resolve();
    }

    // invariant: the console is the last lines of what `consoles` holds for the machine, zero being all.
    async console(_context: Context, id: string, lines: number): Promise<readonly string[]> {
        const written = this.consoles.get(id) ?? [];
        return await Promise.resolve(
            lines > 0 && written.length > lines ? written.slice(-lines) : [...written],
        );
    }

    async watch(context: Context, changed: () => Promise<boolean>): Promise<void> {
        for (const change of this.changes) {
            if (context.signal.aborted) {
                return;
            }
            this.#set(laid(change));
            await changed();
        }
    }

    #set(change: Machine): void {
        const at = this.#fleet.findIndex((one) => one.id === change.id);
        const found = this.#fleet[at];
        if (found === undefined) {
            this.#fleet.push(change);
            return;
        }
        this.#fleet[at] = { ...found, state: change.state };
    }
}
