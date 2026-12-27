import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Device } from '../../../device/composition.ts';
import type { Finding } from '../../contract/life.ts';
import { sentence } from './sentence.ts';

// value: why this Mac lets no paired device in, and what lets them in again; none when it lets them in.
export type Closed = Device['closed'];

// invariant: a book that lets no paired device in is a finding, and so is one that cannot be read, never the silence of
// a sound one.
export async function closedIn(
    context: Context,
    closed: Closed | undefined,
): Promise<readonly Finding[]> {
    try {
        const why = await closed?.(context);
        return why === undefined ? [] : [{ check: 'devices', ...why }];
    } catch (error) {
        return [
            {
                check: 'devices',
                says: `the list of paired devices could not be read: ${sentence(error)}`,
                repair: 'run doctor again',
            },
        ];
    }
}
