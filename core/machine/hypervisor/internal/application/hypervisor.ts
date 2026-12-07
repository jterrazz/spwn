import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { FailureError } from '../../../../kernel/failure/failure.ts';
import { behind, bridged } from '../../contract/hypervisor.ts';
import type {
    Hypervisor as Contract,
    Guest,
    Lockdown,
    Made,
    Ran,
    Share,
    Size,
    Sized,
    Start,
    Stopped,
} from '../../contract/hypervisor.ts';
import {
    missing,
    unaddressed,
    unbridged,
    unguarded,
    unlocked,
    unpinned,
    unstopped,
} from '../../contract/modes.ts';
import { meaningful } from '../domain/console.ts';
import { fresh } from '../domain/fresh.ts';
import type { Neighbour } from '../domain/fresh.ts';
import { proved } from '../domain/proof.ts';
import type { Proof } from '../domain/proof.ts';
import { pinned, shared } from '../domain/source.ts';
import type { Technology } from './gateway/technology.ts';
import { boots, unread, withoutCancel } from './opened.ts';

// value: how long a guest behind the Mac is given to lease its address and a run found is given on each network, in
// seconds, and how many times a stop is asked before the guest is said still running.
const leaseWait = 120;
const foundWait = 5;
const stopTries = 3;

// value: a start onto the network once its interface is read and its run counted.
type Bridging = { readonly onto: string; readonly run: number; readonly shares: readonly Share[] };

// value: a boot onto the network as the engine made it: the interface, the entries of the guest's own hardware address
// the table of neighbours held as it booted, and when that table was read, in milliseconds of the clock.
type Booted = { readonly at: number; readonly atBoot: readonly Neighbour[]; readonly onto: string };

// value: the guests of this Mac as the engine runs them, and the proofs of lockdown it read, held in its memory alone.
export class Hypervisor implements Contract {
    readonly technology: Technology;
    readonly #runs = new Map<string, number>();
    readonly #proofs = new Map<string, Proof>();
    readonly #booted = new Map<string, Booted>();

    constructor(technology: Technology) {
        this.technology = technology;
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
        if (network === behind) {
            this.#drop(name);
            await boots(name, this.technology.boot(context, name, shares));
            return;
        }
        if (lockdown === undefined) {
            throw unguarded.of(name);
        }
        const onto = await this.#onto(context, name);
        const run = this.#next(name);
        await boots(name, this.technology.boot(context, name, []));
        this.#proofs.set(name, await this.#locked(context, name, run, lockdown));
        try {
            await this.#halt(context, name);
        } catch (error) {
            this.#drop(name);
            throw error;
        }
        const atBoot = await this.#neighbours(context, name, onto);
        const at = Date.now();
        await this.#onNetwork(context, name, { onto, run, shares });
        this.#booted.set(name, { at, atBoot, onto });
    }

    // invariant: the table of neighbours is read for the guest's own hardware address just before it boots onto the
    // network, while it runs nowhere, so every entry it holds is of an earlier boot; a table that cannot be read leaves
    // the guest stopped, its proof dropped, never booted onto the network.
    async #neighbours(context: Context, name: string, onto: string): Promise<readonly Neighbour[]> {
        try {
            return await this.technology.neighbours(context, name, onto);
        } catch (error) {
            this.#drop(name);
            throw unbridged.because(name, error);
        }
    }

    async #onto(context: Context, name: string): Promise<string> {
        let onto: string;
        try {
            onto = await this.technology.interface(context);
        } catch (error) {
            throw unbridged.because(name, error);
        }
        if (onto === '') {
            throw unbridged.of(name);
        }
        return onto;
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
    async fetch(context: Context, name: string, source: string): Promise<Made> {
        if (!pinned(source)) {
            throw unpinned.of(source);
        }
        this.#drop(name);
        return await this.technology.fetch(context, name, source);
    }

    async console(context: Context, name: string, lines: number): Promise<readonly string[]> {
        const { console, said } = await this.technology.console(context, name);
        return [...meaningful(console, lines), ...meaningful(said, lines)];
    }

    // invariant: a stop drops any proof the guest holds, is asked again while the guest still runs, and is said done
    // only once the hypervisor lists the guest stopped.
    async stop(context: Context, name: string): Promise<void> {
        this.#drop(name);
        await this.#halt(context, name);
    }

    // invariant: a guest made under a name holds no proof, whatever a guest of that name once held.
    async create(context: Context, name: string, from: string): Promise<Made> {
        this.#drop(name);
        return await this.technology.create(context, name, from);
    }

    // invariant: a guest deleted holds no proof, so a guest made again under its name is locked again.
    async delete(context: Context, name: string): Promise<void> {
        this.#drop(name);
        await this.technology.delete(context, name);
    }

    // invariant: a guest renamed holds no proof, under the name it leaves or the one it takes, so it is locked again at
    // its next start onto the network.
    async rename(context: Context, from: string, to: string): Promise<void> {
        this.#drop(from);
        this.#drop(to);
        await this.technology.rename(context, from, to);
    }

    async resize(context: Context, name: string, size: Size): Promise<void> {
        await this.technology.resize(context, name, size);
    }

    async sized(context: Context, name: string): Promise<Sized> {
        return await this.technology.sized(context, name);
    }

    async exec(context: Context, name: string, command: readonly string[]): Promise<Ran> {
        return await this.technology.exec(context, name, command);
    }

    // invariant: a guest this engine booted onto the network is located only at an entry of its own hardware address
    // newer than that boot, read again at each asking, never at an entry that stood at the boot nor at the lease its run
    // behind the Mac left (plan amendment 210); none yet is no address. Any other guest is located on the network where
    // it runs there, else behind the Mac.
    async located(context: Context, name: string): Promise<string> {
        const booted = this.#booted.get(name);
        if (booted !== undefined) {
            const now = await this.technology.neighbours(context, name, booted.onto);
            return fresh(booted.atBoot, now, (Date.now() - booted.at) / 1000);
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
        if (!(await this.#running(context, name))) {
            return '';
        }
        return await this.technology.address(context, name, behind, foundWait);
    }

    async #halt(context: Context, name: string): Promise<void> {
        let asked: unknown;
        for (let tried = 0; tried < stopTries; tried += 1) {
            asked = undefined;
            try {
                await this.technology.stop(context, name);
            } catch (error) {
                asked = error;
            }
            if (!(await this.#running(context, name))) {
                return;
            }
        }
        throw asked === undefined ? unstopped.of(name) : unstopped.because(name, asked);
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
            const why = await unread(this.technology, context, guest.name, lockdown);
            if (why === '') {
                continue;
            }
            await this.stop(withoutCancel(context), guest.name);
            stopped.push({ cause: why, name: guest.name });
        }
        return stopped;
    }

    async #running(context: Context, name: string): Promise<boolean> {
        const guests = await this.technology.guests(context);
        const found = guests.find((guest) => guest.name === name);
        if (found === undefined) {
            throw missing.of(name);
        }
        return found.running;
    }

    #next(name: string): number {
        this.#proofs.delete(name);
        this.#booted.delete(name);
        const run = (this.#runs.get(name) ?? 0) + 1;
        this.#runs.set(name, run);
        return run;
    }

    #take(name: string): Proof | undefined {
        const proof = this.#proofs.get(name);
        this.#proofs.delete(name);
        return proof;
    }

    #drop(name: string): void {
        this.#proofs.delete(name);
        this.#booted.delete(name);
    }
}
