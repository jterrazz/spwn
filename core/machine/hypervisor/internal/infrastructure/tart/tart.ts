import type { Files } from '../../../../../engine/system/contract/files.ts';
import type { Command } from '../../../../../engine/system/contract/local.ts';
import { progressOf } from '../../../../../kernel/call/progress.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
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
import type { Bridged, Console, Technology } from '../../application/gateway/technology.ts';
import type { Neighbour } from '../../domain/fresh.ts';
import { pinned } from '../../domain/source.ts';
import { keptIn, recalledIn } from './boots.ts';
import { beforeDispatch, cloned, rolledBack } from './cloning.ts';
import { Consoles, runBound } from './consoles.ts';
import { execIn } from './exec.ts';
import { identity, issued } from './identity.ts';
import { Names } from './lock.ts';
import { neighboursIn, probed, routedOnto, wirelessOnto } from './neighbours.ts';
import { reserve } from './pending.ts';
import { pulled } from './pulled.ts';
import type { Cloned } from './pulled.ts';
import type { Own, Runs } from './run.ts';
import { joined, quoted, refusal, thrown, withoutCancel } from './said.ts';
import { listed, sizeOf, systemOf } from './system.ts';

// value: how many looks a boot takes before it is late, and how long a stop is given, in seconds.
const looks = 300;
const stopWait = '30';

// value: the guests of the engine, as the `tart` program runs them through the door of this computer.
export class Tart implements Technology {
    readonly #runs: Runs;
    readonly #data: string;
    readonly #consoles: Consoles;
    readonly #names = new Names();

    poll = 100;
    readonly nativeGuests: boolean;
    readonly space = async (context: Context) => await this.#runs.space(context);
    readonly pending: NonNullable<Technology['pending']> = async (context, name, privateRun) =>
        await reserve(context, this.#consoles.files, name, privateRun);

    readonly keep: Technology['keep'] = async (context, name, boot) => {
        await keptIn(context, this.#consoles.files, name, boot);
    };
    readonly kept: Technology['kept'] = async (context, name) =>
        await recalledIn(context, this.#consoles.files, name);

    constructor(runs: Runs, data: string) {
        this.#data = data;
        this.nativeGuests = runs.hosting.on === 'darwin';
        this.#runs = runs;
        this.#consoles = new Consoles(data);
    }

    holding(own: Own): this {
        this.#runs.holding(own);
        return this;
    }

    reads(files: Files): this {
        this.#consoles.files = files;
        return this;
    }

    readonly identity: NonNullable<Technology['identity']> = async (context, name, issue) =>
        await identity(context, this.#consoles.files, name, issue);
    async guests(context: Context): Promise<readonly Guest[]> {
        const ran = await this.#runs.ask(context, '', ['list', '--format', 'json']);
        return listed(ran.output);
    }

    async boot(context: Context, name: string, shares: readonly Share[]): Promise<void> {
        const args = await this.#consoles.ran(context, name, shares);
        await this.#start(context, name, this.#runs.command([...args, name]));
    }

    // invariant: a bridged run is never started without the proof of this guest's lockdown: no proof, or another
    // guest's, is refused before `tart` is run.
    async bridge(context: Context, name: string, run: Bridged): Promise<void> {
        if (run.proof?.names(name) !== true) {
            throw unlocked.of(`${name}: no proof of its lockdown`);
        }
        const args = await this.#consoles.ran(context, name, run.shares);
        await this.#start(
            context,
            name,
            this.#runs.command([...args, '--net-bridged', run.onto, name]),
        );
    }

    // value: how a guest's run ended, once it did: what it said is kept as the hypervisor's own lines of its console.
    async #ended(context: Context, name: string, run: Command): Promise<Error> {
        try {
            const ran = await this.#runs.run(withoutCancel(context), { ...run, most: runBound });
            this.#consoles.remember(name, ran.output + ran.errors);
            return ran.exit === 0
                ? new Error('tart run: the run ended as it began')
                : refusal(name, run.args?.[0] ?? '', ran);
        } catch (error) {
            return thrown(error);
        }
    }

    // invariant: `tart run` lives as long as its guest, so it is left running on a context no caller ends, and a boot
    // returns once the guest is listed running, or with what the run said when it ended first.
    async #start(context: Context, name: string, run: Command): Promise<void> {
        const ended = this.#ended(context, name, run);
        for (let look = 0; look < looks; look += 1) {
            const waited = this.#runs.hosting.wait(this.poll, context.signal);
            const first = await Promise.race([ended, waited]);
            if (first !== undefined) {
                throw first;
            }
            if (context.signal.aborted) {
                throw new Error(`tart run ${name}: its boot was ended`, {
                    cause: context.signal.reason,
                });
            }
            const guests = await this.guests(context);
            if (guests.some((guest) => guest.name === name && guest.running)) {
                return;
            }
        }
        throw new Error('tart run: the guest is still not running');
    }

    async address(context: Context, name: string, network: Network, wait: number): Promise<string> {
        const args = ['ip', name, '--wait', String(Math.trunc(wait))];
        if (network === bridged) {
            args.push('--resolver', 'arp');
        }
        const ran = await this.#runs.run(context, this.#runs.command(args));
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
        return await this.#clone(
            context,
            name,
            {
                heard: pulled(progressOf(context)),
                source,
                subject: '',
            },
            purpose,
        );
    }

    async #clone(context: Context, name: string, from: Cloned, purpose?: 'image'): Promise<Made> {
        const release = await this.#names.take(context, name);
        try {
            await cloned(context, this, this.#runs, {
                name,
                from,
                image: purpose === 'image',
            });
            const receipt =
                purpose === 'image'
                    ? await issued(context, this.#consoles.files, this.#data, name)
                    : undefined;
            return await this.#cloned(context, name, receipt);
        } finally {
            release();
        }
    }

    // invariant: randomize the clone's address before boot to avoid sharing its source's lease.
    // Setup and cleanup of an image both require the original live receipt.
    async #cloned(context: Context, name: string, receipt?: Receipt): Promise<Made> {
        try {
            await this.#ask(context, name, ['set', name, '--random-mac'], receipt);
            const made = await systemOf(context, this.#consoles.files, name);
            if (receipt === undefined) {
                return made;
            }
            await verified(this, context, name, { receipt, running: false });
            return { ...made, receipt };
        } catch (error) {
            throw joined(error, await rolledBack(this, context, name, receipt));
        }
    }

    async console(context: Context, name: string): Promise<Console> {
        return await this.#consoles.read(context, name);
    }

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

    async exec(context: Context, name: string, command: readonly string[]): Promise<Ran> {
        return await execIn(context, this.#runs, name, command);
    }

    async neighbours(context: Context, name: string, onto: string): Promise<readonly Neighbour[]> {
        const at = { files: this.#consoles.files, runs: this.#runs };
        return await neighboursIn(context, at, name, onto);
    }

    async probe(context: Context, onto: string, address: string): Promise<void> {
        await probed(context, this.#runs, onto, address);
    }

    async interface(context: Context): Promise<string> {
        return await routedOnto(context, this.#runs);
    }

    async wireless(context: Context, onto: string): Promise<boolean> {
        return await wirelessOnto(context, this.#runs, onto);
    }
}
