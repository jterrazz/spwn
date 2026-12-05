import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Mode } from '../../../../../kernel/failure/mode.ts';
import { noImage, noMachine, running, taken, unlocked } from '../../../contract/modes.ts';
import type { Host as Port, Ran, Sized } from '../../../internal/application/gateway/host.ts';
import { disk as sizedDisk } from '../../../internal/domain/machine.ts';
import type { Machine, Order, Size } from '../../../internal/domain/machine.ts';

function byName(one: Machine, other: Machine): number {
    return one.name < other.name ? -1 : one.name > other.name ? 1 : 0;
}

// value: a host held in memory. `changes` are what happens to the fleet while it is watched, one notice each;
// `images` the images a machine is made from, none being any image at all; `disk` the disk of every image, in
// gigabytes; `consoles` the console of each machine by name, line by line; `unlocked` the machines whose start is not
// read locked down, which stay stopped; `fails` the machines whose start fails in a mode of the brick, which stay
// stopped; `sizes` the size each machine holds now, by name.
export class Host implements Port {
    changes: readonly Machine[] = [];
    consoles = new Map<string, readonly string[]>();
    disk = 0;
    fails = new Map<string, Mode>();
    images: readonly string[] | undefined;
    sizes = new Map<string, Sized>();
    unlocked: readonly string[] = [];
    #fleet: Machine[];
    readonly #says = new Map<string, Ran>();

    constructor(...fleet: readonly Machine[]) {
        this.#fleet = [...fleet];
    }

    // invariant: a command the host was not told answers exit 127, as a shell does for a program it does not have.
    says(output: string, exit: number, ...command: readonly string[]): this {
        this.#says.set(command.join(' '), { exit, output });
        return this;
    }

    async run(_context: Context, _name: string, command: readonly string[]): Promise<Ran> {
        return await Promise.resolve(
            this.#says.get(command.join(' ')) ?? { exit: 127, output: '' },
        );
    }

    async machines(): Promise<readonly Machine[]> {
        return await Promise.resolve(this.#fleet.toSorted(byName));
    }

    async start(_context: Context, name: string): Promise<void> {
        if (this.unlocked.includes(name)) {
            throw unlocked.of(name);
        }
        const failing = this.fails.get(name);
        if (failing !== undefined) {
            throw failing.of(name);
        }
        this.#set({ name, state: 'running' });
        await Promise.resolve();
    }

    async stop(_context: Context, name: string): Promise<void> {
        this.#set({ name, state: 'stopped' });
        await Promise.resolve();
    }

    async delete(_context: Context, name: string): Promise<void> {
        if (this.#fleet.some((one) => one.name === name && one.state === 'running')) {
            throw running.of(name);
        }
        this.#fleet = this.#fleet.filter((one) => one.name !== name);
        await Promise.resolve();
    }

    // invariant: a machine is made with the disk its order gives, else the one of the image.
    async create(_context: Context, order: Order): Promise<void> {
        if (this.#fleet.some((one) => one.name === order.name)) {
            throw taken.of(order.name);
        }
        if (this.images !== undefined && !this.images.includes(order.image)) {
            throw noImage.of(order.image);
        }
        const given = sizedDisk(order.name, '', this.disk, order.size.disk);
        this.#fleet.push({
            disk: given === 0 ? this.disk : given,
            ephemeral: order.ephemeral,
            name: order.name,
            state: 'stopped',
        });
        await Promise.resolve();
    }

    async resize(_context: Context, name: string, size: Size): Promise<void> {
        const at = this.#fleet.findIndex((one) => one.name === name);
        const found = this.#fleet[at];
        if (found === undefined) {
            throw noMachine.of(name);
        }
        if (found.state === 'running') {
            throw running.of(name);
        }
        this.#fleet[at] = size.disk === 0 ? found : { ...found, disk: size.disk };
        await Promise.resolve();
    }

    // invariant: a machine holds the size `sizes` says of it, none when it says none; one not there is refused.
    async sized(_context: Context, name: string): Promise<Sized> {
        if (!this.#fleet.some((one) => one.name === name)) {
            throw noMachine.of(name);
        }
        return await Promise.resolve(this.sizes.get(name) ?? {});
    }

    async rename(_context: Context, from: string, to: string): Promise<void> {
        const at = this.#fleet.findIndex((one) => one.name === from);
        const found = this.#fleet[at];
        if (found === undefined) {
            throw noMachine.of(from);
        }
        if (found.state === 'running') {
            throw running.of(from);
        }
        if (this.#fleet.some((one) => one.name === to)) {
            throw taken.of(to);
        }
        this.#fleet[at] = { ...found, name: to };
        const console = this.consoles.get(from);
        if (console !== undefined) {
            this.consoles.set(to, console);
            this.consoles.delete(from);
        }
        await Promise.resolve();
    }

    // invariant: the console is the last lines of what `consoles` holds for the machine, zero being all.
    async console(_context: Context, name: string, lines: number): Promise<readonly string[]> {
        const written = this.consoles.get(name) ?? [];
        return await Promise.resolve(
            lines > 0 && written.length > lines ? written.slice(-lines) : [...written],
        );
    }

    async watch(context: Context, changed: () => Promise<void>): Promise<void> {
        for (const change of this.changes) {
            if (context.signal.aborted) {
                return;
            }
            this.#set(change);
            await changed();
        }
    }

    #set(change: Machine): void {
        const at = this.#fleet.findIndex((one) => one.name === change.name);
        const found = this.#fleet[at];
        if (found === undefined) {
            this.#fleet.push(change);
            return;
        }
        this.#fleet[at] = { ...found, state: change.state };
    }
}
