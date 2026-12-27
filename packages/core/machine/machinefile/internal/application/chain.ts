import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import type { Given } from '../../contract/documents.ts';
import { badFile, noFile, planChanged, unreadable } from '../../contract/modes.ts';
import { resolve } from '../domain/machinefile.ts';
import type { Declared } from '../domain/machinefile.ts';
import type { Files } from './gateway/files.ts';

// value: the shared sources a chain read, each by its name, at the commit its record held.
export type Pins = Map<string, string>;

// value: one shared source a chain read, as the digest sums it.
export type Pin = { readonly source: string; readonly commit: string };

// value: whether a name is one the Library reads, whose refusal is said as the Library says it, never as a bad file.
function isShared(file: string): boolean {
    return file.startsWith('@');
}

// invariant: a file is read where its word says, a relative path below the project's folder alone, an absolute one
// from the folder that holds it, a Library name from the Library alone: one the folder does not give is refused with
// the door's reason, never read some other way. A file of a shared source leaves the commit it was read at among the
// pins.
async function one(files: Files, context: Context, file: string, pins: Pins): Promise<Declared> {
    let found: Awaited<ReturnType<Files['read']>>;
    try {
        found = await files.read(context, file);
    } catch (error) {
        const said = held(error);
        if (
            said?.mode.code === unreadable.code ||
            said?.mode.code === planChanged.code ||
            (said !== undefined && isShared(file))
        ) {
            throw error;
        }
        throw badFile.because(file, error);
    }
    const [declared, there, commit = ''] = found;
    if (!there) {
        throw noFile.of(file);
    }
    if (commit !== '') {
        pins.set(file.slice(1, file.indexOf('/')), commit);
    }
    return declared;
}

// value: how a chain is read beside its file: the pins it leaves its shared sources at, the names of the files it
// read, and the keys it resolves leaf by leaf.
export type Reading = {
    readonly leafed?: ReadonlySet<string>;
    readonly names?: Set<string>;
    readonly pins?: Pins;
};

// invariant: a chain is read once per file, however many files of it extend that one, and each file where its word
// says.
export async function chainOf(
    files: Files,
    context: Context,
    file: string,
    reading: Reading = {},
): Promise<ReadonlyMap<string, Given>> {
    const { leafed = new Set(), pins = new Map() } = reading;
    const read = new Map<string, Promise<Declared>>();
    const once = async (name: string): Promise<Declared> => {
        const kept = read.get(name) ?? one(files, context, name, pins);
        read.set(name, kept);
        reading.names?.add(name);
        return await kept;
    };
    return await resolve(file, once, leafed);
}

// invariant: what a file declares is what its chain resolves to: each key from the file itself, or else from the
// files it extends, as `resolve` rules. `extends` is the brick's own word, never a key handed to an owner.
export async function declaredOf(
    files: Files,
    context: Context,
    file: string,
    reading: Reading = {},
): Promise<Declared> {
    const resolved = await chainOf(files, context, file, reading);
    return new Map([...resolved].map(([key, given]) => [key, given.document]));
}

// value: the pins of a chain as the digest sums them, in the order of the sources' names.
export function pinned(pins: Pins): readonly Pin[] {
    return [...pins]
        .toSorted(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
        .map(([source, commit]) => ({ source, commit }));
}

// invariant: a shared name alone proves nothing. Each member of a repository chain must
// have a full revision from the Library. One beat cannot cross a source update.
export function tracked(files: Files) {
    const revisions = new Map<string, string>();
    const origins: Record<string, string> = {};
    let shared = true;
    const read: Files['read'] = async (context, name) => {
        const answer = await files.read(context, name);
        const commit = answer[2] ?? '';
        const source = name.split('/')[0] ?? '';
        shared &&=
            /^@[a-z][a-z0-9-]*\//u.test(name) &&
            source !== '@spwn' &&
            source !== '@yours' &&
            /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u.test(commit);
        if (name.startsWith('@')) {
            if (revisions.has(source) && revisions.get(source) !== commit) {
                throw planChanged.of(name);
            }
            revisions.set(source, commit);
            origins[source] = answer[3] ?? '';
        }
        return answer;
    };
    return {
        read,
        shared: () => shared && revisions.size > 0,
        sources: (): Readonly<Record<string, string>> => ({ ...origins }),
    };
}
