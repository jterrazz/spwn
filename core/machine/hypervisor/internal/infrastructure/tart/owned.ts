import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { tartMissing } from '../../../contract/modes.ts';
import { own } from './own.ts';
import type { Given } from './own.ts';
import { install, swept } from './place.ts';
import type { Release } from './place.ts';
import type { Tart } from './tart.ts';

// invariant: a folder a placing was killed in is swept first; then where nothing stands at the place of its own `tart`,
// the release handed is placed and read as one found is, on macOS alone, the one system `tart` runs on: elsewhere a
// `tart` missing stays missing, and nothing is fetched; anything else at that place is refused and never replaced. The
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
    await install(context, given, release);
    return await own(context, given);
}
