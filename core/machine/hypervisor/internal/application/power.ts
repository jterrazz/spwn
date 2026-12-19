import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { FailureError } from '../../../../kernel/failure/failure.ts';
import { behind, bridged } from '../../contract/hypervisor.ts';
import type { Lockdown, Share, Start, Stopped } from '../../contract/hypervisor.ts';
import { missing, unaddressed, unguarded, unlocked, unstopped } from '../../contract/modes.ts';
import { proved } from '../domain/proof.ts';
import type { Proof } from '../domain/proof.ts';
import { shared } from '../domain/source.ts';
import { beforeBoot, Booted } from './booted.ts';
import { ChangedError, checked } from './expected.ts';
import type { Target } from './expected.ts';
import type { Technology } from './gateway/technology.ts';
import { boots, interfaceOf, unread, withoutCancel } from './opened.ts';

// value: how long a guest behind the Mac is given to lease its address and a run found is given on each network, in
// seconds, and how many times a stop is asked before the guest is said still running.
const leaseWait = 120;
const foundWait = 5;
const stopTries = 3;

// value: a start onto the network once its interface is read and its run counted.
type Bridging = { readonly onto: string; readonly run: number; readonly shares: readonly Share[] };

// value: the guests of this Mac as the engine runs them; the proofs of lockdown it read stay in its memory alone.
export class Power {
    readonly technology: Technology;
    readonly #runs = new Map<string, number>();
    readonly #proofs = new Map<string, Proof>();
    readonly #booted = new Booted();

    constructor(technology: Technology) {
        this.technology = technology;
    }

    // invariant: every start onto the network runs behind the Mac first, its lockdown run and its marker read on THAT
    // run, and the proof it gives is taken by the boot onto the network that follows, or dropped: a proof outlives no
    // start, so a refused boot onto the network leaves none, and the next start runs behind the Mac again.
    async start(context: Context, name: string, asked: Start, expected?: string): Promise<void> {
        const target = { name, expected };
        const { lockdown, network, shares } = asked;
        shared(name, shares);
        await checked(this.technology, context, target, false);
        if (network === behind && lockdown === undefined) {
            await this.drop(context, name);
            await this.#boot(context, target, shares);
            return;
        }
        if (lockdown === undefined) {
            throw unguarded.of(name);
        }
        if (network === behind) {
            await this.#behind(context, target, asked, lockdown);
            return;
        }
        const onto = await interfaceOf(this.technology, context, name);
        await this.#booted.alone(context, this.technology, { name, onto });
        const run = await this.#next(context, name);
        await this.#boot(context, target, []);
        this.#proofs.set(name, await this.#locked(context, target, run, lockdown));
        try {
            await this.#halt(context, target);
        } catch (error) {
            await this.drop(context, name);
            throw error;
        }
        const boot = await beforeBoot(context, this.technology, { name, onto }).catch(
            async (error: unknown) => {
                await this.drop(context, name);
                throw error;
            },
        );
        await this.#onNetwork(context, target, { onto, run, shares });
        await this.#booted.made(context, this.technology, name, boot);
    }

    async #boot(context: Context, target: Target, shares: readonly Share[]): Promise<void> {
        const { name, expected } = target;
        await checked(this.technology, context, target, false);
        await boots(name, this.technology.boot(context, name, shares, expected));
        await checked(this.technology, context, target, true);
    }

    // invariant: a start behind the Mac with a lockdown runs it on a run with no share, read there, and keeps the guest
    // there, never onto the network; one handed folders is stopped once read, and booted behind the Mac with them.
    async #behind(
        context: Context,
        target: Target,
        asked: Start,
        lockdown: Lockdown,
    ): Promise<void> {
        const { name, expected } = target;
        const run = await this.#next(context, name);
        await this.#boot(context, target, []);
        const proof = await this.#locked(context, target, run, lockdown);
        if (asked.shares.length > 0) {
            this.#proofs.set(name, proof);
            try {
                await this.#halt(context, target);
                if (this.#take(name)?.of(name, run, expected) !== true) {
                    throw unlocked.of(name);
                }
                await this.#boot(context, target, asked.shares);
            } finally {
                this.#proofs.delete(name);
            }
        }
    }

    // value: the proof of this run, read by the lockdown at the address the guest leased behind the Mac; a guest that
    // leased none, or whose marker was not read, is cut.
    async #locked(
        context: Context,
        target: Target,
        run: number,
        lockdown: Lockdown,
    ): Promise<Proof> {
        const { name, expected } = target;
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
            throw await this.#cut(context, target, unleased);
        }
        await checked(this.technology, context, target, true);
        let marker;
        try {
            marker = await lockdown.lock(context, name, address);
        } catch (error) {
            throw await this.#cut(context, target, unlocked.because(name, error));
        }
        await checked(this.technology, context, target, true);
        const proof = proved(name, run, marker, expected);
        if (proof === undefined) {
            const unmarked = unlocked.of(`${name}: the dial read no marker of its lockdown`);
            throw await this.#cut(context, target, unmarked);
        }
        return proof;
    }

    // invariant: the run behind the Mac that reads the lockdown is handed no share: a folder of the Mac reaches a guest
    // only once it is read locked down.
    async #onNetwork(context: Context, target: Target, bridging: Bridging): Promise<void> {
        const { name, expected } = target;
        try {
            await checked(this.technology, context, target, false);
        } catch (error) {
            this.#proofs.delete(name);
            throw error;
        }
        const { onto, run, shares } = bridging;
        const proof = this.#take(name);
        if (proof?.of(name, run, expected) !== true) {
            throw unlocked.of(`${name}: no proof of its lockdown is held for this start`);
        }
        await boots(name, this.technology.bridge(context, name, { onto, proof, shares }, expected));
        await checked(this.technology, context, target, true);
    }

    // invariant: a stop drops any proof the guest holds, is asked again while the guest still runs, and is said done
    // only once the hypervisor lists the guest stopped.
    async stop(context: Context, name: string, expected?: string): Promise<void> {
        const target = { name, expected };
        await checked(this.technology, context, target);
        await this.drop(context, name);
        await this.#halt(context, target);
    }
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
        if (!(await this.#running(context, name))) {
            return '';
        }
        return await this.technology.address(context, name, behind, foundWait);
    }

    async #halt(context: Context, target: Target): Promise<void> {
        const { name, expected } = target;
        let asked: unknown;
        for (let tried = 0; tried < stopTries; tried += 1) {
            asked = undefined;
            await checked(this.technology, context, target);
            try {
                await this.technology.stop(context, name, expected);
            } catch (error) {
                if (error instanceof ChangedError) {
                    throw error;
                }
                asked = error;
            }
            const guest = await checked(this.technology, context, target);
            if (!(guest?.running ?? (await this.#running(context, name)))) {
                return;
            }
        }
        throw asked === undefined ? unstopped.of(name) : unstopped.because(name, asked);
    }

    // invariant: a guest that may be on the network unlocked is cut: stopped at once, on a context no caller ends, and
    // what is told is why; a cut that leaves it running says so instead.
    async #cut(context: Context, target: Target, why: FailureError): Promise<FailureError> {
        const { name, expected } = target;
        try {
            await this.stop(withoutCancel(context), name, expected);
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

    async #running(context: Context, name: string): Promise<boolean> {
        const guests = await this.technology.guests(context);
        const found = guests.find((guest) => guest.name === name);
        if (found === undefined) {
            throw missing.of(name);
        }
        return found.running;
    }

    async #next(context: Context, name: string): Promise<number> {
        await this.drop(context, name);
        const run = (this.#runs.get(name) ?? 0) + 1;
        this.#runs.set(name, run);
        return run;
    }

    #take(name: string): Proof | undefined {
        const proof = this.#proofs.get(name);
        this.#proofs.delete(name);
        return proof;
    }

    protected async drop(context: Context, name: string): Promise<void> {
        this.#proofs.delete(name);
        await this.#booted.forget(context, this.technology, name);
    }
}
