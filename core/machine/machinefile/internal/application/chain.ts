import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import type { Given } from '../../contract/documents.ts';
import { badFile, noFile, unreadable } from '../../contract/modes.ts';
import { resolve } from '../domain/machinefile.ts';
import type { Declared } from '../domain/machinefile.ts';
import type { Files } from './gateway/files.ts';

// invariant: a file is read where its word says, a path below the project's folder alone, a Library name from the
// Library alone: one the folder does not give is refused with the door's reason, never read some other way.
async function one(files: Files, context: Context, file: string): Promise<Declared> {
    let found: readonly [ReadonlyMap<string, string>, boolean];
    try {
        found = await files.read(context, file);
    } catch (error) {
        if (held(error)?.mode.code === unreadable.code) {
            throw error;
        }
        throw badFile.because(file, error);
    }
    const [declared, there] = found;
    if (!there) {
        throw noFile.of(file);
    }
    return declared;
}

// invariant: a chain is read once per file, however many files of it extend that one, and each file where its word
// says.
export async function chainOf(
    files: Files,
    context: Context,
    file: string,
): Promise<ReadonlyMap<string, Given>> {
    const read = new Map<string, Promise<Declared>>();
    return await resolve(file, async (name) => {
        const kept = read.get(name) ?? one(files, context, name);
        read.set(name, kept);
        return await kept;
    });
}

// invariant: what a file declares is what its chain resolves to: each key from the file itself, or else from the
// files it extends, as `resolve` rules. `extends` is the brick's own word, never a key handed to an owner.
export async function declaredOf(files: Files, context: Context, file: string): Promise<Declared> {
    const resolved = await chainOf(files, context, file);
    return new Map([...resolved].map(([key, given]) => [key, given.document]));
}
