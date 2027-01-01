import { preferences } from '../../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { plain } from '../../../../../kernel/schema/schema.ts';
import { noFile, noFolder } from '../../../../system/contract/errors.ts';
import type { Files } from '../../../../system/contract/files.ts';
import {
    badPreferences,
    desktopKey,
    editorKey,
    targetKey,
    unreadablePreferences,
} from '../../../contract/preferences.ts';
import type { Names } from '../../application/gateway/preferences.ts';
import type { Home } from '../../application/installed.ts';
import { homed } from '../../application/preferences.ts';

// value: the names of the preferences the program reads.
const read = new Set([desktopKey, editorKey, targetKey]);

// value: the most bytes the preferences file is read at.
const mostPreferences = 1_048_576;

// invariant: the file is read through the door opened on the home, at its path from there, and never written; a file
// or a folder on its way that is not there is no file, and a file that is not one line per name is refused whole.
async function values(
    context: Context,
    home: () => Promise<Files>,
    path: string,
): Promise<ReadonlyMap<string, unknown> | undefined> {
    let bytes: Uint8Array;
    try {
        const files = await home();
        ({ bytes } = await files.read(context, path, mostPreferences));
    } catch (error) {
        const code = held(error)?.mode.code;
        if (code === noFile.code || code === noFolder.code) {
            return undefined;
        }
        throw unreadablePreferences.because(path, error);
    }
    let said: ReturnType<typeof plain>;
    try {
        said = plain(bytes);
    } catch (error) {
        throw badPreferences.because(path, error);
    }
    if (said !== null && !(said instanceof Map)) {
        throw badPreferences.because(path, new Error('it is not one line per name'));
    }
    return said ?? new Map<string, unknown>();
}
export function preferenceTarget(home: () => Promise<Files>, path: string) {
    return async (context: Context): Promise<unknown> => {
        try {
            const said = await values(context, home, path);
            return said?.get(targetKey);
        } catch {
            return undefined;
        }
    };
}
export function preferenceNames(home: () => Promise<Files>, path: string): Names {
    return async (context) => {
        const said = await values(context, home, path);
        if (said === undefined) {
            return [[], false];
        }
        const names = [...said.keys()].filter((name) => !read.has(name));
        return [names.toSorted((one, other) => Number(one > other) - Number(one < other)), true];
    };
}

// invariant: the preferences file is read through the one door on the home the engine is handed, by its name at each
// read, so a file written after the engine opened is read as it is now; with no home there is no file to read.
export function namesOf(home: Home | undefined): Names | undefined {
    return home === undefined || home.path === ''
        ? undefined
        : homed(home.path, preferences(), preferenceNames(home.files, preferences()));
}
