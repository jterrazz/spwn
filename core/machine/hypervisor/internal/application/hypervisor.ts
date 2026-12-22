import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { FailureError } from '../../../../kernel/failure/failure.ts';
import { behind, bridged, current, identityOf, verified } from '../../contract/hypervisor.ts';
import type {
    Hypervisor as Contract,
    Expected,
    Guest,
    Lockdown,
    Made,
    Share,
    Size,
    Sized,
    Start,
    Stopped,
} from '../../contract/hypervisor.ts';
import { unaddressed, unguarded, unlocked, unpinned, unstopped } from '../../contract/modes.ts';
import { meaningful } from '../domain/console.ts';
import { proved } from '../domain/proof.ts';
import type { Proof } from '../domain/proof.ts';
import { pinned, shared } from '../domain/source.ts';
import { beforeBoot, Booted } from './booted.ts';
import { bounded } from './bounded.ts';
import type { Technology } from './gateway/technology.ts';
import { boots, interfaceOf, unread, withoutCancel } from './opened.ts';
import { bootBuild, halt, made, running } from './operations.ts';

// value: seconds to wait for an address.
const leaseWait = 120;
const foundWait = 5;

// value: a start onto the network once its interface is read and its run counted.
type Bridging = { readonly onto: string; readonly run: number; readonly shares: readonly Share[] };

// value: the guests of this Mac as the engine runs them; the proofs of lockdown it read stay in its memory alone.
export class Hypervisor implements Contract {
    readonly technology: Technology;
    readonly #runs = new Map<string, number>();
    readonly #proofs = new Map<string, Proof>();
    readonly #booted = new Booted();

    constructor(technology: Technology) {
        this.technology = technology;
    }

    readonly identity: NonNullable<Contract['identity']> = async (context, name, issue) =>
        await identityOf(this.technology, context, name, issue);
    async stamp(context: Context, name: string): Promise<string | undefined> {
        return await this.technology.stamp?.(context, name);
    }

    async guests(context: Context): Promise<readonly Guest[]> {
        return await this.technology.guests(context);
    }

    // invariant: every start onto the network runs behind the Mac first, its lockdown run and its marker read on THAT
    // run, and the proof it gives is taken by the boot onto the network that follows, or dropped: a proof outlives no
    // start, so a refused boot onto the network leaves none, and the next start runs behind the Mac again.
    async start(context: Context, name: string, asked: Start): Promise<void> {
        const { lockdown, network, shares } = asked;
        shared(name, shares);
        if (network === behind && lockdown === undefined) {
            if (asked.receipt) {
                await bootBuild(this.technology, context, name, asked.receipt);
                await this.#drop(context, name);
                return;
            }
            await this.#drop(context, name);
            await boots(name, this.technology.boot(context, name, shares));
            return;
        }
        if (lockdown === undefined) {
            throw unguarded.of(name);
        }
        if (network === behind) {
            await this.#behind(context, name, asked, lockdown);
            return;
        }
        const onto = await interfaceOf(this.technology, context, name);
        await this.#booted.alone(context, this.technology, { name, onto });
        const run = await this.#next(context, name);
        await boots(name, this.technology.boot(context, name, []));
        this.#proofs.set(name, await this.#locked(context, name, run, lockdown));
        try {
            await halt(this.technology, context, name);
        } catch (error) {
            await this.#drop(context, name);
            throw error;
        }
        const boot = await beforeBoot(context, this.technology, { name, onto }).catch(
            async (error: unknown) => {
                await this.#drop(context, name);
                throw error;
            },
        );
        await this.#onNetwork(context, name, { onto, run, shares });
        await this.#booted.made(context, this.technology, name, boot);
    }

    // invariant: a start behind the Mac with a lockdown runs it on a run with no share, read there, and keeps the guest
    // there, never onto the network; one handed folders is stopped once read, and booted behind the Mac with them.
    async #behind(context: Context, name: string, asked: Start, lockdown: Lockdown): Promise<void> {
        const run = await this.#next(context, name);
        await boots(name, this.technology.boot(context, name, []));
        await this.#locked(context, name, run, lockdown);
        if (asked.shares.length > 0) {
            await halt(this.technology, context, name);
            await boots(name, this.technology.boot(context, name, asked.shares));
        }
    }

    // value: the proof of this run, read by the lockdown at the address the guest leased behind the Mac; a guest that
    // leased none, or whose marker was not read, is cut.
    async #locked(context: Context, name: string, run: number, lockdown: Lockdown): Promise<Proof> {
        let address = '';
        let why: unknown;
        try {
            address = await this.technology.address(context, name, behind, leaseWait);
        } catch (error) {
            why = error;
        }
        if (address === '') {
            const unleased =
                why === undefined ? unaddressed.of(name) : unaddressed.because(name, why);
            throw await this.#cut(context, name, unleased);
        }
        let marker;
        try {
            marker = await lockdown.lock(context, name, address);
        } catch (error) {
            throw await this.#cut(context, name, unlocked.because(name, error));
        }
        const proof = proved(name, run, marker);
        if (proof === undefined) {
            const unmarked = unlocked.of(`${name}: the dial read no marker of its lockdown`);
            throw await this.#cut(context, name, unmarked);
        }
        return proof;
    }

    // invariant: the run behind the Mac that reads the lockdown is handed no share: a folder of the Mac reaches a guest
    // only once it is read locked down.
    async #onNetwork(context: Context, name: string, bridging: Bridging): Promise<void> {
        const { onto, run, shares } = bridging;
        const proof = this.#take(name);
        if (proof?.of(name, run) !== true) {
            throw unlocked.of(`${name}: no proof of its lockdown is held for this start`);
        }
        await boots(name, this.technology.bridge(context, name, { onto, proof, shares }));
    }

    // invariant: a source not pinned by its digest is refused before the technology is asked anything, and a guest
    // fetched under a name holds no proof.
    async fetch(context: Context, name: string, source: string, purpose?: 'image'): Promise<Made> {
        if (!pinned(source)) {
            throw unpinned.of(source);
        }
        return await made(this.technology, context, name, {
            clone: async () => await this.technology.fetch(context, name, source, purpose),
            drop: async () => {
                await this.#drop(context, name);
            },
            image: purpose === 'image',
        });
    }

    async console(context: Context, name: string, lines: number): Promise<readonly string[]> {
        const { console, said } = await this.technology.console(context, name);
        return [...meaningful(console, lines), ...meaningful(said, lines)];
    }

    // invariant: a stop drops proof and checks the guest on each attempt until it is listed stopped.
    async stop(context: Context, name: string, expected?: Expected): Promise<void> {
        if (typeof expected !== 'object') {
            await this.#drop(context, name);
        }
        await halt(this.technology, context, name, expected);
        if (typeof expected === 'object') {
            await this.#drop(context, name);
        }
    }
    async create(context: Context, name: string, from: string, purpose?: 'image'): Promise<Made> {
        return await made(this.technology, context, name, {
            clone: async () => await this.technology.create(context, name, from, purpose),
            drop: async () => {
                await this.#drop(context, name);
            },
            image: purpose === 'image',
        });
    }
    async delete(context: Context, name: string, expected?: Expected): Promise<void> {
        if (typeof expected !== 'object') {
            await this.#drop(context, name);
        }
        if (typeof expected === 'object') {
            await verified(this, context, name, { receipt: expected, running: false });
        } else if (expected !== undefined) {
            const guest = await current(this, context, name, expected);
            if (guest?.running !== false || context.signal.aborted) {
                throw new Error('The guest changed before removal.');
            }
        }
        await this.technology.delete(context, name, expected);
        if (typeof expected === 'object') {
            await this.#drop(context, name);
        }
    }
    async rename(context: Context, from: string, to: string): Promise<void> {
        await this.#drop(context, from);
        await this.#drop(context, to);
        await this.technology.rename(context, from, to);
    }
    async resize(context: Context, name: string, size: Size): Promise<void> {
        await this.technology.resize(context, name, size);
    }

    async sized(context: Context, name: string): Promise<Sized> {
        return await this.technology.sized(context, name);
    }

    readonly exec: Contract['exec'] = async (context, name, command, within) =>
        await bounded(context, this.technology, { command, name, within });

    async located(context: Context, name: string): Promise<string> {
        const booted = await this.#booted.located(context, this.technology, name);
        if (booted !== undefined) {
            return booted;
        }
        for (const network of [bridged, behind]) {
            const found = await this.technology.address(context, name, network, foundWait);
            if (found !== '') {
                return found;
            }
        }
        return '';
    }

    // invariant: the address a share of This Mac reaches a guest at is the lease list's alone, never the wire's, which a
    // guest can answer in a neighbour's name (plan amendment 141), and none for a guest that is not running, whose lease
    // outlives it.
    async leased(context: Context, name: string): Promise<string> {
        if (!(await running(this.technology, context, name))) {
            return '';
        }
        return await this.technology.address(context, name, behind, foundWait);
    }

    // invariant: a guest that may be on the network unlocked is cut: stopped at once, on a context no caller ends, and
    // what is told is why; a cut that leaves it running says so instead.
    async #cut(context: Context, name: string, why: FailureError): Promise<FailureError> {
        try {
            await this.stop(withoutCancel(context), name);
        } catch (error) {
            return unstopped.because(`${name}: ${why.error()}`, error);
        }
        return why;
    }

    async opened(
        context: Context,
        onNetwork: readonly string[],
        lockdown: Lockdown | undefined,
    ): Promise<readonly Stopped[]> {
        const guests = await this.technology.guests(context);
        const stopped: Stopped[] = [];
        for (const guest of guests) {
            if (!guest.running || !onNetwork.includes(guest.name)) {
                continue;
            }
            this.#booted.found(guest.name);
            const why = await unread(this.technology, context, guest.name, lockdown);
            if (why === '') {
                continue;
            }
            await this.stop(withoutCancel(context), guest.name);
            stopped.push({ cause: why, name: guest.name });
        }
        return stopped;
    }

    async #next(context: Context, name: string): Promise<number> {
        await this.#drop(context, name);
        const run = (this.#runs.get(name) ?? 0) + 1;
        this.#runs.set(name, run);
        return run;
    }

    #take(name: string): Proof | undefined {
        const proof = this.#proofs.get(name);
        this.#proofs.delete(name);
        return proof;
    }

    async #drop(context: Context, name: string): Promise<void> {
        this.#proofs.delete(name);
        await this.#booted.forget(context, this.technology, name);
    }
}
