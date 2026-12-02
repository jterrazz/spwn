import type { Context } from '../../../../kernel/confirmation/context.ts';
import { unreadablePreferences } from '../../contract/preferences.ts';
import type { Preferences } from '../../contract/preferences.ts';
import type { Names } from './gateway/preferences.ts';

// value: the keys of the released program's preferences, each with where what it held is written now.
const retired: ReadonlyMap<string, string> = new Map([
    ['machinefile', 'nothing: follow a Machinefile with spwn machinefile follow'],
    ['macs', 'nothing: pair the other Mac with spwn devices pair'],
    ['name', 'nothing: spwn init names this Mac, and Spwn keeps the name'],
    ['never_sleeps', 'nothing: keeping this Mac from sleeping is a page of its own now'],
    ['off_here', 'the extensions key of a Machinefile, or spwn extensions off'],
    ['user_email', 'the git-identity setting of a Machinefile'],
    ['user_name', 'the git-identity setting of a Machinefile'],
    ['vm_user', "nothing: a machine's user is the one its image makes"],
]);

const unknownKey =
    'nothing: no preference has this name, and spwn preferences show lists the ones Spwn reads';

// value: whether a home is a whole path: absolute, and written clean.
export function whole(path: string): boolean {
    const names = path.slice(1).split('/');
    return path.startsWith('/') && names.every((one) => !['', '.', '..'].includes(one));
}

// invariant: a home that is no whole path holds no preferences file to read, and opens no door.
export function homed(home: string, file: string, names: Names): Names {
    return whole(home)
        ? names
        : async () =>
              await Promise.reject(
                  unreadablePreferences.because(file, new Error('the home is no whole path')),
              );
}

// invariant: the file is the owner's and is only read: a file that is not there is no preference given, and one
// that is not one line per name refuses the read whole. A line the program does not read stops nothing and is said
// with what to write instead, the released program's keys each with where what they held is written now.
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
            unread: read.map((key) => ({ key, instead: retired.get(key) ?? unknownKey })),
        };
    };
}
