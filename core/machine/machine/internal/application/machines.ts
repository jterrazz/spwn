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
import { hostFailed, noMachine, running, thisMacName } from '../../contract/modes.ts';
import { clean, disk, find, lines, mounts, room, runs, start } from '../domain/machine.ts';
import type { Machine } from '../domain/machine.ts';
import { called, computerCalled, folded, idFor, named, unheld } from '../domain/name.ts';
import type { Host, Sized } from './gateway/host.ts';
import { Names } from './names.ts';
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
    readonly #names = new Names();
    readonly #thisMac: ((context: Context) => Promise<readonly [string, boolean]>) | undefined;

    constructor(given: {
        readonly host: Host;
        readonly keep?: (context: Context, name: string, system: string) => Promise<void>;
        readonly pages: readonly Page[];
        readonly reaching?: Reaching;
        readonly thisMac?: (context: Context) => Promise<readonly [string, boolean]>;
        readonly unshared: readonly string[];
    }) {
        this.host = given.host;
        this.keep = given.keep;
        this.pages = given.pages;
        this.reaching = given.reaching ?? unreachable;
        this.unshared = given.unshared;
        this.#thisMac = given.thisMac;
    }

    // invariant: the name This Mac's first run gave it names This Mac in `--machine` (LA-L8 F7), so no machine is made
    // or renamed under it, its case aside: a fleet machine of that name would take This Mac's calls while it stands and
    // hand them back once deleted, unasked (LA-L9 read finding 4). It is read only by a make or a rename that names one.
    async #notThisMac(context: Context, name: string): Promise<void> {
        if (this.#thisMac === undefined) {
            return;
        }
        const [given, found] = await this.#thisMac(context);
        if (found && folded(given) === folded(name)) {
            throw thisMacName.of(name);
        }
    }

    // invariant: a machine shown says the size what runs it holds now, read at this showing and kept nowhere (plan
    // amendment 151); a size that cannot be read leaves the show whole, saying none.
    async read(context: Context, input: NameInput): Promise<Detail> {
        const machine = await this.machine(context, input.name);
        const { cpus, memory } = await this.host
            .sized(context, machine.id)
            .catch((): Sized => ({}));
        return {
            id: machine.id,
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
            return await this.host.run(context, machine.id, command);
        } catch (error) {
            throw hostFailed.because(machine.name, error);
        }
    }

    // invariant: the fleet listed is its machines alone: a build guest is never one (LA-L8 F6).
    async list(context: Context, _input: FleetInput): Promise<Fleet> {
        const fleet = await this.fleet(context, '');
        return { machines: fleet.filter((one) => one.build !== true).map((one) => shown(one)) };
    }

    async edit(context: Context, input: EditInput): Promise<Shown> {
        return await this.#names.one(async () => await this.edited(context, input));
    }

    // invariant: a machine is resized only stopped, and its disk only grows; a rename changes its name alone, never its
    // id, so it is given running or stopped, under a name no other machine holds, their case aside. Everything asked is
    // read before the host is asked anything, so a size or a name that does not read changes nothing.
    private async edited(context: Context, input: EditInput): Promise<Shown> {
        const fleet = await this.fleet(context, input.machine);
        const machine = find(fleet, called(input.machine));
        const wanted = sized(input.cpus, input.memory, input.disk);
        const name = input.name === '' ? machine.name : named(input.name);
        if (input.name !== '') {
            await this.#notThisMac(context, name);
        }
        unheld(fleet, name, machine.id);
        const size = {
            ...wanted,
            disk: disk(machine.name, machine.system ?? '', machine.disk ?? 0, wanted.disk),
        };
        const resizes = sizes(size) || input.name === '';
        if (resizes && machine.state === 'running') {
            throw running.of(machine.name);
        }
        let edited = machine;
        if (resizes) {
            await hosting(machine.name, this.host.resize(context, machine.id, size));
            edited = size.disk === 0 ? edited : { ...edited, disk: size.disk };
        }
        if (name !== machine.name) {
            await hosting(machine.name, this.host.rename(context, machine.id, name));
            edited = { ...edited, name };
        }
        return shown(edited);
    }

    // invariant: a restart is a stop by the machine's own shutdown, then a start, with the start's rule of room; a
    // machine that does not run is only started.
    async restart(context: Context, input: MachineInput): Promise<Shown> {
        const machine = await this.machine(context, input.machine);
        await this.stop(context, machine.id);
        return await this.start(context, { name: machine.id });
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
        const wanted = called(input.name);
        const fleet = await hosting(wanted, this.host.machines(context));
        const machine = find(fleet, wanted);
        const started = start(machine);
        room(fleet, machine);
        await hosting(started.name, this.host.start(context, started.id));
        if (this.keep !== undefined) {
            try {
                await this.keep(context, started.id, started.system ?? '');
            } catch (error) {
                throw await this.unkept(context, started, error);
            }
        }
        return shown({ id: started.id, name: started.name, state: started.state });
    }

    // invariant: a machine whose start could not keep its program is stopped, never left running half kept, and its
    // failure says so after the machine's name, beside why.
    private async unkept(context: Context, machine: Machine, why: unknown): Promise<unknown> {
        const { name } = machine;
        try {
            await this.host.stop(
                { signal: new AbortController().signal, values: context.values },
                machine.id,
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
        await hosting(machine.name, this.host.stop(context, machine.id));
        return true;
    }

    // value: the call `machines.stop`: the machine stopped, or left as it is when it does not run.
    async halt(context: Context, input: MachineInput): Promise<Shown> {
        const machine = await this.machine(context, input.machine);
        await this.stop(context, machine.id);
        return shown({ id: machine.id, name: machine.name, state: 'stopped' });
    }

    // invariant: a machine is made under the name typed, which no machine holds by its fold, and under the id derived
    // from it, skipping every id and folded name held; the host skips its own guests and records too. Only the make's
    // claim holds the names, and reads the fleet again under them, so two makes never both find one name free and a
    // make never holds them while its image is fetched (plan amendment 174).
    async create(context: Context, input: CreateInput): Promise<Shown> {
        const name = named(input.name);
        await this.#notThisMac(context, name);
        const size = sized(input.cpus, input.memory, input.disk);
        const folders = mounts(input.mount, this.unshared);
        const fleet = await this.fleet(context, name);
        unheld(fleet, name, '');
        const order = {
            ephemeral: input.ephemeral === 'true',
            id: idFor(fleet, [], name),
            image: input.image,
            mounts: folders,
            name,
            size,
        };
        const claiming = this.#names.claimedOn(context, async () => {
            unheld(await this.fleet(context, name), name, '');
        });
        const id = await hosting(name, this.host.create(claiming, order));
        try {
            const made = await this.host.machines(context);
            return shown(find(made, id));
        } catch (error) {
            throw hostFailed.because(name, error);
        }
    }

    // invariant: a console is read and never acted on, and each line crosses screened: a secret of a shape the program
    // knows reads as its marker, whatever the guest or what ran it wrote.
    async logs(context: Context, input: LogsInput): Promise<Console> {
        const count = lines(input.lines);
        const machine = await this.machine(context, input.machine);
        const written = await hosting(machine.name, this.host.console(context, machine.id, count));
        return { id: machine.id, name: machine.name, lines: written.map((line) => kept(line)) };
    }

    async delete(context: Context, input: NameInput): Promise<Deleted> {
        const machine = await this.machine(context, input.name);
        await hosting(machine.name, this.host.delete(context, machine.id));
        await this.reaching.spell(context).catch(() => undefined);
        return { id: machine.id, name: machine.name };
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

    // value: the machine of that id, else of that exact name, the host holds, the words read first; Go's `find`. This
    // Mac is no machine of the host, so the host is never asked for it.
    async machine(context: Context, raw: string): Promise<Machine> {
        const wanted = called(raw);
        if (computerCalled(wanted)) {
            throw noMachine.of(wanted);
        }
        const fleet = await this.fleet(context, wanted);
        return find(fleet, wanted);
    }

    private async fleet(context: Context, name: string): Promise<readonly Machine[]> {
        try {
            return await this.host.machines(context);
        } catch (error) {
            throw hostFailed.because(name, error);
        }
    }
}
