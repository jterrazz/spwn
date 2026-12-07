import type { Files } from '../../../../../engine/system/contract/files.ts';
import type { Command, Ran as Said } from '../../../../../engine/system/contract/local.ts';
import { progressOf } from '../../../../../kernel/call/progress.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { bridged } from '../../../contract/hypervisor.ts';
import type { Guest, Made, Network, Ran, Share, Size } from '../../../contract/hypervisor.ts';
import { halted, missing, running, taken, unlocked, unpinned } from '../../../contract/modes.ts';
import type { Bridged, Console, Technology } from '../../application/gateway/technology.ts';
import type { Neighbour } from '../../domain/fresh.ts';
import { pinned } from '../../domain/source.ts';
import { Consoles, runBound } from './consoles.ts';
import { Names } from './lock.ts';
import { pulled } from './pulled.ts';
import type { Cloned } from './pulled.ts';
import type { Own, Runs } from './run.ts';
import { joined, quoted, refusal, thrown, withoutCancel } from './said.ts';
import { neighboursOf, octets } from './neighbours.ts';
import { hardwareOf, listed, sizeOf, systemOf } from './system.ts';

// value: how many looks a boot takes before it is late, and how long a stop is given, in seconds.
const looks = 300;
const stopWait = '30';

// value: the guests of the engine, as the `tart` program runs them through the door of this computer.
export class Tart implements Technology {
    readonly #runs: Runs;
    readonly #consoles: Consoles;
    readonly #names = new Names();

    // value: how often a boot looks whether its guest runs yet, in milliseconds.
    poll = 100;

    constructor(runs: Runs, data: string) {
        this.#runs = runs;
        this.#consoles = new Consoles(data);
    }

    // value: the same guests, run by the file the door read, held to it and to its sum before each run.
    holding(own: Own): this {
        this.#runs.holding(own);
        return this;
    }

    // value: the same guests, their configuration and consoles read through files, the engine's own folder of data.
    reads(files: Files): this {
        this.#consoles.files = files;
        return this;
    }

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

    // value: how the run of a guest ended, once it ended: what it said is kept as the hypervisor's own lines of the
    // guest's console.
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

    async stop(context: Context, name: string): Promise<void> {
        await this.#runs.ask(context, name, ['stop', '--timeout', stopWait, name]);
    }

    // invariant: a guest is made by `tart clone` from a guest of the same folder, never from a registry.
    async create(context: Context, name: string, from: string): Promise<Made> {
        return await this.#clone(context, name, { source: from, subject: from });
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

    // invariant: `tart clone` runs only onto a name no guest holds, a name taken refused before it runs, under the lock
    // of the name from its first list to its last cleanup; a clone that fails, by its exit or by its run, leaves no
    // guest of its making: one the clone put in place before it failed is deleted, while a guest there before the
    // clone is never touched.
    async #clone(context: Context, name: string, from: Cloned): Promise<Made> {
        const release = await this.#names.take(context, name);
        try {
            const before = await this.guests(context);
            if (before.some((guest) => guest.name === name)) {
                throw taken.of(name);
            }
            const failed = await this.#cloning(context, name, from);
            if (failed !== undefined) {
                throw joined(failed, await this.#leftover(withoutCancel(context), name));
            }
            return await this.#cloned(context, name);
        } finally {
            release();
        }
    }

    // value: why a clone failed, none when it made its guest; a name a guest holds is thrown as `taken`.
    async #cloning(context: Context, name: string, from: Cloned): Promise<unknown> {
        const command = this.#runs.command(['clone', from.source, name]);
        let ran: Said;
        try {
            ran = await this.#runs.run(
                context,
                from.heard === undefined ? command : { ...command, heard: from.heard },
            );
        } catch (error) {
            return error;
        }
        if (ran.exit !== 0 && ran.errors.includes(`VM ${quoted(name)} already exists`)) {
            throw taken.of(name);
        }
        return ran.exit === 0 ? undefined : refusal(from.subject, 'clone', ran);
    }

    // value: the guest a failed clone left under the name, deleted; what that cleanup met, none when nothing stands
    // there or it was deleted.
    async #leftover(context: Context, name: string): Promise<unknown> {
        try {
            const after = await this.guests(context);
            if (after.some((guest) => guest.name === name)) {
                await this.delete(context, name);
            }
            return undefined;
        } catch (error) {
            return error;
        }
    }

    // invariant: a guest `tart clone` made is given a hardware address of its own, drawn at random by one `tart set`,
    // before anything can boot it, then its system is read. `tart clone` draws one only when a guest of the folder it
    // is told holds the address it copies, so a guest fetched from a registry keeps the address the registry wrote,
    // which any other guest fetched from that image holds too; two guests of one address would share a lease, and
    // `tart ip` could answer the other's. A guest whose address could not be drawn, or whose system could not be read,
    // is deleted, and its make fails: a make that fails leaves no guest.
    async #cloned(context: Context, name: string): Promise<Made> {
        try {
            await this.#runs.ask(context, name, ['set', name, '--random-mac']);
            return await systemOf(context, this.#consoles.files, name);
        } catch (error) {
            let cleanup: unknown;
            try {
                await this.delete(withoutCancel(context), name);
            } catch (error_) {
                cleanup = error_;
            }
            throw joined(error, cleanup);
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

    async delete(context: Context, name: string): Promise<void> {
        await this.#runs.ask(context, name, ['delete', name]);
        await this.#consoles.forgotten(context, name);
    }

    // invariant: `tart exec` exits with the command's own status, so only `tart`'s own word that the guest is not there
    // is a refusal; any other end is the command's answer.
    async exec(context: Context, name: string, command: readonly string[]): Promise<Ran> {
        const ran = await this.#runs.run(context, this.#runs.command(['exec', name, ...command]));
        if (ran.exit !== 0 && ran.errors.includes(`VM ${quoted(name)} does not exist`)) {
            throw missing.of(name);
        }
        if (ran.exit !== 0 && ran.errors.startsWith(`VM ${quoted(name)} is not running`)) {
            throw halted.of(name);
        }
        return { exit: ran.exit, output: ran.output };
    }

    // invariant: a guest's neighbours are the entries of the Mac's own table on the interface given for the hardware
    // address its configuration holds; a table the system's `arp` cannot read, or an address that is none, is a
    // failure that says why.
    async neighbours(context: Context, name: string, onto: string): Promise<readonly Neighbour[]> {
        const hardware = await hardwareOf(context, this.#consoles.files, name);
        if (octets(hardware) === '') {
            throw new Error(`tart get ${name}: its hardware address is no address: ${hardware}`);
        }
        const ran = await this.#runs.neighbours(context, onto);
        if (ran.exit !== 0) {
            throw new Error(
                `arp -anl -i ${onto} exited ${String(ran.exit)}: ${ran.errors.trim()}`,
            );
        }
        return neighboursOf(ran.output, hardware);
    }

    // invariant: the default interface is the one the Mac's table of routes says; a Mac with no default route has
    // none.
    async interface(context: Context): Promise<string> {
        const ran = await this.#runs.route(context);
        if (ran.exit !== 0) {
            return '';
        }
        const line = ran.output
            .split('\n')
            .map((one) => one.trim())
            .find((one) => one.startsWith('interface: '));
        return line === undefined ? '' : line.slice('interface: '.length).trim();
    }
}
