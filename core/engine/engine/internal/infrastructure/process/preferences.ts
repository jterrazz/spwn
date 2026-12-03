import { held } from '../../../../../kernel/failure/failure.ts';
import { plain } from '../../../../../kernel/schema/schema.ts';
import { noFile, noFolder } from '../../../../system/contract/errors.ts';
import type { Files } from '../../../../system/contract/files.ts';
import { badPreferences, unreadablePreferences } from '../../../contract/preferences.ts';
import type { Names } from '../../application/gateway/preferences.ts';

// value: the most bytes the preferences file is read at.
const mostPreferences = 1_048_576;

// invariant: the file is read through the door opened on the home, at its path from there, and never written; a file
// or a folder on its way that is not there is no file, and a file that is not one line per name is refused whole.
export function preferenceNames(home: () => Promise<Files>, path: string): Names {
    return async (context) => {
        let bytes: Uint8Array;
        try {
            const files = await home();
            ({ bytes } = await files.read(context, path, mostPreferences));
        } catch (error) {
            const code = held(error)?.mode.code;
            if (code === noFile.code || code === noFolder.code) {
                return [[], false];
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
        const names = [...(said ?? new Map<string, unknown>()).keys()];
        return [names.toSorted((one, other) => Number(one > other) - Number(one < other)), true];
    };
}
