import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import type { FailureError } from '../../../../kernel/failure/failure.ts';
import { from } from '../../../../kernel/failure/mode.ts';
import { kept } from '../../../../kernel/secret/screen.ts';
import type {
    Cleaned,
    Console,
    Deleted,
    Detail,
    Fleet,
    Page,
    Ran,
    Machine as Shown,
} from '../../contract/documents.ts';
import type {
    CleanupInput,
    CreateInput,
    EditInput,
    FleetInput,
    LogsInput,
    MachineInput,
    NameInput,
} from '../../contract/inputs.ts';
import { hostFailed, running } from '../../contract/modes.ts';
import { clean, disk, find, lines, mounts, named, room, runs, start } from '../domain/machine.ts';
import type { Machine } from '../domain/machine.ts';
import type { Host, Sized } from './gateway/host.ts';
import { unreachable } from './reaching.ts';
import type { Reaching } from './reaching.ts';
import { hosting, ordered, shown, sized, sizes } from './shown.ts';

export class Machines {
    readonly host: Host;
    // invariant: the pages are handed in when the program is composed, and answered as they came: no page is known
    // here by name.
    readonly pages: readonly Page[];
    // value: the folders of a home no machine shares, nor one above them.
    readonly unshared: readonly string[];
    // value: the guest's own program brought to this build's in a machine that just started, by the name and system
    // of the machine; none on a host whose machines Spwn did not make.
    readonly keep: ((context: Context, name: string, system: string) => Promise<void>) | undefined;
    // value: how the owner's ssh reaches a machine; none pinned on a host whose machines Spwn did not make.
    readonly reaching: Reaching;

    constructor(given: {
        readonly host: Host;
        readonly keep?: (context: Context, name: string, system: string) => Promise<void>;
        readonly pages: readonly Page[];
        readonly reaching?: Reaching;
        readonly unshared: readonly string[];
    }) {
        this.host = given.host;
        this.keep = given.keep;
        this.pages = given.pages;
        this.reaching = given.reaching ?? unreachable;
        this.unshared = given.unshared;
    }

    // invariant: a machine shown says the size what runs it holds now, read at this showing and kept nowhere (plan
    // amendment 151); a size that cannot be read leaves the show whole, saying none.
    async read(context: Context, input: NameInput): Promise<Detail> {
        const machine = await this.machine(context, input.name);
        const { cpus, memory } = await this.host
            .sized(context, machine.name)
            .catch((): Sized => ({}));
        return {
            name: machine.name,
            state: machine.state,
            ...(cpus === undefined ? {} : { cpus }),
            ...(memory === undefined ? {} : { memory }),
            pages: this.pages.map(ordered),
        };
    }

    async run(context: Context, name: string, command: readonly string[]): Promise<Ran> {
        const machine = await this.machine(context, name);
        runs(machine);
        try {
            return await this.host.run(context, machine.name, command);
        } catch (error) {
            throw hostFailed.because(machine.name, error);
        }
    }

    async list(context: Context, _input: FleetInput): Promise<Fleet> {
        const fleet = await this.fleet(context, '');
        return { machines: fleet.map((one) => shown(one)) };
    }

    // invariant: a machine is resized and renamed only stopped, and its disk only grows. Everything asked is read
    // before the host is asked anything, so a size or a name that does not read changes nothing; a size is given
    // before the name, so a rename refused leaves the machine resized under its own name, and says so by its refusal.
    async edit(context: Context, input: EditInput): Promise<Shown> {
        const machine = await this.machine(context, input.machine);
        const asked = sized(input.cpus, input.memory, input.disk);
        const name = input.name === '' ? machine.name : named(input.name);
        if (machine.state === 'running') {
            throw running.of(machine.name);
        }
        const size = {
            ...asked,
            disk: disk(machine.name, machine.system ?? '', machine.disk ?? 0, asked.disk),
        };
        let edited = machine;
        if (sizes(size) || input.name === '') {
            await hosting(machine.name, this.host.resize(context, machine.name, size));
            edited = size.disk === 0 ? edited : { ...edited, disk: size.disk };
        }
        if (name !== machine.name) {
            await hosting(machine.name, this.host.rename(context, machine.name, name));
            edited = { ...edited, name };
        }
        return shown(edited);
    }

    // invariant: a restart is a stop by the machine's own shutdown, then a start, with the start's rule of room; a
    // machine that does not run is only started.
    async restart(context: Context, input: MachineInput): Promise<Shown> {
        const machine = await this.machine(context, input.machine);
        await this.stop(context, machine.name);
        return await this.start(context, { name: machine.name });
    }

    // invariant: a cleanup deletes throwaways alone, the stopped ones, one at a time in the order of the names, and
    // names the ones that run, which stay; a machine named that is kept refuses the whole cleanup before anything is
    // deleted, and the first refusal of the host ends it.
    async cleanup(context: Context, input: CleanupInput): Promise<Cleaned> {
        const cleanup = clean(
            await this.fleet(context, ''),
            input.machine === '' ? [] : [input.machine],
        );
        const deleted: string[] = [];
        for (const name of cleanup.deleted) {
            await hosting(name, this.host.delete(context, name));
            deleted.push(name);
        }
        return { deleted, running: cleanup.running };
    }

    async start(context: Context, input: NameInput): Promise<Shown> {
        const name = named(input.name);
        const fleet = await hosting(name, this.host.machines(context));
        const machine = find(fleet, name);
        const started = start(machine);
        room(fleet, machine);
        await hosting(started.name, this.host.start(context, started.name));
        if (this.keep !== undefined) {
            try {
                await this.keep(context, started.name, started.system ?? '');
            } catch (error) {
                throw await this.unkept(context, started.name, error);
            }
        }
        return { name: started.name, state: started.state };
    }

    // invariant: a machine whose start could not keep its program is stopped, never left running half kept, and its
    // failure says so after the machine's name, beside why.
    private async unkept(context: Context, name: string, why: unknown): Promise<unknown> {
        try {
            await this.host.stop(
                { signal: new AbortController().signal, values: context.values },
                name,
            );
        } catch (error) {
            return new AggregateError(
                [why, hostFailed.because(name, error)],
                `${String(why)}; ${String(error)}`,
            );
        }
        const known = held(why);
        return known === undefined
            ? hostFailed.because(`${name}, so it was stopped`, why)
            : known.mode.because(`${known.subject}, so it was stopped`, known.unwrap());
    }

    // invariant: a machine that runs is stopped, its disk kept; one that does not run is left as it is, and says so.
    async stop(context: Context, name: string): Promise<boolean> {
        const machine = await this.machine(context, name);
        if (machine.state !== 'running') {
            return false;
        }
        await hosting(machine.name, this.host.stop(context, machine.name));
        return true;
    }

    // value: the call `machines.stop`: the machine stopped, or left as it is when it does not run.
    async halt(context: Context, input: MachineInput): Promise<Shown> {
        const machine = await this.machine(context, input.machine);
        await this.stop(context, machine.name);
        return { name: machine.name, state: 'stopped' };
    }

    async create(context: Context, input: CreateInput): Promise<Shown> {
        const name = named(input.name);
        const size = sized(input.cpus, input.memory, input.disk);
        const folders = mounts(input.mount, this.unshared);
        const order = {
            ephemeral: input.ephemeral === 'true',
            image: input.image,
            mounts: folders,
            name,
            size,
        };
        await hosting(name, this.host.create(context, order));
        try {
            const made = await this.host.machines(context);
            return shown(find(made, name));
        } catch (error) {
            throw hostFailed.because(name, error);
        }
    }

    // invariant: a console is read and never acted on, and each line crosses screened: a secret of a shape the program
    // knows reads as its marker, whatever the guest or what ran it wrote.
    async logs(context: Context, input: LogsInput): Promise<Console> {
        const asked = lines(input.lines);
        const machine = await this.machine(context, input.machine);
        const written = await hosting(
            machine.name,
            this.host.console(context, machine.name, asked),
        );
        return { name: machine.name, lines: written.map((line) => kept(line)) };
    }

    async delete(context: Context, input: NameInput): Promise<Deleted> {
        const machine = await this.machine(context, input.name);
        await hosting(machine.name, this.host.delete(context, machine.name));
        await this.reaching.spell(context).catch(() => undefined);
        return { name: machine.name };
    }

    // invariant: a watch answers the fleet at once, then the whole fleet again at each change, and stops at the first
    // failure.
    async watch(context: Context, input: FleetInput, each: (fleet: Fleet) => void): Promise<void> {
        each(await this.list(context, input));
        let failed: FailureError | undefined;
        const answer = async (): Promise<void> => {
            if (failed !== undefined) {
                return;
            }
            try {
                each(await this.list(context, input));
            } catch (error) {
                failed = from(error);
            }
        };
        try {
            await this.host.watch(context, answer);
        } catch (error) {
            throw hostFailed.because('', error);
        }
        if (failed !== undefined) {
            throw failed;
        }
    }

    // value: the machine of that name the host holds, its name read first; Go's `find`.
    async machine(context: Context, raw: string): Promise<Machine> {
        const name = named(raw);
        const fleet = await this.fleet(context, name);
        return find(fleet, name);
    }

    private async fleet(context: Context, name: string): Promise<readonly Machine[]> {
        try {
            return await this.host.machines(context);
        } catch (error) {
            throw hostFailed.because(name, error);
        }
    }
}
