import { program } from '../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import { rolledBack } from '../../contract/modes.ts';
import type { Standing, Trust } from './trust.ts';

// value: why no paired device is let in, and what lets them in again.
export type Closed = { readonly repair: string; readonly says: string };

const shut = 'no paired device is let in';

// invariant: a book that changed outside Spwn, or that a copy was put back over, is told whatever it lists, since what
// it lists is not to be believed; one the keychain does not check is told only when it lists a device, since a Mac that
// paired none misses nothing. The keychain and the book are read, and nothing is written.
export async function closedBy(trust: Trust, context: Context): Promise<Closed | undefined> {
    let standing: Standing;
    try {
        standing = await trust.stand(context);
    } catch (error) {
        if (held(error)?.mode.code !== rolledBack.code) {
            throw error;
        }
        return { repair: rolledBack.repair, says: `${shut}: ${rolledBack.when}` };
    }
    if (standing.changed) {
        return {
            repair: `read \`${program} devices list\`, then pair again each device you know: the first pairing starts the list again, with none of what it holds now`,
            says: `${shut}: the list of paired devices is not the one Spwn wrote, so it was changed outside Spwn`,
        };
    }
    return standing.unchecked === undefined || standing.book.devices.length === 0
        ? undefined
        : { repair: standing.unchecked.repair, says: `${shut}: ${standing.unchecked.when}` };
}
