import type { Files } from '../../../../../engine/system/contract/files.ts';
import { progressOf } from '../../../../../kernel/call/progress.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Value } from '../../../../../kernel/secret/value.ts';
import { bridged, verified } from '../../../contract/hypervisor.ts';
import type {
    Expected,
    Guest,
    Made,
    Network,
    Ran,
    Receipt,
    Share,
    Size,
} from '../../../contract/hypervisor.ts';
import { missing, running, taken, unlocked, unpinned } from '../../../contract/modes.ts';
import { pinned } from '../../../contract/pinned.ts';
import type { Bridged, Technology } from '../../application/gateway/technology.ts';
import type { Neighbour } from '../../domain/fresh.ts';
import { keptIn, recalledIn } from './boots.ts';
import { beforeDispatch, cloned, owned, rolledBack } from './cloning.ts';
import { Consoles } from './consoles.ts';
import { execIn } from './exec.ts';
import { bearer, identity } from './identity.ts';
import { Listing } from './listing.ts';
import { Live } from './live.ts';
import { Names } from './lock.ts';
import { neighboursIn, probed, routedOnto, wirelessOnto } from './neighbours.ts';
import { orphansIn } from './orphans.ts';
import { pendingIn } from './pending.ts';
import { pulled } from './pulled.ts';
import type { Cloned } from './pulled.ts';
import { pullsIn } from './pulls.ts';
import type { Fetched } from './pulls.ts';
import type { Own, Runs } from './run.ts';
import { quoted, refusal } from './said.ts';
import { sizeOf, stampOf, systemOf, takesOf } from './system.ts';

// value: how long a stop is given, in seconds.
const stopWait = '30';

// value: the guests of the engine, as the `tart` program runs them through the door of this computer.
export class Tart implements Technology {
    readonly #runs: Runs;
    readonly #data: string;
    readonly #consoles: Consoles;
    readonly #listing: Listing;
    readonly #live: Live;
    readonly #names = new Names();

    poll = 100;
    readonly nativeGuests: boolean;
    readonly space = async (context: Context) => await this.#runs.space(context);
    readonly pending = pendingIn(() => this.#consoles.files);
    readonly quiet: NonNullable<Technology['quiet']> = async (context, name) =>
        await this.#live.quiet(context, name, this.poll, async () => {
            await this.stop(context, name);
        });

    readonly keep: Technology['keep'] = async (context, name, boot) => {
        await keptIn(context, this.#consoles.files, name, boot);
    };
    readonly kept: Technology['kept'] = async (context, name) =>
        await recalledIn(context, this.#consoles.files, name);

    readonly pulls: Fetched;
    readonly works: NonNullable<Technology['works']>;

    constructor(runs: Runs, data: string) {
        this.#data = data;
        this.nativeGuests = runs.hosting.on === 'darwin';
        this.#runs = runs;
        this.#consoles = new Consoles(data);
        this.#listing = new Listing(runs);
        this.pulls = pullsIn(() => runs.files, runs);
        this.works = orphansIn(
            () => runs.files,
            runs,
            async (context) => await this.guests(context),
        );
        this.#live = new Live(runs, this.#consoles, async (context) => await this.guests(context));
    }

    holding(own: Own): this {
        this.#runs.holding(own);
        return this;
    }

    reads(files: Files): this {
        this.#consoles.files = files;
        this.#runs.files = files;
        return this;
    }

    readonly identity: NonNullable<Technology['identity']> = async (context, name, issue) =>
        await identity(context, this.#consoles.files, name, issue);
    readonly bearer: NonNullable<Technology['bearer']> = async (context, name, kept) =>
        await bearer(context, this.#consoles.files, name, kept);
    async stamp(context: Context, name: string): Promise<string | undefined> {
        return await stampOf(context, this.#consoles.files, name);
    }

    async takes(context: Context, name: string): Promise<number | undefined> {
        return await takesOf(context, this.#consoles.files, name);
    }

    async guests(context: Context): Promise<readonly Guest[]> {
        return await this.#listing.guests(context);
    }

    async boot(context: Context, name: string, shares: readonly Share[]): Promise<void> {
        const { args, onto } = await this.#consoles.ran(context, name, shares);
        await this.#live.start(context, name, this.#runs.command([...args, name], onto), this.poll);
    }

    // invariant: a bridged run is never started without the proof of this guest's lockdown: no proof, or another
    // guest's, is refused before `tart` is run.
    async bridge(context: Context, name: string, run: Bridged): Promise<void> {
        if (run.proof?.names(name) !== true) {
            throw unlocked.of(`${name}: no proof of its lockdown`);
        }
        const { args, onto } = await this.#consoles.ran(context, name, run.shares);
        const command = this.#runs.command([...args, '--net-bridged', run.onto, name], onto);
        await this.#live.start(context, name, command, this.poll);
    }

    async address(context: Context, name: string, network: Network, wait: number): Promise<string> {
        const args = ['ip', name, '--wait', String(Math.trunc(wait))];
        if (network === bridged) {
            args.push('--resolver', 'arp');
        }
        const command = this.#runs.command(args);
        const ask = async (asked: Context) => await this.#runs.run(asked, command);
        const ran = await this.#live.during(context, name, ask);
        if (ran.exit === 0) {
            return ran.output.trim();
        }
        if (ran.errors.startsWith('no IP address found')) {
            return '';
        }
        throw refusal(name, 'ip', ran);
    }

    async stop(context: Context, name: string, expected?: Expected): Promise<void> {
        await this.#ask(context, name, ['stop', '--timeout', stopWait, name], expected);
    }

    // invariant: a guest is made by `tart clone` from a guest of the same folder, never from a registry.
    async create(context: Context, name: string, from: string, purpose?: 'image'): Promise<Made> {
        return await this.#clone(context, name, { source: from, subject: from }, purpose);
    }

    // invariant: an image of a registry is fetched by `tart clone` of its source, held to its digest, and only such a
    // source: anything else is refused before `tart` runs. The percent the pull prints is its operation's measure.
    async fetch(context: Context, name: string, source: string, purpose?: 'image'): Promise<Made> {
        if (!pinned(source)) {
            throw unpinned.of(source);
        }
        let pulls = false;
        const heard = pulled(progressOf(context), () => {
            pulls = true;
        });
        const made = await this.#clone(context, name, { heard, source, subject: '' }, purpose);
        if (pulls) {
            await this.pulls.mark(context, source);
        }
        return made;
    }

    async #clone(context: Context, name: string, from: Cloned, purpose?: 'image'): Promise<Made> {
        const release = await this.#names.take(context, name);
        try {
            const image = purpose === 'image';
            const cut = await cloned(context, this, this.#runs, { name, from, image });
            const receipt = image
                ? await owned(context, this.#consoles.files, this.#data, { cut, name })
                : undefined;
            return await this.#cloned(context, name, { cut, receipt });
        } finally {
            release();
        }
    }

    // invariant: randomize the clone's address before boot to avoid sharing its source's lease.
    // Setup and cleanup of an image both require the original live receipt. A clone that was cut is only rolled back.
    async #cloned(
        context: Context,
        name: string,
        { cut, receipt }: { cut: Error | undefined; receipt: Receipt | undefined },
    ): Promise<Made> {
        try {
            if (cut !== undefined) {
                throw cut;
            }
            await this.#ask(context, name, ['set', name, '--random-mac'], receipt);
            const made = await systemOf(context, this.#consoles.files, name);
            if (receipt === undefined) {
                return made;
            }
            await verified(this, context, name, { receipt, running: false });
            return { ...made, receipt };
        } catch (error) {
            throw await rolledBack(this, context, name, { receipt, why: error });
        }
    }

    readonly console: Technology['console'] = async (context, name) =>
        await this.#consoles.read(context, name);

    // invariant: a guest is renamed by one `tart rename`, which refuses a guest that runs and a name a guest holds; its
    // console goes with it.
    async rename(context: Context, from: string, to: string): Promise<void> {
        const ran = await this.#runs.run(context, this.#runs.command(['rename', from, to]));
        if (ran.exit !== 0) {
            if (ran.errors.includes('non-existent local VM')) {
                throw missing.of(from);
            }
            if (ran.errors.includes(`target VM ${to} already exists`)) {
                throw taken.of(to);
            }
            if (ran.errors.trim() === `VM ${quoted(from)} is running`) {
                throw running.of(from);
            }
            throw refusal(from, 'rename', ran);
        }
        await this.#consoles.carried(context, from, to);
    }

    // invariant: a resize is one `tart set`, naming only what it changes; nothing to change runs nothing.
    async resize(context: Context, name: string, size: Size): Promise<void> {
        const args = ['set', name];
        const asked = [
            ['--cpu', size.cpus],
            ['--memory', size.memory],
            ['--disk-size', size.disk],
        ] as const;
        for (const [flag, value] of asked) {
            if (value > 0) {
                args.push(flag, String(value));
            }
        }
        if (args.length > 2) {
            await this.#runs.ask(context, name, args);
        }
    }

    async sized(context: Context, name: string): ReturnType<Technology['sized']> {
        return await sizeOf(context, this.#consoles.files, name);
    }

    // invariant: check the clone again after verification of the executable, immediately before dispatch.
    async #ask(
        context: Context,
        name: string,
        args: readonly string[],
        expected?: Expected,
    ): Promise<void> {
        if (expected === undefined) {
            await this.#runs.ask(context, name, args);
            return;
        }
        await this.#runs.ask(context, name, args, async () => {
            await beforeDispatch(this, context, name, { expected, verb: args[0] ?? '' });
        });
    }

    async delete(context: Context, name: string, expected?: Expected): Promise<void> {
        await this.#ask(context, name, ['delete', name], expected);
        await this.#consoles.forgotten(context, name);
        await this.keep(context, name, undefined);
    }

    async exec(
        context: Context,
        name: string,
        command: readonly string[],
        input?: Value,
    ): Promise<Ran> {
        try {
            return await execIn(context, this.#runs, name, { command, input });
        } catch (error) {
            throw this.#live.unrun(name, error);
        }
    }

    async neighbours(context: Context, name: string, onto: string): Promise<readonly Neighbour[]> {
        const at = { files: this.#consoles.files, runs: this.#runs };
        return await neighboursIn(context, at, name, onto);
    }

    async probe(context: Context, onto: string, address: string): Promise<void> {
        await probed(context, this.#runs, onto, address);
    }

    readonly interface: Technology['interface'] = async (context) =>
        await routedOnto(context, this.#runs);

    readonly wireless: Technology['wireless'] = async (context, onto) =>
        await wirelessOnto(context, this.#runs, onto);
}
