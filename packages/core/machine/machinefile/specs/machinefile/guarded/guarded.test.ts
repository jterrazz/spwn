import { settled } from '@spwn/test/double';

import { commit, hooked, quiet, sleeping } from '../../../__tests__/machinefile/nights.ts';
import type { Moment, Shelf } from '../../../__tests__/machinefile/nights.ts';

const shelf = (): Shelf => ({
    '@studio/dev': { commit, text: 'words: [hello]\n' },
    '@studio/other': { commit, text: 'words: [there]\n' },
});

const acts = {
    'another file is followed': ['follow', '@studio/other'],
    'the hour is changed': ['follow', '@studio/dev', '--nightly', '05:00'],
    'the night is turned off': ['follow', '@studio/dev', '--no-nightly'],
    'the file is unfollowed': ['unfollow', '--yes'],
} as const;

// value: the moments a person acts at, each by the reads of the plan it lets pass: the second one is the apply's own.
const moments = {
    'plan read again by the apply': ['plan', 1],
    plan: ['plan', 0],
    'update planned': ['update planned', 0],
    'update run': ['update run', 0],
} as const;

const code = 'machinefile.night-ended';

const cases = Object.entries(acts).flatMap(([name, words]) =>
    Object.entries(moments).map(
        ([when, [moment, after]]) => [name, when, { after, moment, words }] as const,
    ),
);

// invariant: a person's word given while the night works wins over the night: whatever the moment, nothing the night
// had not begun yet runs.
describe('guarded', () => {
    afterEach(settled);

    test.each(cases)(
        '%s during the %s, and nothing more runs',
        async (_, __, { after, moment, words }) => {
            // Given - a night allowed to apply, and a person who acts once at one moment of it
            let act: ((at: Moment) => Promise<void>) | undefined;
            const on = await sleeping({
                keys: [
                    hooked(async (at) => {
                        await act?.(at);
                    }),
                ],
                shelf: shelf(),
            });
            await on.ask('follow', '@studio/dev', '--nightly', '03:00');
            await on.night('2026-12-01T12:00');
            let passed = 0;
            act = async (at) => {
                if (at !== moment) {
                    return;
                }
                passed += 1;
                if (passed > after) {
                    act = undefined;
                    await on.ask(...words);
                }
            };

            // Then - what had begun ended, the plan never ran, the journal says why, and the person has nothing to do
            const [ran, thrown] = await on.night('2026-12-02T03:00');
            expect(ran).toStrictEqual(moment === 'update planned' ? [] : ['say done']);
            expect(thrown).toContain(code);
            expect(on.journal).toStrictEqual([`machinefile.nightly dev ${code}`]);
            expect([await on.left(), await on.needs()]).toStrictEqual([undefined, []]);
        },
    );

    test('an unchanged association lets the same night apply, and one hour later nothing runs again', async () => {
        // Given - the same night with nobody acting
        const on = await sleeping({
            keys: [hooked(quiet)],
            shelf: shelf(),
        });
        await on.ask('follow', '@studio/dev', '--nightly', '03:00');
        await on.night('2026-12-01T12:00');

        // Then - it applied once and left nothing
        expect([
            await on.night('2026-12-02T03:00'),
            await on.night('2026-12-02T04:00'),
            await on.left(),
            on.journal,
        ]).toStrictEqual([[['say done', 'say hello'], ''], [[], ''], undefined, []]);
    });

    test('the update-at of the file turned to never during the updater stops the apply', async () => {
        // Given - a file that sets its own hour, moved by its source without a new revision
        const files = shelf();
        files['@studio/dev'] = { commit, text: 'words: [hello]\nupdate-at: "03:00"\n' };
        let moves = false;
        const on = await sleeping({
            keys: [
                hooked(async (at) => {
                    if (moves && at === 'update run') {
                        files['@studio/dev'] = {
                            commit,
                            text: 'words: [hello]\nupdate-at: never\n',
                        };
                    }
                    await Promise.resolve();
                }),
            ],
            shelf: files,
        });
        await on.ask('follow', '@studio/dev');
        await on.night('2026-12-01T12:00');
        moves = true;

        // Then - the night ended before its apply
        const [ran, thrown] = await on.night('2026-12-02T03:00');
        expect(ran).toStrictEqual(['say done']);
        expect(thrown).toContain(code);
    });

    test('a day apply is never refused by a night that is not due', async () => {
        // Given - a machine whose night already passed, and a beat that is reading its hour
        const on = await sleeping({
            keys: [hooked(quiet)],
            shelf: shelf(),
        });
        await on.ask('follow', '@studio/dev', '--nightly', '03:00');
        await on.night('2026-12-01T12:00');
        const plan: unknown = JSON.parse(await on.ask('plan'));
        const seen = String(
            typeof plan === 'object' && plan !== null ? Reflect.get(plan, 'digest') : '',
        );

        // Then - the beat and the apply overlap, and both end
        const [beat, applied] = await Promise.all([
            on.night('2026-12-01T12:30'),
            on.ask('apply', '--seen', seen, '--yes'),
        ]);
        expect(beat[1]).toBe('');
        expect(applied).toContain('say hello');
    });
});
