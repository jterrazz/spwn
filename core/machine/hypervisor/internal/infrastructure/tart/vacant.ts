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

// value: what a placing leaves in the folder `tart`: what the release this build pins holds, and the sum recorded.
const laid = new Set(['LICENSE', 'tart.app', 'tart.sum']);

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
        throw unplaced.because(lister, new Error(told.errors));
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

// invariant: with its program gone, the folder `tart` is the engine's to replace only when it holds nothing, or nothing
// but what a placing leaves with the sum it recorded. Anything else there is somebody's: it is refused by its name and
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
    try {
        held = await given.files.list(context, placeName);
    } catch (error) {
        throw tartUntrusted.because(`${given.data}/${placeName}`, error);
    }
    const stranger = held.find((name) => !laid.has(name));
    if (stranger !== undefined) {
        throw tartUntrusted.of(
            `${given.data}/${placeName} holds ${stranger}, which Spwn did not put there`,
        );
    }
    if (held.length > 0 && !(await recorded(context, given))) {
        throw tartUntrusted.of(
            `${given.data}/${placeName} holds no program, and no sum that says Spwn placed one`,
        );
    }
    return true;
}
