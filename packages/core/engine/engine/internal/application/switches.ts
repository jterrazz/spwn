import { leavesUnread } from '../../../../extension/filed.ts';
import { Key } from '../../../../extension/key.ts';
import type { Plan } from '../../../../kernel/call/meta.ts';
import { isWithheld } from '../../../../kernel/confirmation/confirmation.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { marked, unchanged } from '../../../../kernel/confirmation/known.ts';
import { shownOf } from '../../../../kernel/confirmation/shown.ts';
import { from as failure } from '../../../../kernel/failure/mode.ts';
import { damaged } from '../../../../kernel/record/record.ts';
import type { Book } from '../../../../kernel/record/record.ts';
import { noExtension } from '../../contract/extensions.ts';
import { declared as declaredMode, switchesKey, unnamed } from '../../contract/switches.ts';
import type { Switch, Turned } from '../../contract/switches.ts';
import { Chosen, word } from './chosen.ts';
import type { Decided, Supposed } from './chosen.ts';
import { entriesOf, noEntry, refusalOf, unreadOf } from './entries.ts';
import type { Entries } from './entries.ts';
import { removalOf, turningOf } from './foretold.ts';
import type { Turning } from './foretold.ts';

// value: what the file a machine follows declares under one key, as the machinery that owns the file reads it: the file's
// name and the document under the key, empty when the file says nothing there; follows is false for a machine that
// follows no file.
export type Declared = (
    context: Context,
    machine: string,
    key: string,
) => Promise<readonly [file: string, wanted: string, follows: boolean]>;

// value: what the switches are handed: the extensions the program listed, none known here by name; the ones off for a
// machine until its owner turns them on there, each marked `opt`; the ones that let something go as they turn off
// (`leaves`); the id of the machine a word names; the book of the
// memory, opened once the memory is; and what the file a machine follows declares, that it follows none when no machinery
// reads a file.
export type Given = {
    readonly book: () => Book<Switch>;
    readonly creation?: (context: Context, machine: string) => Promise<string>;
    readonly declared: Declared;
    readonly leaves?: readonly string[];
    readonly locate: (context: Context, machine: string) => Promise<string>;
    readonly names: readonly string[];
    readonly opted: readonly string[];
};

// value: a turn of one machine: the extension and the machine, by any word that names it; and what it answers.
export type Aimed = Pick<Turned, 'extension' | 'machine'>;
type One = { readonly extension: string; readonly machine: string; readonly on: boolean };

export class Switches {
    readonly #given: Given;
    // value: what its owner chose, at each level, as the memory keeps it.
    readonly chosen: Chosen;

    constructor(given: Given) {
        this.#given = given;
        this.chosen = new Chosen(given);
    }

    // value: whether a switch turns the part of that name: an extension the program listed, never a part of the core.
    holds(name: string): boolean {
        return this.#given.names.includes(name);
    }

    // value: the file a machine follows, and what it says of the extensions, line by line.
    async declared(
        context: Context,
        machine: string,
    ): Promise<readonly [file: string, entries: Entries]> {
        const [file, wanted, follows] = await this.#given.declared(context, machine, switchesKey);
        return [file, follows ? entriesOf(wanted, this.#given.names) : noEntry];
    }

    // value: the line of one extension in the file a machine follows, none where the file does not name it; a line
    // that is no switch refuses here, and nowhere else.
    async #line(
        context: Context,
        machine: string,
        name: string,
    ): Promise<readonly [file: string, on: boolean | undefined]> {
        const [file, { said, whole }] = await this.declared(context, machine);
        const on = whole ?? said.get(name);
        if (on !== undefined && typeof on !== 'boolean') {
            throw on;
        }
        return [file, on];
    }

    // invariant: one order: the followed file's line, what its owner chose (`Chosen`), then the default.
    async turnedOn(context: Context, machine: string, name: string): Promise<boolean> {
        const { on } = await this.decided(context, machine, name);
        return on;
    }

    // value: whether an extension is on for a machine, and what decided it, `as` read as
    // if it was chosen.
    async decided(
        context: Context,
        machine: string,
        name: string,
        as?: Supposed,
    ): Promise<Decided> {
        const [, said] = await this.#line(context, machine, name);
        return said === undefined
            ? await this.chosen.decided(context, machine, name, as)
            : { from: 'file', on: said };
    }

    // value: the file a machine follows, by its name, and each line of it that names no extension of this build; empty
    // when it follows none or when the file could not be opened, which each extension then says.
    async followed(context: Context, machine: string): Promise<readonly [string, string[]]> {
        try {
            const [file, entries] = await this.declared(context, machine);
            return [file, unreadOf(entries)];
        } catch {
            return ['', []];
        }
    }

    // invariant: an extension turns its own switch through the owner's one write; a file that names it answers its name.
    async own(context: Context, machine: string, name: string, on: boolean): Promise<string> {
        const [file] = await this.#write(context, machine, name, on);
        return file;
    }

    // value: the file the machine follows when it names the extension, which then decides; none otherwise.
    async fileNaming(context: Context, machine: string, name: string): Promise<string> {
        const [file, line] = await this.#line(context, machine, name);
        return line === undefined ? '' : file;
    }

    // invariant: a switch writes one row of the memory and nothing else: what the extension holds on the machine, its
    // histories and its files, is never reached. The row is keyed by the machine's id, whatever word named it. A switch
    // of an extension the file the machine follows names is refused with the line to write there, since the file wins,
    // and nothing is written; any other is written as for a machine that follows no file.
    turn(on: boolean): (context: Context, input: Aimed) => Promise<One> {
        return async (context, input) => {
            const machine = await this.#aimed(context, input);
            await this.#asShown(context, machine, input.extension, word(on));
            const [file, written] = await this.#write(context, machine, input.extension, on);
            if (!written) {
                throw declaredMode.of(`${file}: ${input.extension}: ${word(on)}`);
            }
            return { extension: input.extension, machine, on };
        };
    }

    // value: the machine a switch is asked for, by its id, or the refusal of an extension or a machine not named.
    async #aimed(context: Context, input: Aimed): Promise<string> {
        if (!this.#given.names.includes(input.extension)) {
            throw noExtension.of(input.extension);
        }
        if (input.machine === '') {
            throw unnamed.of('');
        }
        return await this.#given.locate(context, input.machine);
    }

    // invariant: the plan of a switch reads what the switch would read and writes nothing: it is refused where the
    // switch would be, and says the one machine reached, what stops or comes back there, or that nothing would change.
    foretold(on: boolean): (context: Context, input: Aimed) => Promise<Plan> {
        return async (context, input) => {
            const machine = await this.#aimed(context, input);
            const [file, line] = await this.#line(context, machine, input.extension);
            if (line !== undefined) {
                throw declaredMode.of(`${file}: ${input.extension}: ${word(on)}`);
            }
            const writes = [`the switch of ${input.extension} on ${machine}: ${word(on)}`];
            return {
                seen: await this.#markOf(context, machine, input.extension, word(on)),
                steps: turningOf(await this.#turning(context, machine, input.extension, on)),
                writes,
            };
        };
    }

    // value: a turn of an extension on a machine that no file decides, as it is foretold.
    async #turning(context: Context, machine: string, name: string, on: boolean): Promise<Turning> {
        const lets = this.#given.leaves?.includes(name) === true;
        return { lets, machine, name, now: await this.#standing(context, machine, name), on };
    }

    // value: what turning an extension off on a machine would do, as its plan says it; where the file decides it, the
    // line to write there, since no switch reaches it.
    async offWould(context: Context, machine: string, name: string): Promise<readonly string[]> {
        const [file, line] = await this.#line(context, machine, name);
        return line === undefined
            ? turningOf(await this.#turning(context, machine, name, false))
            : [`${file} decides it: write \`${name}: off\` there under \`extensions:\``];
    }

    // invariant: the choice of one machine removed is one row deleted, and what stands beneath it decides again; where
    // the file names the extension, the file still does, and the answer says so.
    async unset(context: Context, input: Aimed): Promise<Decided & One> {
        const { extension } = input;
        const machine = await this.#aimed(context, input);
        await this.#line(context, machine, extension);
        await this.#asShown(context, machine, extension, 'unset');
        await this.chosen.keep(context, 'switch', { machine, name: extension });
        const { from, on } = await this.decided(context, machine, extension);
        return { extension, machine, on, from };
    }

    // invariant: the plan of a removal is refused where the removal would be, and writes nothing.
    async unsetWould(context: Context, input: Aimed): Promise<Plan> {
        const { extension } = input;
        const machine = await this.#aimed(context, input);
        const [, line] = await this.#line(context, machine, extension);
        const turning = await this.#turning(context, machine, extension, false);
        const beneath = await this.chosen.beneath(context, machine, extension);
        const next: Decided = line === undefined ? beneath : { from: 'file', on: line };
        const own = await this.turnedHere(context, machine, extension);
        return {
            seen: await this.#markOf(context, machine, extension, 'unset'),
            steps: removalOf(line === undefined ? turning : { ...turning, now: line }, next, own),
            writes: own ? [`the choice of ${extension} made for ${machine}: removed`] : [],
        };
    }

    // value: the mark of an extension on a machine as it stands: the machine by its creation, the file's line, its own
    // choice, what it is with that choice and without it, and the act asked, so a yes to one never fits another.
    async #markOf(context: Context, machine: string, name: string, act: string): Promise<string> {
        const made = (await this.#given.creation?.(context, machine)) ?? machine;
        const [, line] = await this.#line(context, machine, name);
        const beneath = await this.chosen.beneath(context, machine, name);
        const own = await this.turnedHere(context, machine, name);
        const now = await this.#standing(context, machine, name);
        return marked([act, made, name, beneath.from, ...[beneath.on, line, own, now].map(String)]);
    }

    // invariant: a yes given to a plan turns the extension the plan was read of: one turned, or decided otherwise, since
    // is asked again and nothing is written. An ask that shows no mark reads nothing more.
    async #asShown(context: Context, machine: string, name: string, act: string): Promise<void> {
        if (shownOf(context) !== '') {
            const now = await this.#markOf(context, machine, name, act);
            unchanged(context, `${name} on ${machine}`, now);
        }
    }

    // value: whether a choice was made for that one machine; one that cannot be read was.
    async turnedHere(context: Context, machine: string, name: string): Promise<boolean> {
        try {
            return (await this.chosen.at(context, 'switch', machine, name)) !== undefined;
        } catch (error) {
            if (failure(error).mode.code === damaged.code) {
                return true;
            }
            throw error;
        }
    }

    // value: the switch as the memory holds it, none when its row cannot be read, which turning it writes over.
    async #standing(context: Context, machine: string, name: string): Promise<boolean | undefined> {
        try {
            const { on } = await this.chosen.decided(context, machine, name);
            return on;
        } catch (error) {
            if (failure(error).mode.code === damaged.code) {
                return undefined;
            }
            throw error;
        }
    }

    // invariant: the one write of a switch: the file the machine follows, when it names the extension, is answered by
    // its name and nothing is written. One turned on where it stood off, by whatever decided it, ends the yes given
    // before that off.
    async #write(
        context: Context,
        machine: string,
        name: string,
        on: boolean,
    ): Promise<readonly [file: string, written: boolean]> {
        const [file, line] = await this.#line(context, machine, name);
        if (line !== undefined) {
            return [file, false];
        }
        if ((await this.#standing(context, machine, name)) === false) {
            await this.chosen.approve(context, { machine, name }, false);
        }
        await this.chosen.keep(context, 'switch', { machine, name }, on);
        return ['', true];
    }

    // invariant: the key `extensions` is planned like every key of a file, and its plan runs nothing on the machine: a
    // machine that follows the file is switched by reading it. A line that cannot be read is refused at the plan and at
    // the apply of a person, who is there to correct it. A run nobody watches, as the night's, and a listing leave the
    // line unread, as the engine that runs does, and read every other key: its need alone says it (`linesCheck`).
    key(): Key {
        return new Key({
            name: switchesKey,
            prepare: async (context, _machine, wanted) => {
                const refused = refusalOf(entriesOf(wanted, this.#given.names));
                if (refused !== undefined && !isWithheld(context) && !leavesUnread(context)) {
                    throw refused;
                }
                return await Promise.resolve({ removes: [], steps: [] });
            },
        });
    }
}
