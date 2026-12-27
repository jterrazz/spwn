import { cancellable, said } from '../../../__tests__/image/build/cancelling.ts';
import { devFile, devGuest } from '../../../__tests__/image/images.ts';
import { held, listed } from '../../../__tests__/image/replaced.ts';
import { cancelled } from '../../../contract/cancelled.ts';
import { buildFailed } from '../../../contract/modes.ts';

describe('awake', () => {
    test('a recipe runs only once the build guest answered', async () => {
        // Given - dev held, and a build guest up for a while before it answers
        const { ask, built, technology } = await held('dev');
        const seen: [string, boolean, number][] = [];
        built.wakes = async (_context, guest) => {
            await Promise.resolve();
            const guests = await technology.guests();
            const up = guests.some((one) => one.name === guest && one.running);
            seen.push([guest, up, built.baked.length]);
        };

        // When - it is built again
        const refused = await said(ask('dev'));

        // Then - it was up, waited for, and its recipe came after, as the guest its image is read back in
        expect([refused, seen, built.baked]).toStrictEqual([
            ['', ''],
            [
                [devGuest, true, 0],
                [devGuest, true, 1],
            ],
            [`bake ${devGuest} ${devFile}`],
        ]);
    });

    test('a cancel cuts the wait for the build guest, and leaves nothing', async () => {
        // Given - dev held, a build guest that never answers, and a person who cancels as it is waited for
        const { ask, before, built, shelf, technology } = await held('dev');
        const [asked, cancel] = cancellable();
        built.wakes = async (context) => {
            const ended = Promise.withResolvers<never>();
            context.signal.addEventListener('abort', () => {
                ended.reject(new Error('the wait was cut'));
            });
            cancel();
            await ended.promise;
        };

        // When - it is built again
        const [refused] = await said(ask('dev', asked));

        // Then - it is told as cancelled, no recipe ran, and dev is as it was
        expect([
            refused,
            built.baked,
            await listed(technology),
            [...built.made.keys()],
            await shelf.all(asked),
        ]).toStrictEqual([cancelled.code, [], ['dev', 'neighbor'], [], before]);
    });

    test('a build guest that never answers fails the build on that step', async () => {
        // Given - dev held, and a build guest whose boot is spent
        const { ask, built, technology } = await held('dev');
        built.wakes = async () => {
            await Promise.reject(new Error('it did not finish starting: its agent is silent'));
        };

        // When - it is built again
        const [refused, words] = await said(ask('dev'));

        // Then - the step is named, and nothing is left
        expect([
            refused,
            words.includes('waiting for the build guest to answer'),
            built.baked,
            await listed(technology),
        ]).toStrictEqual([buildFailed.code, true, [], ['dev', 'neighbor']]);
    });
});
