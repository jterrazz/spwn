import type { Files } from '../../../../../engine/system/contract/files.ts';
import type { Command, Ran as Said } from '../../../../../engine/system/contract/local.ts';
import { progressOf } from '../../../../../kernel/call/progress.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { bridged } from '../../../contract/hypervisor.ts';
import type { Guest, Made, Network, Ran, Share, Size } from '../../../contract/hypervisor.ts';
import { missing, running, taken, unlocked, unpinned } from '../../../contract/modes.ts';
import type { Bridged, Console, Technology } from '../../application/gateway/technology.ts';
import type { Neighbour } from '../../domain/fresh.ts';
import { pinned } from '../../domain/source.ts';
import { keptIn, recalledIn } from './boots.ts';
import { clone } from './clone.ts';
import { Consoles, runBound } from './consoles.ts';
import { execIn } from './exec.ts';
import { guard, identity } from './identity.ts';
import { Names } from './lock.ts';
import { neighboursIn, probed, routedOnto, wirelessOnto } from './neighbours.ts';
import { pulled } from './pulled.ts';
import type { Cloned } from './pulled.ts';
import type { Own, Runs } from './run.ts';
import { quoted, refusal, thrown, withoutCancel } from './said.ts';
import { listed, sizeOf } from './system.ts';

// value: how many looks a boot takes before it is late, and how long a stop is given, in seconds.
const looks = 300;
const stopWait = '30';

// value: the guests of the engine, as the `tart` program runs them through the door of this computer.
export class Tart implements Technology {
    readonly #runs: Runs;
    readonly #consoles: Consoles;
    readonly #names = new Names();
    readonly #preparing = new Set<string>();
    readonly #publishing = new Map<string, string>();

    poll = 100;

    readonly keep: Technology['keep'] = async (context, name, boot) => {
        await keptIn(context, this.#consoles.files, name, boot);
    };
    readonly kept: Technology['kept'] = async (context, name) =>
        await recalledIn(context, this.#consoles.files, name);

    constructor(runs: Runs, data: string) {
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

    readonly identity: NonNullable<Technology['identity']> = async (context, name) =>
        await identity(context, this.#consoles.files, name);
    async guests(context: Context): Promise<readonly Guest[]> {
        const ran = await this.#runs.ask(context, '', ['list', '--format', 'json']);
        return listed(ran.output).filter((guest) => !this.#preparing.has(guest.name));
    }

    async boot(
        context: Context,
        name: string,
        shares: readonly Share[],
        expected?: string,
    ): Promise<void> {
        const args = await this.#consoles.ran(context, name, shares);
        await this.#start(context, name, this.#runs.command([...args, name]), expected);
    }

    // invariant: a bridged run is never started without the proof of this guest's lockdown: no proof, or another
    // guest's, is refused before `tart` is run.
    async bridge(context: Context, name: string, run: Bridged, expected?: string): Promise<void> {
        if (run.proof?.names(name, expected) !== true) {
            throw unlocked.of(`${name}: no proof of its lockdown`);
        }
        const args = await this.#consoles.ran(context, name, run.shares);
        await this.#start(
            context,
            name,
            this.#runs.command([...args, '--net-bridged', run.onto, name]),
            expected,
        );
    }

    // value: how a guest's run ended, once it did: what it said is kept as the hypervisor's own lines of its console.
    async #ended(name: string, run: Command, result: Promise<Said>): Promise<Error> {
        try {
            const ran = await result;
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
    async #start(context: Context, name: string, run: Command, expected?: string): Promise<void> {
        const check = guard(context, this.#consoles.files, name, expected);
        const launched = await this.#runs.launch(
            withoutCancel(context),
            { ...run, most: runBound },
            check,
        );
        const ended = this.#ended(name, run, launched.ended);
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
                await check?.();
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

    async stop(context: Context, name: string, expected?: string): Promise<void> {
        await this.#runs.ask(
            context,
            name,
            ['stop', '--timeout', stopWait, name],
            guard(context, this.#consoles.files, name, expected),
        );
    }

    // invariant: a guest is made by `tart clone` from a guest of the same folder, never from a registry.
    async create(context: Context, name: string, from: string, expected?: string): Promise<Made> {
        return await this.#clone(context, name, { source: from, subject: from, expected });
    }

    // invariant: an image of a registry is fetched by `tart clone` of its source, held to its digest, and only such a
    // source: anything else is refused before `tart` runs. The percent the pull prints is its operation's measure.
    async fetch(context: Context, name: string, source: string): Promise<Made> {
        if (!pinned(source)) {
            throw unpinned.of(source);
        }
        return await this.#clone(context, name, {
            heard: pulled(progressOf(context)),
            source,
            subject: '',
        });
    }

    // invariant: no two creates can publish to the same name while the first is still preparing its disk.
    async #clone(context: Context, name: string, from: Cloned): Promise<Made> {
        const release = await this.#names.take(context, name);
        const stage = `spwn-clone-${crypto.randomUUID()}`;
        try {
            const before = await this.guests(context);
            this.#preparing.add(stage);
            return await clone(
                context,
                {
                    name,
                    stage,
                    before,
                    files: this.#consoles.files,
                    runs: this.#runs,
                    preparing: this.#preparing,
                    publishing: this.#publishing,
                },
                from,
            );
        } finally {
            this.#preparing.delete(stage);
            if (this.#preparing.size === 0) {
                this.#publishing.clear();
            }
            release();
        }
    }

    async console(context: Context, name: string): Promise<Console> {
        return await this.#consoles.read(context, name);
    }

    // invariant: a guest is renamed by one `tart rename`, which refuses a guest that runs and a name a guest holds; its
    // console goes with it.
    async rename(context: Context, from: string, to: string, expected?: string): Promise<void> {
        const ran = await this.#runs.run(
            context,
            this.#runs.command(['rename', from, to]),
            guard(context, this.#consoles.files, from, expected),
        );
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
        await guard(context, this.#consoles.files, to, expected)?.();
        await this.#consoles.carried(context, from, to);
    }

    // invariant: a resize is one `tart set`, naming only what it changes; nothing to change runs nothing.
    async resize(context: Context, name: string, size: Size, expected?: string): Promise<void> {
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
            await this.#runs.ask(
                context,
                name,
                args,
                guard(context, this.#consoles.files, name, expected),
            );
        }
    }

    async sized(context: Context, name: string): ReturnType<Technology['sized']> {
        return await sizeOf(context, this.#consoles.files, name);
    }

    async delete(context: Context, name: string, expected?: string): Promise<void> {
        await this.#runs.ask(
            context,
            name,
            ['delete', name],
            guard(context, this.#consoles.files, name, expected),
        );
        await this.#consoles.forgotten(context, name);
        await this.keep(context, name, undefined);
    }

    async exec(
        context: Context,
        name: string,
        command: readonly string[],
        expected?: string,
    ): Promise<Ran> {
        return await execIn(context, this.#runs, name, {
            command,
            check: guard(context, this.#consoles.files, name, expected),
        });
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
