import { thisMac } from '../../../../extension/machine.ts';
import type { Ran, Role, Traits } from '../../../../extension/machine.ts';
import { asReading, readingTime } from '../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { declare, open, refillable } from '../../../../kernel/record/record.ts';
import type { Book, Shelf } from '../../../../kernel/record/record.ts';
import { factsDocument } from '../../contract/facts.ts';

// value: the store of what each machine said it is, one row per machine, rewritten at each read; a reset may drop it,
// and it is read again.
export const store = declare('engine.facts', refillable, factsDocument, (key) => key);

// invariant: the one command a guest is asked what it is with, through the door every command takes: the kernel and
// the architecture, then what the distribution says of itself, then what a Mac says of its version; a part a machine
// cannot answer says nothing, and the command still answers.
export const asked = [
    'sh',
    '-c',
    'uname -s; uname -m; cat /etc/os-release 2>/dev/null; sw_vers 2>/dev/null; true',
] as const;

// invariant: This Mac is asked by three reads of its pinned list, each its argv alone and no shell: its kernel, its
// architecture and its version, the lines of the one answer in that order.
export const askedOfAMac = [
    ['uname', '-s'],
    ['uname', '-m'],
    ['sw_vers', '-productVersion'],
] as const;

// value: a word of the answer, lowercased, when it is lowercase words; empty when it is not one.
function word(value: string | undefined): string {
    const lowered = (value ?? '').toLowerCase();
    return /^[a-z][a-z0-9-]*$/u.test(lowered) ? lowered : '';
}

// value: what the lines past the second say, `KEY=value` or `Key: value`, each key's first, its quotes taken off.
function saidOf(lines: readonly string[]): ReadonlyMap<string, string> {
    const said = new Map<string, string>();
    for (const line of lines) {
        const pair = /^(?<key>[A-Za-z_]+)\s*[=:]\s*(?<value>.*)$/u.exec(line)?.groups;
        if (pair?.key !== undefined && !said.has(pair.key)) {
            said.set(
                pair.key,
                (pair.value ?? '')
                    .trim()
                    .replace(/^(?<quote>["'])(?<inner>.*)\k<quote>$/u, '$<inner>'),
            );
        }
    }
    return said;
}

// invariant: the facts are read from the answer alone, by a pure reading: the first line is the kernel, Darwin said
// `macos` and any other lowercased; the second is the architecture; a line `KEY=value` of the distribution gives its
// ID, ID_LIKE and VERSION_ID; a Mac's `ProductVersion` gives its version and makes it the distribution `macos`. A system
// the answer does not say is the one the record holds.
export function factsOf(role: Role, answer: string, recorded: string): Traits {
    const lines = answer.split('\n').map((line) => line.trim());
    const kernel = word(lines[0]);
    const said = saidOf(lines.slice(2));
    const system = kernel === 'darwin' ? 'macos' : kernel || recorded;
    const arch = /^[\w-]+$/u.test(lines[1] ?? '') ? (lines[1] ?? '') : '';
    if (system === 'macos') {
        return {
            arch,
            distro: 'macos',
            like: [],
            role,
            system,
            version: said.get('ProductVersion') ?? '',
        };
    }
    const like = (said.get('ID_LIKE') ?? '')
        .split(/\s+/u)
        .map(word)
        .filter((one) => one !== '');
    return {
        arch,
        distro: word(said.get('ID')),
        like,
        role,
        system,
        version: said.get('VERSION_ID') ?? '',
    };
}

// value: how long a guest is given to answer the one command, in milliseconds, a reading's time: one whose agent cannot
// answer, a Mac at its login window with nobody's session open, has the command stopped then and what it started
// killed, and keeps what it said last or the system its record holds.
export const answering = readingTime;

// value: what the facts of a machine are read with: a command run on it, the system its record holds (empty where it
// holds none), the memory's shelf, opened once the memory is, and how long a guest is given to answer, `answering`
// unless a proof hands a shorter time.
export type Reading = {
    readonly within?: number;
    readonly creation?: (context: Context, machine: string) => Promise<string>;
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

// invariant: a machine is asked what it is once while the engine runs, and again after it was seen stopped, by the beat
// or its home: once per start of the machine. What it said is kept in the memory, so a machine that cannot answer now, a stopped one among
// them, keeps what it said last; one never read says its role and the system its record holds, This Mac `macos`.
export class Known {
    readonly #reading: Reading;
    readonly #asked = new Map<string, Promise<Traits>>();
    readonly #said = new Map<string, Traits>();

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

    // invariant: what a machine said is kept under its creation (plan amendment 206), under its word with none handed.
    async #key(context: Context, machine: string): Promise<string> {
        return (await this.#reading.creation?.(context, machine)) ?? machine;
    }

    async #kept(context: Context, machine: string): Promise<Traits> {
        const [row, found] = await this.#key(context, machine)
            .then(
                async (key) =>
                    await (this.#book()?.get(context, key) ??
                        Promise.resolve([undefined, false] as const)),
            )
            .catch(() => [undefined, false] as const);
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

    async #answer(context: Context, machine: string, time: AbortSignal): Promise<string> {
        if (machine !== thisMac) {
            const ran = await this.#reading.run(
                asReading(
                    { signal: AbortSignal.any([context.signal, time]), values: context.values },
                    this.#reading.within ?? answering,
                ),
                machine,
                asked,
            );
            return ran.output;
        }
        const [kernel, arch, version] = await Promise.all(
            askedOfAMac.map(async (read) => {
                const ran: Ran = await this.#reading.run(context, machine, read);
                return ran.exit === 0 ? ran.output.trim() : '';
            }),
        );
        return [kernel, arch, `ProductVersion: ${version ?? ''}`].join('\n');
    }

    // invariant: a guest is asked as a reading given its time, so whether its agent answers is the machine's one fact,
    // never this read's: a read it does not answer keeps nothing here, and what it said last or its record's system
    // answers; the next asking asks again, which a guest still silent refuses at once until its wait has passed. A run
    // that outlives twice its time is left as one not answered.
    async #read(context: Context, machine: string): Promise<Traits> {
        const time = AbortSignal.timeout(2 * (this.#reading.within ?? answering));
        let answer: string;
        try {
            answer = await this.#answer(context, machine, time);
        } catch {
            this.#asked.delete(machine);
            return await this.#kept(context, machine);
        }
        const facts = factsOf(roleOf(machine), answer, await this.#recorded(context, machine));
        if (facts.system === '') {
            this.#asked.delete(machine);
            return await this.#kept(context, machine);
        }
        this.#said.set(machine, facts);
        const document = new TextEncoder().encode(
            JSON.stringify({ kind: factsDocument.kind, ...facts }),
        );
        await this.#key(context, machine)
            .then(async (key) => await this.#book()?.put(context, key, document))
            .catch(() => undefined);
        return facts;
    }

    // invariant: what a machine is, read at its first asking since it last started and answered from then on.
    async of(context: Context, machine: string): Promise<Traits> {
        let reading = this.#asked.get(machine);
        if (reading === undefined) {
            reading = this.#read(context, machine);
            this.#asked.set(machine, reading);
        }
        return await reading;
    }

    // invariant: a machine seen stopped is asked again at its next asking, after its next start.
    stopped(machine: string): void {
        this.#asked.delete(machine);
    }

    // invariant: a part that adapts is handed what the machine says, read; any other what it said, never asking it, and
    // where it said nothing while the engine runs, what it said last or the system its record holds, never no system.
    async seen(context: Context, machine: string, adapts: boolean): Promise<Traits> {
        if (adapts) {
            return await this.of(context, machine);
        }
        return this.#said.get(machine) ?? (await this.#kept(context, machine));
    }

    // invariant: what a machine said while the engine runs, never asking it; its role alone where it was not read.
    held(machine: string): Traits {
        return this.#said.get(machine) ?? factsOf(roleOf(machine), '', '');
    }
}
