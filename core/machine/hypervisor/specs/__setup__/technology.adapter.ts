import type { Context } from '../../../../kernel/confirmation/context.ts';
import { linux } from '../../contract/hypervisor.ts';
import type { Guest, Made, Network, Ran, Share, Size, System } from '../../contract/hypervisor.ts';
import {
    halted,
    missing,
    running,
    taken,
    unbooted,
    unlocked,
    unpinned,
    unstopped,
} from '../../contract/modes.ts';
import type {
    Bridged,
    Console,
    Technology as Port,
} from '../../internal/application/gateway/technology.ts';
import type { Neighbour } from '../../internal/domain/fresh.ts';
import { pinned } from '../../internal/domain/source.ts';
import { hostKey, moved, shared, sized } from './held.ts';
import type { Held, Inside } from './held.ts';

export { hostKey } from './held.ts';
export type { Inside } from './held.ts';

// value: a technology held in memory, which says each thing it was asked, in order, as `boot dev`, `onto dev en0`,
// `address dev behind`, `stop dev`. A guest leases the address it was told on a network once it runs there, and a stop
// the fake was told to refuse leaves its guest running.
export class Technology implements Port {
    readonly #guests = new Map<string, Held>();
    readonly #leases = new Map<string, Map<Network, string>>();
    readonly #refuses = new Set<string>();
    readonly #answers = new Map<string, Ran>([
        ['/bin/cat', { exit: 0, output: `${hostKey} root@guest\n` }],
    ]);
    readonly #asked: string[] = [];
    readonly #registry = new Map<string, System>();
    readonly #consoles = new Map<string, Console>();
    readonly #stops: PromiseWithResolvers<undefined>[] = [];
    readonly #held: PromiseWithResolvers<undefined>[] = [];
    readonly #tables = new Map<string, (readonly Neighbour[])[]>();
    readonly #unread = new Set<string>();
    readonly #neighboured: string[] = [];
    #onto = 'en0';
    inside: Inside | undefined;

    constructor(...guests: readonly Partial<Guest>[]) {
        for (const guest of guests) {
            const held = {
                onto: '',
                running: guest.running === true,
                size: sized(guest.disk ?? 0),
            };
            this.#guests.set(guest.name ?? '', { ...held, system: linux });
        }
    }

    leases(name: string, network: Network, address: string): this {
        const leased = this.#leases.get(name) ?? new Map<Network, string>();
        leased.set(network, address);
        this.#leases.set(name, leased);
        return this;
    }

    // value: a guest that runs macOS, as a create from it makes one.
    mac(name: string): this {
        this.#found(name).system = 'macos';
        return this;
    }

    // value: a guest that ends its run by itself, as one its own shutdown powered off.
    halt(name: string): void {
        const guest = this.#guests.get(name);
        if (guest !== undefined) {
            guest.running = false;
            guest.onto = '';
        }
    }

    // value: the Mac's default interface; empty is a Mac with none.
    onto(onto: string): this {
        this.#onto = onto;
        return this;
    }

    // value: a guest whose every stop is asked and leaves it running.
    unstoppable(name: string): this {
        this.#refuses.add(name);
        return this;
    }

    // value: the next stops, each of which stops its guest then answers only once it is let go, in the order held.
    holdingStops(stops: number): this {
        for (let held = 0; held < stops; held += 1) {
            const gate = Promise.withResolvers<undefined>();
            this.#stops.push(gate);
            this.#held.push(gate);
        }
        return this;
    }

    // value: the first stop still held answers.
    letStop(): void {
        this.#held.shift()?.resolve(undefined);
    }

    registry(source: string, system: System): this {
        this.#registry.set(source, system);
        return this;
    }

    wrote(name: string, console: string, said: string): this {
        this.#consoles.set(name, { console, said });
        return this;
    }

    // value: what a command of that first word answers in any running guest.
    answers(word: string, ran: Ran): this {
        this.#answers.set(word, ran);
        return this;
    }

    asked(): readonly string[] {
        return [...this.#asked];
    }

    // value: where a guest runs now: empty when it is stopped, `behind` behind the Mac, else the interface it is bridged
    // onto.
    where(name: string): string {
        const guest = this.#guests.get(name);
        if (guest === undefined || !guest.running) {
            return '';
        }
        return guest.onto === '' ? 'behind' : guest.onto;
    }

    async guests(): Promise<readonly Guest[]> {
        return await Promise.resolve(
            [...this.#guests.keys()].toSorted().map((name) => {
                const guest = this.#guests.get(name);
                return { disk: guest?.size.disk ?? 0, name, running: guest?.running === true };
            }),
        );
    }

    async boot(_context: Context, name: string, shares: readonly Share[]): Promise<void> {
        this.bootOnto(name, '', `boot ${name}${shared(shares)}`);
        await Promise.resolve();
    }

    async bridge(_context: Context, name: string, run: Bridged): Promise<void> {
        if (run.proof?.names(name) !== true) {
            throw unlocked.of(`${name}: no proof of its lockdown`);
        }
        this.bootOnto(name, run.onto, `onto ${name} ${run.onto}${shared(run.shares)}`);
        await Promise.resolve();
    }

    // value: a boot as the fake says it, onto the interface given, behind the Mac when it is empty.
    bootOnto(name: string, onto: string, said: string): void {
        this.#asked.push(said);
        const guest = this.#found(name);
        if (guest.running) {
            throw unbooted.of(`${name}: it runs already`);
        }
        guest.running = true;
        guest.onto = onto;
    }

    #found(name: string): Held {
        const guest = this.#guests.get(name);
        if (guest === undefined) {
            throw missing.of(name);
        }
        return guest;
    }

    async fetch(_context: Context, name: string, source: string): Promise<Made> {
        const system = this.#registry.get(source);
        if (!pinned(source)) {
            throw unpinned.of(source);
        }
        if (system === undefined) {
            throw new Error(`tart clone: ${source} is not in the registry`);
        }
        if (this.#guests.has(name)) {
            throw taken.of(name);
        }
        this.#asked.push(`fetch ${name} ${source}`);
        this.#guests.set(name, { onto: '', running: false, size: sized(50), system });
        return await Promise.resolve({ system });
    }

    async console(_context: Context, name: string): Promise<Console> {
        return await Promise.resolve(this.#consoles.get(name) ?? { console: '', said: '' });
    }

    // value: the neighbours a proof lays for a guest: each read of the table answers the first table left, the last one
    // kept; a guest laid none answers its lease on the network, at the longest time left, while it runs there.
    tables(name: string, ...tables: readonly (readonly Neighbour[])[]): this {
        this.#tables.set(name, [...tables]);
        return this;
    }

    // value: a guest whose neighbour table cannot be read.
    unreadNeighbours(name: string): this {
        this.#unread.add(name);
        return this;
    }

    // value: each read of the neighbour table, as `neighbours dev en0`, in order.
    neighboured(): readonly string[] {
        return [...this.#neighboured];
    }

    async neighbours(_context: Context, name: string, onto: string): Promise<readonly Neighbour[]> {
        this.#neighboured.push(`neighbours ${name} ${onto}`);
        if (this.#unread.has(name)) {
            throw new Error(`arp -anl -i ${onto}: the table of neighbours could not be read`);
        }
        const tables = this.#tables.get(name);
        if (tables === undefined) {
            const guest = this.#found(name);
            const leased = this.#leases.get(name)?.get('bridged') ?? '';
            return await Promise.resolve(
                guest.running && guest.onto === onto && leased !== ''
                    ? [{ address: leased, expires: 1200 }]
                    : [],
            );
        }
        const table = tables.length > 1 ? tables.shift() : tables[0];
        return await Promise.resolve(table ?? []);
    }

    async address(_context: Context, name: string, network: Network): Promise<string> {
        this.#asked.push(`address ${name} ${network}`);
        const guest = this.#found(name);
        if (!guest.running || (guest.onto !== '') !== (network === 'bridged')) {
            return '';
        }
        return await Promise.resolve(this.#leases.get(name)?.get(network) ?? '');
    }

    async stop(_context: Context, name: string): Promise<void> {
        this.#asked.push(`stop ${name}`);
        const guest = this.#found(name);
        if (this.#refuses.has(name)) {
            throw unstopped.of(name);
        }
        guest.running = false;
        guest.onto = '';
        await (this.#stops.shift()?.promise ?? Promise.resolve());
    }

    async create(_context: Context, name: string, from: string): Promise<Made> {
        this.#asked.push(`create ${name} ${from}`);
        const source = this.#found(from);
        if (this.#guests.has(name)) {
            throw taken.of(name);
        }
        this.#guests.set(name, {
            onto: '',
            running: false,
            size: source.size,
            system: source.system,
        });
        return await Promise.resolve({ system: source.system });
    }

    async rename(_context: Context, from: string, to: string): Promise<void> {
        this.#asked.push(`rename ${from} ${to}`);
        const guest = this.#found(from);
        if (guest.running) {
            throw running.of(from);
        }
        if (this.#guests.has(to)) {
            throw taken.of(to);
        }
        this.#guests.set(to, guest);
        this.#guests.delete(from);
        moved(this.#leases, from, to);
        moved(this.#consoles, from, to);
        await Promise.resolve();
    }

    async delete(_context: Context, name: string): Promise<void> {
        this.#asked.push(`delete ${name}`);
        if (this.#found(name).running) {
            throw running.of(name);
        }
        this.#guests.delete(name);
        await Promise.resolve();
    }

    async resize(_context: Context, name: string, size: Size): Promise<void> {
        this.#asked.push(`resize ${name} ${size.cpus} ${size.memory} ${size.disk}`);
        const guest = this.#found(name);
        if (guest.running) {
            throw running.of(name);
        }
        guest.size = {
            cpus: size.cpus === 0 ? guest.size.cpus : size.cpus,
            disk: size.disk === 0 ? guest.size.disk : size.disk,
            memory: size.memory === 0 ? guest.size.memory : size.memory,
        };
        await Promise.resolve();
    }

    // value: the processors and the memory a guest was last given, each left out while it was given none.
    async sized(_context: Context, name: string): ReturnType<Port['sized']> {
        const { cpus, memory } = this.#found(name).size;
        return await Promise.resolve({
            ...(cpus > 0 ? { cpus } : {}),
            ...(memory > 0 ? { memory } : {}),
        });
    }

    // value: a command run in a running guest answers what `inside` answers when a proof hands one, else what it was
    // told, the answer of the command's first word, else nothing and a status of zero; in a stopped guest it is refused.
    async exec(_context: Context, name: string, command: readonly string[]): Promise<Ran> {
        this.#asked.push(`exec ${name}`);
        if (!this.#found(name).running) {
            throw halted.of(name);
        }
        if (this.inside !== undefined) {
            return await this.inside(name, command);
        }
        return await Promise.resolve(
            this.#answers.get(command[0] ?? '') ?? { exit: 0, output: '' },
        );
    }

    async interface(): Promise<string> {
        return await Promise.resolve(this.#onto);
    }
}
