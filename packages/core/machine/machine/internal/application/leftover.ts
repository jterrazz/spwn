import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Detail } from '../../contract/documents.ts';
import type { Machine } from '../domain/machine.ts';
import type { Host } from './gateway/host.ts';

// invariant: only a verified disk of a stopped temporary guest earns a review. One that cannot be read says nothing.
export async function leftoverOf(
    host: Host,
    context: Context,
    { id, state, ephemeral }: Machine,
): Promise<Pick<Detail, 'leftover'>> {
    if (ephemeral !== true || state !== 'stopped') {
        return {};
    }
    const leftover = await host.leftover?.(context, id).catch(() => undefined);
    return leftover === undefined ? {} : { leftover };
}
