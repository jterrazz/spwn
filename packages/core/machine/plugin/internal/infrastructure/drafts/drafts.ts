import { noFile, noFolder, tooLarge } from '../../../../../engine/system/contract/errors.ts';
import type { Files } from '../../../../../engine/system/contract/files.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { from as failureOf } from '../../../../../kernel/failure/mode.ts';
import { draftOutside, draftThere, draftUnwritten } from '../../../contract/modes.ts';
import type { Drafts } from '../../application/gateway/gateway.ts';

const encoder = new TextEncoder();

// value: the most of a file read to know it is there; what it holds is never read, and a file past it is there all the
// same.
const most = 1024;

const none = { sum: '', there: false };

// invariant: a read that finds no file or no folder says the file is not there, and one refused as past its bound
// says it is; every other refusal is thrown as it came.
function present(error: unknown): boolean {
    const { code } = failureOf(error).mode;
    if (code === noFile.code || code === noFolder.code) {
        return false;
    }
    if (code === tooLarge.code) {
        return true;
    }
    throw error;
}

// invariant: a path is clean when it is absolute or starts at `~/`, and no step of it is empty, `.` or `..`, and it
// holds no backslash and no NUL: no spelling of it climbs out of where it starts.
function steps(path: string): readonly string[] | undefined {
    const from = path.startsWith('~/') ? path.slice(1) : path;
    const named = from.split('/').slice(1);
    const clean =
        from.startsWith('/') &&
        !path.includes('\\') &&
        !path.includes('\0') &&
        named.length > 0 &&
        named.every((step) => step !== '' && step !== '.' && step !== '..');
    return clean ? named : undefined;
}

// invariant: the folder of a draft is below the home of the account the engine runs in, and never the home itself:
// written from `~/`, or as an absolute path whose first steps are the home's. Its path below the home is what the
// door is asked for, so a link on its way is refused by the door and nothing is ever written outside the home.
function below(home: string, folder: string): string {
    const named = steps(folder);
    const homed = steps(home);
    if (named === undefined || homed === undefined) {
        throw draftOutside.of(folder);
    }
    if (folder.startsWith('~/')) {
        return named.join('/');
    }
    const inside = named.length > homed.length && homed.every((step, at) => named[at] === step);
    if (!inside) {
        throw draftOutside.of(folder);
    }
    return named.slice(homed.length).join('/');
}

// invariant: the files of a draft land together. When one cannot be written, each one this call wrote is taken back
// while it still holds what was written, so the same import can be asked again; a file edited since stays.
async function together(
    context: Context,
    door: Files,
    folder: string,
    files: ReadonlyMap<string, string>,
): Promise<void> {
    const written: (readonly [name: string, data: Uint8Array])[] = [];
    try {
        for (const [name, text] of files) {
            const data = encoder.encode(text);
            await door.write(context, `${folder}/${name}`, { data, mode: 0o600, seen: none });
            written.push([`${folder}/${name}`, data]);
        }
    } catch (error) {
        for (const [name, data] of written) {
            await door
                .read(context, name, data.length)
                .then(async ({ bytes, seen }) => {
                    if (Buffer.compare(bytes, data) === 0) {
                        await door.remove(context, name, seen);
                    }
                })
                .catch(() => undefined);
        }
        throw error;
    }
}

// value: the home of the account the engine runs in, by its path, and the one door a folder is opened through.
export type Home = {
    readonly path: string;
    readonly open: (root: string) => Promise<Files>;
};

// value: the drafts of an import, written below the home through the door opened on the home; with no home handed,
// every folder is outside.
export function drafts(home: Home | undefined): Drafts {
    const placed = (folder: string): string => {
        if (home === undefined) {
            throw draftOutside.of(folder);
        }
        return below(home.path, folder);
    };
    return {
        placed: (folder) => `~/${placed(folder)}`,
        write: async (context, folder, files) => {
            const relative = placed(folder);
            if (home === undefined) {
                throw draftOutside.of(folder);
            }
            try {
                const door = await home.open(home.path);
                for (const name of files.keys()) {
                    const there = await door
                        .read(context, `${relative}/${name}`, most)
                        .then(() => true)
                        .catch(present);
                    if (there) {
                        throw draftThere.of(`~/${relative}/${name}`);
                    }
                }
                await door.make(context, relative);
                await together(context, door, relative, files);
            } catch (error) {
                if (failureOf(error).mode === draftThere) {
                    throw error;
                }
                throw draftUnwritten.because(`~/${relative}`, error);
            }
        },
    };
}
