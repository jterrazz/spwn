import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Install } from '../../contract/documents.ts';
import { alreadyThere } from '../../contract/needed.ts';
import { way } from '../domain/method.ts';
import { manifestOf } from './giving.ts';
import { pathProbe } from './held.ts';
import type { Notice, Planned } from './planning.ts';
import type { Chosen, Handed } from './reading.ts';

type Library = Handed['library'];

// value: the command a path is, empty when it stands in no folder of programs.
function commandAt(path: string): string {
    return /\/bin\/(?<command>[^/]+)$/u.exec(path)?.groups?.command ?? '';
}

// value: where a command a plugin gives already is: the copy its shells find, or the file its script would write.
async function fileOf(
    context: Context,
    machine: Machine,
    { manifest, method, theirs }: Chosen,
): Promise<string | undefined> {
    if (theirs !== undefined || method === undefined || way(method) !== 'script') {
        return theirs;
    }
    const given = manifest.provides ?? [];
    for (const path of method.installedIf?.path ?? []) {
        if (given.includes(commandAt(path))) {
            const ran = await machine.run(context, ...pathProbe(path)).catch(() => undefined);
            if (ran?.exit === 0) {
                return path;
            }
        }
    }
    return undefined;
}

// value: the plugin recorded on the machine, other than this one, that gives the command found; none where none does.
async function giverOf(
    context: Context,
    library: Library,
    records: readonly Install[],
    command: string,
): Promise<Install | undefined> {
    for (const record of records) {
        const manifest = await manifestOf(context, library, record.plugin);
        if (manifest?.provides?.includes(command) === true) {
            return record;
        }
    }
    return undefined;
}

// value: what is said of a command another plugin of Spwn gives, which nobody has to move: it is there to use.
function givenBy(name: string, command: string, by: string): string {
    return `${name}: ${command} is there already, given by ${by}, which Spwn installed on this machine, so nothing is installed. Use ${command} as it is: moving it would break ${by}`;
}

// value: what is said of a command a plugin gives whose install did not end: whose file it is, nobody can say yet.
function unended(name: string, at: string, by: string): string {
    return `${name}: ${at} is already there, and ${by}, which gives it too, did not finish installing, so nothing is installed. Install ${by} again first: it finishes, or says what stands in its way`;
}

function unknown(name: string, at: string): string {
    return `${name}: ${at} is already there, and Spwn has no record of installing it, so Spwn leaves it and installs nothing in its place. To have the copy Spwn installs, move ${at} away or remove it the way it was installed, then install ${name} again`;
}

// value: of the plugins a person names, those whose command a file Spwn cannot call its own holds (`taken`), and those
// whose command another plugin of Spwn gives (`given`).
type Occupied = { readonly given: readonly Notice[]; readonly taken: readonly Notice[] };

// invariant: a plugin a person names, whose command is there with no record of its own, plans no step, and the plan
// says why: the plugin of Spwn that gives it, whose file nobody is told to move, or the file that stands there. What
// another plugin requires is met by it, and says nothing.
export async function occupied(
    context: Context,
    handed: { readonly library: Library; readonly machine: Machine },
    chosen: readonly Chosen[],
    {
        records,
        wanted,
    }: { readonly records: readonly Install[]; readonly wanted: readonly string[] },
): Promise<Occupied> {
    const given: Notice[] = [];
    const taken: Notice[] = [];
    for (const one of chosen) {
        const { name } = one;
        const asked = wanted.includes(name) && !records.some((r) => r.plugin === name);
        const at = asked ? await fileOf(context, handed.machine, one) : undefined;
        if (at !== undefined) {
            const command = commandAt(at);
            const by = await giverOf(context, handed.library, records, command);
            if (by === undefined) {
                taken.push({ plugin: name, says: unknown(name, at) });
            } else if (by.begun === true) {
                taken.push({ plugin: name, says: unended(name, at, by.plugin) });
            } else {
                given.push({ plugin: name, says: givenBy(name, command, by.plugin) });
            }
        }
    }
    return { given, taken };
}

// invariant: an install that would leave a command it was asked for to a file Spwn did not install is refused, whole.
export function vacant({ taken = [] }: Pick<Planned, 'taken'>): void {
    if (taken.length > 0) {
        throw alreadyThere.of(taken.map((one) => one.says).join('; '));
    }
}
