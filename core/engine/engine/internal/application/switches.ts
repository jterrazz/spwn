import { Key } from '../../../../extension/key.ts';
import type { Plan } from '../../../../kernel/call/meta.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { declare, kept as keeping, open } from '../../../../kernel/record/record.ts';
import type { Book, Carry, Shelf } from '../../../../kernel/record/record.ts';
import { noExtension } from '../../contract/extensions.ts';
import {
    badSwitches,
    declared as declaredMode,
    switchDocument,
    switchesKey,
    unnamed,
} from '../../contract/switches.ts';
import type { Switch, Switched, Turned } from '../../contract/switches.ts';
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
// machine until its owner turns them on there, each marked `opt`; the id of the machine a word names; the book of the
// memory, opened once the memory is; and what the file a machine follows declares, that it follows none when no space
// reads a file.
export type Given = {
    readonly book: () => Book<Switch>;
    readonly creation?: (context: Context, machine: string) => Promise<string>;
    readonly declared: Declared;
    readonly locate: (context: Context, machine: string) => Promise<string>;
    readonly names: readonly string[];
    readonly opted: readonly string[];
};

export class Switches {
    readonly #given: Given;

    constructor(given: Given) {
        this.#given = given;
    }

    // value: whether a switch turns the part of that name: an extension the program listed, never a part of a space.
    holds(name: string): boolean {
        return this.#given.names.includes(name);
    }

    // invariant: what the key `extensions` holds is a document of names, each one of this build, each `on` or `off`;
    // anything else is refused whole, by the first name that is wrong.
    read(wanted: string): ReadonlyMap<string, boolean> {
        if (wanted === '' || wanted === 'null') {
            return new Map();
        }
        let said: unknown;
        try {
            said = JSON.parse(wanted);
        } catch (error) {
            throw badSwitches.because(switchesKey, error);
        }
        if (typeof said !== 'object' || said === null || Array.isArray(said)) {
            throw badSwitches.because(
                switchesKey,
                new TypeError('json: the key holds no document of names'),
            );
        }
        const words = Object.entries(said).map(([name, value]): [string, unknown] => [
            name,
            value ?? '',
        ]);
        if (words.some(([, value]) => typeof value !== 'string')) {
            throw badSwitches.because(
                switchesKey,
                new TypeError('json: a value of the key is no word'),
            );
        }
        const read = new Map<string, boolean>();
        for (const [name, value] of words.toSorted(([a], [b]) => (a < b ? -1 : 1))) {
            if (!this.#given.names.includes(name)) {
                throw badSwitches.of(`${name}: no extension of this build`);
            }
            if (value !== 'on' && value !== 'off') {
                throw badSwitches.of(`${name}: ${String(value)}`);
            }
            read.set(name, value === 'on');
        }
        return read;
    }

    async #declared(
        context: Context,
        machine: string,
    ): Promise<readonly [string, ReadonlyMap<string, boolean>]> {
        const [file, wanted, follows] = await this.#given.declared(context, machine, switchesKey);
        return follows ? [file, this.read(wanted)] : [file, new Map()];
    }

    // invariant: what is on for a machine is read in one order: the line the file the machine follows writes for the
    // extension, which Spwn reads and never writes; then the switch its owner turned in the memory; then the default:
    // on, or off for an extension marked `opt`.
    async turnedOn(context: Context, machine: string, name: string): Promise<boolean> {
        const [, declared] = await this.#declared(context, machine);
        const said = declared.get(name);
        if (said !== undefined) {
            return said;
        }
        const [switched, found] = await this.#given
            .book()
            .get(context, kept(await this.#creation(context, machine), name));
        return found && switched !== undefined ? switched.on : !this.#given.opted.includes(name);
    }

    // invariant: an extension turns its own switch through the owner's one write; a file that names it answers its name.
    async own(context: Context, machine: string, name: string, on: boolean): Promise<string> {
        const [file] = await this.#write(context, machine, name, on);
        return file;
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
            const [file, declared] = await this.#declared(context, machine);
            if (declared.has(input.extension)) {
                throw declaredMode.of(`${file}: ${input.extension}: ${word(on)}`);
            }
            const writes = [`the switch of ${input.extension} on ${machine}: ${word(on)}`];
            if ((await this.turnedOn(context, machine, input.extension)) === on) {
                return {
                    steps: [`${input.extension} is already ${word(on)} on ${machine}`],
                    writes,
                };
            }
            const steps = on
                ? [`its pages, calls, jobs and checks come back on ${machine}`]
                : [
                      `its pages, calls, jobs and checks stop on ${machine}, and on no other machine`,
                      'it lets go of what it keeps alive there; nothing it holds is deleted',
                  ];
            return { steps, writes };
        };
    }

    // invariant: the one write of a switch: the file the machine follows, when it names the extension, is answered by
    // its name and nothing is written.
    async #write(
        context: Context,
        machine: string,
        name: string,
        on: boolean,
    ): Promise<readonly [file: string, written: boolean]> {
        const [file, declared] = await this.#declared(context, machine);
        if (declared.has(name)) {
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
    // machine that follows the file is switched by reading it, so what is wrong under the key is refused at the plan.
    key(): Key {
        return new Key({
            name: switchesKey,
            plan: async (_context, _machine, wanted) => {
                this.read(wanted);
                return await Promise.resolve([]);
            },
        });
    }
}
