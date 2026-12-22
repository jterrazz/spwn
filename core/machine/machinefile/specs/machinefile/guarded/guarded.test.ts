import { settled } from '@spwn/test/double';

import { commit, hooked, quiet, sleeping } from '../__setup__/nights.ts';
import type { Moment, Shelf } from '../__setup__/nights.ts';

const shelf = (): Shelf => ({
    '@studio/dev': { commit, text: 'words: [hello]\n' },
    '@studio/other': { commit, text: 'words: [there]\n' },
});

const acts = {
    'another file is followed': [['follow', '@studio/other'], 'machinefile.follows-another'],
    'the hour is changed': [
        ['follow', '@studio/dev', '--nightly', '05:00'],
        'machinefile.plan-changed',
    ],
    'the night is turned off': [
        ['follow', '@studio/dev', '--no-nightly'],
        'machinefile.plan-changed',
    ],
    'the file is unfollowed': [['unfollow', '--yes'], 'machinefile.follows-none'],
} as const;

const cases = Object.entries(acts).flatMap(([name, [words, code]]) =>
    (['update planned', 'update run', 'plan'] as const).map(
        (moment) => [name, moment, words, code] as const,
    ),
);

// invariant: a person's word given while the night works wins over the night: whatever the moment, nothing the night
// had not begun yet runs.
describe('guarded', () => {
    afterEach(settled);

    test.each(cases)('%s during the %s, and nothing more runs', async (_, moment, words, code) => {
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
        act = async (at) => {
            if (at === moment) {
                act = undefined;
                await on.ask(...words);
            }
        };

        // Then - what had begun ended, the plan never ran, and both the beat and the journal say why
        const [ran, thrown] = await on.night('2026-12-02T03:00');
        expect(ran).toStrictEqual(moment === 'update planned' ? [] : ['say done']);
        expect(thrown).toContain(code);
        expect(on.journal).toStrictEqual([`machinefile.nightly dev ${code}`]);
    });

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
        expect(thrown).toContain('machinefile.plan-changed');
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
