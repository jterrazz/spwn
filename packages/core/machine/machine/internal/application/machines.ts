import { readingWithin, recordTarget } from '../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import { from, silent } from '../../../../kernel/failure/mode.ts';
import { kept } from '../../../../kernel/secret/screen.ts';
import type {
    Cleaned,
    Console,
    Deleted,
    Detail,
    Fleet,
    Page,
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
import { cleanup, create, restart, start as startCall, stop } from '../../contract/machines.ts';
import { hostFailed, noMachine, resizeRunning } from '../../contract/modes.ts';
import { acted } from '../domain/acted.ts';
import { clean, disk, find, lines, room, start } from '../domain/machine.ts';
import type { Cleanup, Machine, Order } from '../domain/machine.ts';
import { runs, whole } from '../domain/made.ts';
import { called, computerCalled, named, unheld } from '../domain/name.ts';
import type { Host, Running, Sized } from './gateway/host.ts';
import { askedOf } from './known.ts';
import { gone } from './leaving.ts';
import { leftoverOf } from './leftover.ts';
import { measured } from './measured.ts';
import { Names, renamed } from './names.ts';
import { unreachable } from './reaching.ts';
import type { Reaching } from './reaching.ts';
import { booted, ended, restarted, unsaid } from './running.ts';
import type { Said } from './running.ts';
import { asking, changes, hosting, ordered, resizeFailure, shown, sized, sizes } from './shown.ts';
import type { Editing } from './shown.ts';
import type { Keep } from './unkept.ts';
import { listed } from './unplaced.ts';
import type { Unplaced } from './unplaced.ts';

export class Machines {
    readonly host: Host;
    // invariant: the pages are handed in when the program is composed, and answered as they came, none known by name.
    readonly pages: readonly Page[];
    // value: the folders of a home no machine shares, nor one above them.
    readonly unshared: readonly string[];
    readonly keep: Keep | undefined;
    // value: how the owner's ssh reaches a machine; none pinned on a host whose machines Spwn did not make.
    readonly reaching: Reaching;
    readonly #said: Said;
    readonly #unplaced: Unplaced;
    readonly #names = new Names();

    constructor(given: {
        readonly host: Host;
        readonly keep?: Keep;
        readonly pages: readonly Page[];
        readonly reaching?: Reaching;
        readonly said?: Said;
        readonly unplaced?: undefined | Unplaced;
        readonly unshared: readonly string[];
    }) {
        this.host = given.host;
        this.keep = given.keep;
        this.pages = given.pages;
        this.reaching = given.reaching ?? unreachable;
        this.#said = given.said ?? unsaid;
        this.#unplaced = given.unplaced ?? (() => undefined);
        this.unshared = given.unshared;
    }

    // invariant: missing measurements leave a machine visible.
    async read(context: Context, input: NameInput): Promise<Detail> {
        const machine = await this.machine(context, input.name);
        const { id, name, state } = machine;
        const asked = await askedOf(context, this.host, machine);
        const leftover = await leftoverOf(this.host, context, machine);
        const { cpus, memory } = await this.host.sized(context, id).catch((): Sized => ({}));
        return {
            id,
            name,
            state,
            ...(cpus === undefined ? {} : { cpus }),
            ...(memory === undefined ? {} : { memory }),
            ...leftover,
            ...asked,
            pages: this.pages.map(ordered),
        };
    }

    readonly run: Running = async (context, name, command, input) => {
        const machine = await this.machine(context, name, true);
        runs(machine);
        try {
            const { id, system } = machine;
            return await this.host.run(context, id, command, { input, system });
        } catch (error) {
            const reading = readingWithin(context) !== undefined;
            throw reading && from(error).mode === silent
                ? error
                : hostFailed.because(machine.name, error);
        }
    };

    async list(context: Context, _input: FleetInput): Promise<Fleet> {
        return await listed(this.host, this.#unplaced, context, this.known(context, ''));
    }

    async edit(context: Context, input: EditInput): Promise<Shown> {
        return await this.#names.one(async () => await this.edited(context, input));
    }

    // invariant: a machine is resized only stopped, and its disk only grows; a rename changes its name alone, never its
    // id, so it is given running or stopped, under a name no other machine holds, their case aside. Everything asked is
    // read before the host is asked anything, so a size or a name that does not read changes nothing.
    async editing(context: Context, input: EditInput): Promise<Editing> {
        const fleet = await this.known(context, input.machine);
        const machine = acted(fleet, called(input.machine));
        changes(machine.name, input);
        whole(machine);
        const wanted = sized(input.cpus, input.memory, input.disk);
        const name = input.name === '' ? machine.name : named(input.name);
        unheld(fleet, name, machine.id);
        const size = {
            ...wanted,
            disk: disk(machine.name, machine.system ?? '', machine.disk ?? 0, wanted.disk),
        };
        const resizes = sizes(size) || input.name === '';
        if (resizes && machine.state === 'running') {
            throw resizeRunning.of(machine.name);
        }
        return { machine, name, resizes, size };
    }

    private async edited(context: Context, input: EditInput): Promise<Shown> {
        const { machine, name, resizes, size } = await this.editing(context, input);
        let edited = machine;
        if (resizes) {
            try {
                await this.host.resize(context, machine.id, size);
            } catch (error) {
                throw resizeFailure(machine.name, error);
            }
            edited = size.disk === 0 ? edited : { ...edited, disk: size.disk };
        }
        if (name !== machine.name) {
            await renamed(context, this.host, { machine, name, resizes });
            edited = { ...edited, name };
        }
        return shown(edited);
    }

    // invariant: a restart is a stop by the machine's own shutdown, then a start, with the start's rule of room; a
    // machine that does not run is only started. Its owner asks it to run, and that word stands through the stop, so a
    // restart cut between the two leaves a machine kept running to be started again.
    async restart(context: Context, input: MachineInput): Promise<Shown> {
        const machine = await this.target(context, restart.name, input.machine);
        if (machine.state === 'running') {
            await this.#said(context, machine.id, 'running');
        }
        const again = async (): Promise<Shown> => await this.start(context, { name: machine.id });
        return await restarted(context, this.host, machine, again);
    }

    // invariant: a cleanup deletes the stopped throwaways alone, in the order of their names, until the host refuses one.
    async cleanup(context: Context, input: CleanupInput): Promise<Cleaned> {
        const [, selected] = await this.cleaning(context, input);
        return await measured(context, this.host, selected);
    }

    // value: the fleet a cleanup reads, and what it chooses of it: the throwaways that run are named and stay, and a
    // machine named that is kept refuses the whole cleanup before anything is deleted.
    async cleaning(
        context: Context,
        input: CleanupInput,
    ): Promise<readonly [fleet: readonly Machine[], chosen: Cleanup]> {
        const only =
            input.machine === ''
                ? undefined
                : await this.target(context, cleanup.name, input.machine);
        const fleet = await this.known(context, '');
        return [fleet, clean(fleet, only === undefined ? [] : [only.id])];
    }

    async starting(context: Context, input: NameInput): Promise<Machine> {
        const wanted = called(input.name);
        const fleet = await hosting(wanted, this.host.machines(context));
        const machine = acted(fleet, wanted);
        recordTarget(context, startCall.name, machine.name);
        const started = start(machine);
        room(fleet, machine, (id) => this.host.moves?.has(id) === true);
        return started;
    }

    // invariant: a start says its owner asks the machine to run, once nothing refuses it and before it boots.
    async start(context: Context, input: NameInput): Promise<Shown> {
        const started = await this.starting(context, input);
        await this.#said(context, started.id, 'running');
        const note = await booted(context, this.host, started, this.keep);
        const answer = shown({ id: started.id, name: started.name, state: started.state });
        const notes = [this.host.told?.(started.id), note].filter((one) => one !== undefined);
        return notes.length === 0 ? answer : { ...answer, note: notes.join(' ') };
    }

    // invariant: a stop says its owner asks the machine to be stopped before anything stops, whatever the stop does; a
    // machine not made yet is refused, never said stopped.
    async stop(context: Context, name: string): Promise<boolean> {
        const machine = await this.machine(context, name);
        whole(machine);
        await this.#said(context, machine.id, 'stopped');
        return await ended(context, this.host, machine);
    }

    // value: the call `machines.stop`: the machine stopped, or left as it is when it does not run.
    async halt(context: Context, input: MachineInput): Promise<Shown> {
        const machine = await this.target(context, stop.name, input.machine);
        await this.stop(context, machine.id);
        return shown({ id: machine.id, name: machine.name, state: 'stopped' });
    }

    // invariant: preview and creation check the same inputs. Only the claim reserves a name.
    async order(context: Context, input: CreateInput): Promise<Order> {
        return await asking(input, this.unshared, async (name) => await this.known(context, name));
    }

    async create(context: Context, input: CreateInput): Promise<Shown> {
        const order = await this.order(context, input);
        const { name } = order;
        recordTarget(context, create.name, name);
        const claiming = this.#names.claimedOn(context, async () => {
            unheld(await this.known(context, name), name, '');
        });
        const id = await hosting(name, this.host.create(claiming, order));
        try {
            const made = await this.host.machines(context);
            const created = find(made, id);
            const note = await this.host.noted?.(context, order.image);
            return { ...shown(created), ...(note === undefined ? {} : { note }) };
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
        return await gone(this, context, input);
    }

    // invariant: each read completes before the next host tick. A failed read ends the watch at that tick.
    async watch(context: Context, answer: () => Promise<boolean>): Promise<void> {
        try {
            const since = this.host.watchSignal?.();
            await answer();
            await this.host.watch(context, answer, since);
        } catch (error) {
            const failure = held(error);
            throw failure?.mode === hostFailed ? failure : hostFailed.because('', error);
        }
    }

    // value: the machine of that id, else of that exact name, the host holds, the words read first; Go's `find`. This
    // Mac is no machine of the host, so the host is never asked for it; a build guest is none either, but to `guests`,
    // the engine's own steps that reach it, a build's bake among them, never an act the owner names.
    async machine(context: Context, raw: string, guests = false): Promise<Machine> {
        const wanted = called(raw);
        if (computerCalled(wanted)) {
            throw noMachine.of(wanted);
        }
        const fleet = await this.known(context, wanted);
        return guests ? find(fleet, wanted) : acted(fleet, wanted);
    }

    private async target(context: Context, call: string, name: string): Promise<Machine> {
        const machine = await this.machine(context, name);
        recordTarget(context, call, machine.name);
        return machine;
    }

    async known(context: Context, name: string): Promise<readonly Machine[]> {
        try {
            return await this.host.machines(context);
        } catch (error) {
            throw hostFailed.because(name, error);
        }
    }
}
