import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import type { Need } from '../../../../findings/contract/findings.ts';
import { Notices } from '../notices.ts';

// value: a wait of two seconds, far past what a watch takes to end.
async function waited(): Promise<string> {
    await Bun.sleep(2000);
    return 'still waiting on the reading';
}

// value: what ends first: the work, or a wait of two seconds.
async function firstOf(work: Promise<void>): Promise<string> {
    const ended = async (): Promise<string> => {
        await work;
        return 'ended';
    };
    return await Promise.race([ended(), waited()]);
}

describe('notices', () => {
    test('the last watch closed while a reading of the needs never answers ends at once', async () => {
        // Given - notices whose reading of the needs never answers, and one watch, its first reading begun
        const begun = Promise.withResolvers<true>();
        const never: ((needs: readonly Need[]) => void)[] = [];
        const notices = new Notices({
            every: 60_000,
            needs: async () => {
                begun.resolve(true);
                return await new Promise<readonly Need[]>((resolve) => {
                    never.push(resolve);
                });
            },
        });
        const [context, stop] = withCancel(background());
        const watching = notices.watch(context, () => undefined);
        await begun.promise;

        // When - the watch is ended
        stop();
        const ended = await firstOf(watching);

        // Then - it ends without the reading, which is never answered
        expect([ended, never.length]).toStrictEqual(['ended', 1]);
    });
});
