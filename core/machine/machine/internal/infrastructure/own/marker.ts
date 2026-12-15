import { noFile, noFolder } from '../../../../../engine/system/contract/errors.ts';
import { leaf } from '../../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { unmarked } from '../../../contract/modes.ts';
import type { Home } from './host.ts';

// value: the file of the one account whose engine may run machines of its own, which only `setup.own` writes, after
// the owner's yes (QA-FIX-8 ruling).
export const marker = `.config/${leaf}/own-machines`;

// value: the marker as a refusal names it, from the home.
export const markerSaid = `~/${marker}`;

// value: the most the marker may hold; what it holds is never read.
const markerMost = 1024;

// value: a read of the marker that found no file, or no folder on its way: the account never allowed it, and nothing
// failed.
function absent(error: unknown): boolean {
    const code = held(error)?.mode.code;
    return code === noFile.code || code === noFolder.code;
}

// invariant: the machines of the engine's own are composed only in a home that holds the marker, a plain file read
// through the door of the home with no link followed: a home that cannot be opened and a marker not there or not read
// each refuse, in a sentence that names what to do, before anything of the hypervisor is composed. A marker that is
// not there is said alone, since this account simply never allowed it; any other failure of its read is carried.
export async function allowed(
    context: Context,
    home: ((context: Context) => Promise<Home>) | undefined,
): Promise<void> {
    if (home === undefined) {
        throw unmarked.of(markerSaid);
    }
    try {
        const opened = await home(context);
        await opened.files.read(context, marker, markerMost);
    } catch (error) {
        throw absent(error) ? unmarked.of(markerSaid) : unmarked.because(markerSaid, error);
    }
}

// invariant: the engine's own hypervisor, as whoever composes the fleet opens it, is opened only once the home was read
// holding the marker; without it the opening is never asked, so nothing of the hypervisor is composed or placed.
export function behindTheMarker<Opened>(
    home: ((context: Context) => Promise<Home>) | undefined,
    open: (context: Context) => Promise<Opened>,
): (context: Context) => Promise<Opened> {
    return async (context) => {
        await allowed(context, home);
        return await open(context);
    };
}
