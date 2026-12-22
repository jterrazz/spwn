import { leavesUnread } from '../../../../extension/filed.ts';
import { Key } from '../../../../extension/key.ts';
import type { Plan } from '../../../../kernel/call/meta.ts';
import { isWithheld } from '../../../../kernel/confirmation/confirmation.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { from as failure } from '../../../../kernel/failure/mode.ts';
import { damaged, declare, kept as keeping, open } from '../../../../kernel/record/record.ts';
import type { Book, Carry, Shelf } from '../../../../kernel/record/record.ts';
import { noExtension } from '../../contract/extensions.ts';
import {
    declared as declaredMode,
    switchDocument,
    switchesKey,
    unnamed,
} from '../../contract/switches.ts';
import type { Switch, Switched, Turned } from '../../contract/switches.ts';
import { entriesOf, noEntry, refusalOf, unreadOf } from './entries.ts';
import type { Entries } from './entries.ts';
import { store as factsStore } from './facts.ts';

// value: the store of the switches, one row per machine and extension turned by its owner; a machine and an
// extension with no row is on. Only the owner can turn one again, so a reset never reaches it.
export const store = declare('extensions.switches', keeping, switchDocument, (key) =>
    key.slice(0, Math.max(0, key.indexOf('/'))),
);

// value: the stores of what the engine keeps by machine for the extensions: the switches, and what each machine says it
// is, which the extensions' adapters resolve on.
export const extensionStores = [store, factsStore];

// value: what the file a machine follows declares under one key, as the space that owns the file reads it: the file's
// name and the document under the key, empty when the file says nothing there; follows is false for a machine that
// follows no file.
export type Declared = (
    context: Context,
    machine: string,
    key: string,
) => Promise<readonly [file: string, wanted: string, follows: boolean]>;

export function openSwitches(shelf: Shelf): Book<Switch> {
    return open(store, switchDocument, shelf);
}

function kept(machine: string, name: string): string {
    return `${machine}/${name}`;
}

// invariant: a machine renamed takes the switches its owner turned on it: a row keyed under the old name moves to the
// same extension under the new one, and the rows of every other machine stay as they are.
export const carried: Carry = (from, to) => ({
    row: (key, document) => {
        const prefix = `${from}/`;
        return key.startsWith(prefix)
            ? [kept(to, key.slice(prefix.length)), document, true]
            : [key, document, false];
    },
    store: store.name,
});

function word(on: boolean): string {
    return on ? 'on' : 'off';
}

// value: what the switches are handed: the extensions the program listed, none known here by name; the ones off for a
// machine until its owner turns them on there, each marked `opt`; the ones that let something go as they turn off
// (`leaves`); the id of the machine a word names; the book of the
// memory, opened once the memory is; and what the file a machine follows declares, that it follows none when no space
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

// value: whether an extension is on, and what decided it: the line of the followed file, its owner's switch, or the
// default.
export type Decided = { readonly from: 'default' | 'file' | 'switch'; readonly on: boolean };

export class Switches {
    readonly #given: Given;

    constructor(given: Given) {
        this.#given = given;
    }

    // value: whether a switch turns the part of that name: an extension the program listed, never a part of a space.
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

    // invariant: one order: the followed file's line, which Spwn never writes; the switch its owner turned; then the
    // default, on, or off for an extension marked `opt`.
    async turnedOn(context: Context, machine: string, name: string): Promise<boolean> {
        const { on } = await this.decided(context, machine, name);
        return on;
    }

    // value: whether an extension is on for a machine, and which of the three decided it.
    async decided(context: Context, machine: string, name: string): Promise<Decided> {
        const [, said] = await this.#line(context, machine, name);
        return said === undefined
            ? await this.#switched(context, machine, name)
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

    // value: the switch the memory holds for an extension on a machine, or its default where no owner turned one.
    async #switched(context: Context, machine: string, name: string): Promise<Decided> {
        const [switched, found] = await this.#given
            .book()
            .get(context, kept(await this.#creation(context, machine), name));
        return found && switched !== undefined
            ? { from: 'switch', on: switched.on }
            : { from: 'default', on: !this.#given.opted.includes(name) };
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
    turn(on: boolean): (context: Context, input: Turned) => Promise<Switched> {
        return async (context, input) => {
            const machine = await this.#aimed(context, input);
            const [file, written] = await this.#write(context, machine, input.extension, on);
            if (!written) {
                throw declaredMode.of(`${file}: ${input.extension}: ${word(on)}`);
            }
            return { extension: input.extension, machine, on };
        };
    }

    // value: the machine a switch is asked for, by its id, or the refusal of an extension or a machine not named.
    async #aimed(context: Context, input: Turned): Promise<string> {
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
    foretold(on: boolean): (context: Context, input: Turned) => Promise<Plan> {
        return async (context, input) => {
            const machine = await this.#aimed(context, input);
            const [file, line] = await this.#line(context, machine, input.extension);
            if (line !== undefined) {
                throw declaredMode.of(`${file}: ${input.extension}: ${word(on)}`);
            }
            const writes = [`the switch of ${input.extension} on ${machine}: ${word(on)}`];
            const now = await this.#standing(context, machine, input.extension);
            if (now === on) {
                const again =
                    !on && this.#given.leaves?.includes(input.extension) === true
                        ? ['it is asked again to let go of anything it still keeps alive there']
                        : [];
                return {
                    steps: [`${input.extension} is already ${word(on)} on ${machine}`, ...again],
                    writes,
                };
            }
            const unread =
                now === undefined
                    ? [
                          `the switch of ${input.extension} on ${machine} could not be read: it is written again, ${word(on)}`,
                      ]
                    : [];
            const steps = on
                ? [`its pages, calls, jobs and checks come back on ${machine}`]
                : [
                      `its pages, calls, jobs and checks stop on ${machine}, and on no other machine`,
                      'it lets go of what it keeps alive there; nothing it holds is deleted',
                  ];
            return { steps: [...unread, ...steps], writes };
        };
    }

    // value: the switch as the memory holds it, none when its row cannot be read, which turning it writes over.
    async #standing(context: Context, machine: string, name: string): Promise<boolean | undefined> {
        try {
            const { on } = await this.#switched(context, machine, name);
            return on;
        } catch (error) {
            if (failure(error).mode.code === damaged.code) {
                return undefined;
            }
            throw error;
        }
    }

    // invariant: the one write of a switch: the file the machine follows, when it names the extension, is answered by
    // its name and nothing is written.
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
        const document = new TextEncoder().encode(
            JSON.stringify({ kind: switchDocument.kind, on }),
        );
        await this.#given
            .book()
            .put(context, kept(await this.#creation(context, machine), name), document);
        return ['', true];
    }

    // invariant: a switch is kept under its machine's creation (plan amendment 206), or its word with none handed.
    async #creation(context: Context, machine: string): Promise<string> {
        return (await this.#given.creation?.(context, machine)) ?? machine;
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
