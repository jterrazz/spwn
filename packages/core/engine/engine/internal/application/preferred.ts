import type { Context } from '../../../../kernel/confirmation/context.ts';
import { noFile, noFolder } from '../../../system/contract/errors.ts';
import type { Files } from '../../../system/contract/files.ts';
import { is, preferred } from './places.ts';

// value: more than macOS ever keeps of one window.
const MOST = 1024 * 1024;

// invariant: the preferences of the app go only as the plain file macOS wrote at the app's own name: a link there or on
// the way, a folder, or a file of a second name is none of Spwn's, and is kept whole. Nothing that keeps it stops an uninstall.
// value: whether it went, was kept, or was never there.
export async function dropped(
    context: Context,
    home: Files,
): Promise<'absent' | 'kept' | 'removed'> {
    try {
        const { seen } = await home.read(context, preferred, MOST);
        await home.remove(context, preferred, seen);
        return 'removed';
    } catch (error) {
        return is(error, noFile.code, noFolder.code) ? 'absent' : 'kept';
    }
}
