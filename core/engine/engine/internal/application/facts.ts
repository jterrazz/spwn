import type { Facts, Role } from '../../../../extension/machine.ts';
import { thisMac } from '../../../../extension/machine.ts';
import type { Ran } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { declare, open, refillable } from '../../../../kernel/record/record.ts';
import type { Book, Shelf } from '../../../../kernel/record/record.ts';
import { factsDocument } from '../../contract/facts.ts';

// value: the store of what each machine said it is, one row per machine, rewritten at each read; a reset may drop it,
// and it is read again.
export const store = declare('engine.facts', refillable, factsDocument);

// invariant: the one command a machine is asked what it is with, through the door every command takes: the kernel and
// the architecture, then what the distribution says of itself, then what a Mac says of its version; a part a machine
// cannot answer says nothing, and the command still answers.
export const asked = [
    'sh',
    '-c',
    'uname -s; uname -m; cat /etc/os-release 2>/dev/null; sw_vers 2>/dev/null; true',
] as const;

function unquoted(value: string): string {
    const trimmed = value.trim();
    return /^(["']).*\1$/u.test(trimmed) ? trimmed.slice(1, -1) : trimmed;
}

// invariant: the facts are read from the answer alone, by a pure reading: the first line is the kernel, Darwin said
// `macos` and any other lowercased; the second is the architecture; a line `KEY=value` of the distribution gives its
// ID, ID_LIKE and VERSION_ID; a Mac's `ProductVersion` gives its version and makes it the distribution `macos`. A system
// the answer does not say is the one the record holds.
export function factsOf(role: Role, answer: string, recorded: string): Facts {
    const lines = answer.split('\n').map((line) => line.trim());
    const kernel = (lines[0] ?? '').toLowerCase();
    const said = new Map<string, string>();
    for (const line of lines.slice(2)) {
        const pair = /^(?<key>[A-Za-z_]+)\s*[=:]\s*(?<value>.*)$/u.exec(line)?.groups;
        if (pair?.key !== undefined && pair.value !== undefined && !said.has(pair.key)) {
            said.set(pair.key, unquoted(pair.value));
        }
    }
    const system = kernel === 'darwin' ? 'macos' : /^[a-z][a-z0-9-]*$/u.test(kernel) ? kernel : recorded;
    const mac = system === 'macos';
    const word = (value: string | undefined): string =>
        /^[a-z][a-z0-9-]*$/u.test((value ?? '').toLowerCase()) ? (value ?? '').toLowerCase() : '';
    return {
        arch: /^[\w-]+$/u.test(lines[1] ?? '') ? (lines[1] ?? '') : '',
        distro: mac ? 'macos' : word(said.get('ID')),
        like: mac
            ? []
            : (said.get('ID_LIKE') ?? '')
                  .split(/\s+/u)
                  .map((one) => word(one))
                  .filter((one) => one !== ''),
        role,
        system,
        version: (mac ? said.get('ProductVersion') : said.get('VERSION_ID')) ?? '',
    };
}

// value: what the facts of a machine are read with: a command run on it, the system its record holds (empty where it
// holds none), and the memory's shelf, opened once the memory is.
export type Reading = {
    readonly run: (context: Context, machine: string, command: readonly string[]) => Promise<Ran>;
    readonly recorded: (context: Context, machine: string) => Promise<string>;
    readonly shelf: () => Shelf;
};

// value: one row of the store, as the memory reads it back.
type Kept = {
    readonly arch: string;
    readonly distro: string;
    readonly like: readonly string[];
    readonly role: string;
    readonly system: string;
    readonly version: string;
};

function roleOf(machine: string): Role {
    return machine === thisMac ? 'host' : 'guest';
}

// invariant: a machine is asked what it is once while the engine runs, and again after it was seen stopped: once per
// start of the machine. What it said is kept in the memory, so a machine that cannot answer now, a stopped one among
// them, keeps what it said last; one never read says its role and the system its record holds, This Mac `macos`.
export class Known {
    readonly #reading: Reading;
    readonly #asked = new Map<string, Promise<Facts>>();
    readonly #said = new Map<string, Facts>();

    constructor(reading: Reading) {
        this.#reading = reading;
    }

    #book(): Book<Kept> | undefined {
        try {
            return open(store, factsDocument, this.#reading.shelf());
        } catch {
            return undefined;
        }
    }

    async #recorded(context: Context, machine: string): Promise<string> {
        if (machine === thisMac) {
            return 'macos';
        }
        return await this.#reading.recorded(context, machine).catch(() => '');
    }

    async #kept(context: Context, machine: string): Promise<Facts> {
        const [row, found] = await (this.#book()?.get(context, machine) ??
            Promise.resolve([undefined, false] as const)).catch(() => [undefined, false] as const);
        if (found && row !== undefined) {
            return {
                arch: row.arch,
                distro: row.distro,
                like: row.like,
                role: roleOf(machine),
                system: row.system,
                version: row.version,
            };
        }
        return factsOf(roleOf(machine), '', await this.#recorded(context, machine));
    }

    async #read(context: Context, machine: string): Promise<Facts> {
        let ran: Ran;
        try {
            ran = await this.#reading.run(context, machine, asked);
        } catch {
            this.#asked.delete(machine);
            return await this.#kept(context, machine);
        }
        const facts = factsOf(roleOf(machine), ran.output, await this.#recorded(context, machine));
        if (facts.system === '') {
            this.#asked.delete(machine);
            return await this.#kept(context, machine);
        }
        this.#said.set(machine, facts);
        const document = new TextEncoder().encode(
            JSON.stringify({ kind: factsDocument.kind, ...facts }),
        );
        await this.#book()
            ?.put(context, machine, document)
            .catch(() => undefined);
        return facts;
    }

    // invariant: what a machine is, read at its first asking since it last started and answered from then on.
    async of(context: Context, machine: string): Promise<Facts> {
        let reading = this.#asked.get(machine);
        if (reading === undefined) {
            reading = this.#read(context, machine);
            this.#asked.set(machine, reading);
        }
        return await reading;
    }

    // invariant: a machine seen stopped is asked again at its next asking, which follows its next start; what it said
    // stays kept meanwhile.
    stopped(machine: string): void {
        this.#asked.delete(machine);
    }

    // invariant: what a machine said while the engine runs, never asking it: a part that adapts nothing is handed this,
    // and its role alone where the machine was not read.
    held(machine: string): Facts {
        return this.#said.get(machine) ?? factsOf(roleOf(machine), '', '');
    }
}
