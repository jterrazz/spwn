import type { Files } from '../../../../../engine/system/contract/files.ts';
import { machines } from '../../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { tartHeld, tartUntrusted, unplaced } from '../../../contract/modes.ts';
import { programs } from './home.ts';
import { place, sumName } from './installed.ts';
import type { Given } from './own.ts';
import { placeName } from './place.ts';

// value: the program that lists the runs of this Mac, by its absolute path, and the most of its list read.
export const lister = '/bin/ps';
const listMost = 4 * 1024 * 1024;

// value: what a placing leaves, folder by folder: what the release this build pins holds, and the sum recorded. A name
// that is no key here is a plain file.
const contents = `${placeName}/tart.app/Contents`;
const laid: ReadonlyMap<string, ReadonlySet<string>> = new Map([
    [placeName, new Set(['LICENSE', 'tart.app', 'tart.sum'])],
    [`${placeName}/tart.app`, new Set(['Contents'])],
    [
        contents,
        new Set([
            'Info.plist',
            'MacOS',
            'Resources',
            '_CodeSignature',
            'embedded.provisionprofile',
        ]),
    ],
    [`${contents}/MacOS`, new Set(['tart'])],
    [`${contents}/Resources`, new Set(['Assets.car', 'UPW Tart.icns'])],
    [`${contents}/_CodeSignature`, new Set(['CodeResources'])],
]);

// value: the file the Finder writes by itself in a folder a person opens: how it draws that folder, and nothing of theirs.
const finders = '.DS_Store';

// value: a sum as an install records it, and the most of its file read.
const digestMost = 128;
const digest = /^[0-9a-f]{64}$/u;

// invariant: a run of the engine's own `tart` lives as long as its machine, whether this engine or one that died started
// it, and outlives its file. The list names each run by the path it was started by, never by its words; a list that
// cannot be read is no proof that none runs.
export async function unheld(
    context: Context,
    { data, files, runner }: Pick<Given, 'data' | 'files' | 'runner'>,
): Promise<void> {
    const there = await files.list(context, '.');
    if (!there.includes(placeName) && !there.includes(machines)) {
        return;
    }
    const told = await runner.run(context, {
        args: ['-axww', '-o', 'comm='],
        env: [`PATH=${programs}`],
        most: listMost,
        program: lister,
    });
    if (told.exit !== 0) {
        throw unplaced.because(
            lister,
            new Error(told.errors || `it ended with ${String(told.exit)}`),
        );
    }
    const at = place(data);
    if (told.output.split('\n').some((run) => run.trim() === at)) {
        throw tartHeld.of(at);
    }
}

async function recorded(context: Context, { files }: Pick<Given, 'files'>): Promise<boolean> {
    try {
        const { bytes } = await files.read(context, sumName, digestMost);
        return digest.test(new TextDecoder().decode(bytes).trim());
    } catch {
        return false;
    }
}

async function plain(context: Context, files: Files, name: string): Promise<boolean> {
    try {
        return (await files.fileIdentity?.(context, name)) !== undefined;
    } catch {
        return false;
    }
}

// value: the first name under a folder of a placing that no placing leaves there, or that is not the plain file it
// leaves; none when all of it is a placing's, but for a plain file of the Finder's.
async function strange(
    context: Context,
    files: Files,
    folder: string,
): Promise<string | undefined> {
    const names = laid.get(folder);
    for (const name of await files.list(context, folder)) {
        const at = `${folder}/${name}`;
        if (names?.has(name) !== true && name !== finders) {
            return at;
        }
        if (laid.has(at)) {
            const below = await strange(context, files, at);
            if (below !== undefined) {
                return below;
            }
        } else if (!(await plain(context, files, at))) {
            return at;
        }
    }
    return undefined;
}

// invariant: with its program gone, the folder `tart` is the engine's to replace only when it holds nothing, or nothing
// at any depth but what a placing leaves with the sum it recorded; the one file the Finder writes by itself counts for
// nothing and goes with the folder, only as a plain file of the engine's account. Anything else there is somebody's: it is refused by its name and
// left as it is. Answers whether a folder stands there to be replaced.
export async function vacant(
    context: Context,
    given: Pick<Given, 'data' | 'files'>,
): Promise<boolean> {
    const there = await given.files.list(context, '.');
    if (!there.includes(placeName)) {
        return false;
    }
    let held: readonly string[];
    let stranger: string | undefined;
    try {
        const names = await given.files.list(context, placeName);
        held = names.filter((name) => name !== finders);
        stranger = await strange(context, given.files, placeName);
    } catch (error) {
        throw tartUntrusted.because(`${given.data}/${placeName}`, error);
    }
    if (stranger !== undefined) {
        throw tartUntrusted.of(
            `${given.data}/${placeName} holds something Spwn did not put there: ${stranger}`,
        );
    }
    if (held.length > 0 && !(await recorded(context, given))) {
        throw tartUntrusted.of(
            `${given.data}/${placeName} holds no program, and no sum that says Spwn placed one`,
        );
    }
    return true;
}
