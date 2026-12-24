import { progressOf } from '../../../../kernel/call/progress.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { FailureError } from '../../../../kernel/failure/failure.ts';
import { behind, identityOf } from '../../contract/hypervisor.ts';
import type {
    Hypervisor as Contract,
    Expected,
    Lockdown,
    Made,
    Network,
    Share,
    Size,
    Sized,
    Start,
} from '../../contract/hypervisor.ts';
import { unaddressed, unguarded, unlocked, unpinned, unstopped } from '../../contract/modes.ts';
import { pinned } from '../../contract/pinned.ts';
import { meaningful } from '../domain/console.ts';
import { proved } from '../domain/proof.ts';
import type { Proof } from '../domain/proof.ts';
import { shared } from '../domain/source.ts';
import { bearerOf } from './bearing.ts';
import { beforeBoot, Booted } from './booted.ts';
import { bounded } from './bounded.ts';
import type { Technology } from './gateway/technology.ts';
import { guarded, settled, unsettled } from './guarded.ts';
import { boots, checked, interfaceOf, withoutCancel } from './opened.ts';
import { addressed, bootBuild, halt, made, removable, running } from './operations.ts';

// value: seconds to wait for an address.
const leaseWait = 120;
const foundWait = 5;

// value: a start onto the network once its interface is read and its run counted.
type Bridging = { readonly onto: string; readonly run: number; readonly shares: readonly Share[] };

// value: a private boot asked: what is told as it begins, the lockdown it runs, and where the guest boots next, empty
// for behind the Mac.
type Private = {
    readonly booting: () => void;
    readonly lockdown: Lockdown;
    readonly onto: string;
    readonly shares: readonly Share[];
};

// value: the guests of this Mac as the engine runs them; the proofs of lockdown it read stay in its memory alone.
export class Hypervisor implements Contract {
    readonly technology: Technology;
    readonly nativeGuests: boolean;
    readonly works: Contract['works'];
    readonly #runs = new Map<string, number>();
    readonly #proofs = new Map<string, Proof>();
    readonly #booted = new Booted();

    constructor(technology: Technology) {
        this.technology = technology;
        this.works = technology.works;
        this.nativeGuests = technology.nativeGuests !== false;
    }

    readonly identity: NonNullable<Contract['identity']> = async (context, name, issue) =>
        await identityOf(this.technology, context, name, issue);
    readonly bearer: NonNullable<Contract['bearer']> = async (context, name, kept) =>
        await bearerOf(this.technology, { kept, name }, context);
    readonly stamp: NonNullable<Contract['stamp']> = async (context, name) =>
        await this.technology.stamp?.(context, name);
    readonly takes: NonNullable<Contract['takes']> = async (context, name) =>
        await this.technology.takes?.(context, name);
    readonly space = async (context: Context) => await this.technology.space?.(context);

    readonly guests: Contract['guests'] = async (context) => await this.technology.guests(context);

    readonly settle = async (context: Context, name: string) => {
        await settled(this.technology, context, name);
    };

    async start(context: Context, name: string, asked: Start): Promise<void> {
        const { lockdown, network, shares } = asked;
        shared(name, shares);
        await unsettled(this.technology, context, name);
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
        const onto = network === behind ? '' : await interfaceOf(this.technology, context, name);
        if (onto !== '') {
            await this.#booted.alone(context, this.technology, { name, onto });
        }
        context.signal.throwIfAborted();
        await guarded(context, this.technology, name, async (booting) => {
            await this.#guarded(context, name, { booting, lockdown, onto, shares });
        });
    }

    async #guarded(context: Context, name: string, asked: Private): Promise<void> {
        const { booting, lockdown, onto, shares } = asked;
        const progress = progressOf(context);
        const run = await this.#next(context, name);
        progress.step(`private boot ${name}`);
        context.signal.throwIfAborted();
        booting();
        await boots(name, this.technology.boot(context, name, []));
        progress.step(`verify lockdown ${name}`);
        const proof = await this.#locked(context, name, run, lockdown);
        if (onto !== '') {
            this.#proofs.set(name, proof);
        }
        try {
            if (onto !== '' || shares.length > 0) {
                progress.step(`stop private boot ${name}`);
                await halt(this.technology, context, name);
                context.signal.throwIfAborted();
                if (onto === '') {
                    progress.step(`boot with shares ${name}`);
                    context.signal.throwIfAborted();
                    await boots(name, this.technology.boot(context, name, shares));
                } else {
                    const boot = await beforeBoot(context, this.technology, { name, onto });
                    progress.step(`bridge ${name} on ${onto}`);
                    context.signal.throwIfAborted();
                    await this.#onNetwork(context, name, { onto, run, shares });
                    await this.#booted.made(context, this.technology, name, boot);
                }
            }
        } finally {
            if (this.#proofs.get(name) === proof) {
                this.#proofs.delete(name);
            }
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
        await removable(this, context, name, expected);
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

    readonly exec: Contract['exec'] = async (context, name, command, given = {}) =>
        await bounded(context, this.technology, { command, name, ...given });

    async located(context: Context, name: string, on?: Network): Promise<string> {
        const booted = await this.#booted.located(context, this.technology, name);
        if (booted !== undefined) {
            return booted;
        }
        return await addressed(this.technology, context, { name, on, wait: foundWait });
    }

    // invariant: only the lease of a running guest is trusted for a share (plan amendment 141).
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

    readonly opened: Contract['opened'] = async (context, onNetwork, lockdown) =>
        await checked(context, onNetwork, lockdown, {
            technology: this.technology,
            found: (name) => {
                this.#booted.found(name);
            },
            settle: this.settle.bind(this),
            stop: this.stop.bind(this),
        });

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
