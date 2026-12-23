import { clean, program } from '../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { unreadablePreferences } from '../../contract/preferences.ts';
import type { Preferences } from '../../contract/preferences.ts';
import type { Names } from './gateway/preferences.ts';

const unknownKey =
    `nothing: no preference has this name, and \`${program} preferences show\` lists the ones Spwn reads`;

// invariant: a home that is no whole path, absolute and written clean as the engine's place is (`place.clean`), holds
// no preferences file to read, and opens no door.
export function homed(home: string, file: string, names: Names): Names {
    return clean(home)
        ? names
        : async () =>
              await Promise.reject(
                  unreadablePreferences.because(file, new Error('the home is no whole path')),
              );
}

// invariant: the file is the owner's and is only read: a file that is not there is no preference given, and one
// that is not one line per name refuses the read whole. A line the program does not read stops nothing and is said
// as a name no preference has.
export function showPreferences(
    file: string,
    names: Names | undefined,
): (context: Context) => Promise<Preferences> {
    return async (context) => {
        if (names === undefined) {
            return { file, found: false, unread: [] };
        }
        const [read, found] = await names(context);
        return {
            file,
            found,
            unread: read.map((key) => ({ key, instead: unknownKey })),
        };
    };
}
