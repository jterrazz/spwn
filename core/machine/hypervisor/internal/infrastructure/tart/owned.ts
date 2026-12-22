import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { tartMissing, unplaced } from '../../../contract/modes.ts';
import { gone, place } from './installed.ts';
import { own } from './own.ts';
import type { Given } from './own.ts';
import { install, swept } from './place.ts';
import type { Release, Still } from './place.ts';
import type { Tart } from './tart.ts';
import { unheld, vacant } from './vacant.ts';

// invariant: the place is judged again once the release is fetched and held to its sum, right before it is replaced: what
// came there meanwhile stays, and the next ask reads it.
function still(given: Given): Still {
    return async (context) => {
        const { data, hosting, installs } = given;
        if (!(await gone(context, installs, hosting.on, place(data)))) {
            throw unplaced.of(`${place(data)}: a program came there while the release was fetched`);
        }
        await unheld(context, given);
        await vacant(context, given);
    };
}

// invariant: a folder a placing was killed in is swept first; then where nothing stands at the place of its own `tart`,
// the release handed is placed and read as one found is, on macOS alone, the one system `tart` runs on: elsewhere a
// `tart` missing stays missing, and nothing is fetched; anything else at that place is refused and never replaced. A
// folder a placing left, its program gone since, is replaced whole by the same road and the same sum (`vacant`), and
// neither the machines' own folder nor a machine that runs is touched: while one runs, none is placed (`unheld`). The
// composition hands the release this build pins, and only a proof hands another.
export async function owned(context: Context, given: Given, release: Release): Promise<Tart> {
    await swept(context, given.files);
    try {
        return await own(context, given);
    } catch (error) {
        if (held(error)?.mode.code !== tartMissing.code || given.hosting.on !== 'darwin') {
            throw error;
        }
    }
    await unheld(context, given);
    const replaces = await vacant(context, given);
    await install(context, given, release, replaces ? still(given) : undefined);
    return await own(context, given);
}
