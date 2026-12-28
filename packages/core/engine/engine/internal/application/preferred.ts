import type { Context } from '../../../../kernel/confirmation/context.ts';
import { link, noFile, noFolder, notAFile, twoNames } from '../../../system/contract/errors.ts';
import type { Files } from '../../../system/contract/files.ts';
import { is, preferred } from './places.ts';

// value: more than macOS ever keeps of one window.
const MOST = 1024 * 1024;

// value: why the preferences of the app were kept.
export const KEPT = {
    barred: 'it could not be read or taken away, so it was kept; take it away by hand',
    foreign:
        'it is no plain file of its own, so it was kept as it is; take it away by hand if it is not yours',
} as const;

// invariant: the preferences of the app go only as the plain file macOS wrote at the app's own name: a link there or on
// the way, a folder, or a file of a second name is none of Spwn's, and is kept whole. Nothing that keeps it stops an uninstall.
// value: whether it went, was never there, or was kept: foreign as no plain file of its own, barred by anything else.
export async function dropped(
    context: Context,
    home: Files,
): Promise<'absent' | 'barred' | 'foreign' | 'removed'> {
    try {
        const { seen } = await home.read(context, preferred, MOST);
        await home.remove(context, preferred, seen);
        return 'removed';
    } catch (error) {
        if (is(error, noFile.code, noFolder.code)) {
            return 'absent';
        }
        return is(error, link.code, notAFile.code, twoNames.code) ? 'foreign' : 'barred';
    }
}
