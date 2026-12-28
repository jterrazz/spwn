import { settled } from '@spwn/test/double';

import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import { commit, hooked, quiet, sleeping } from '../../../__tests__/machinefile/nights.ts';
import type { Shelf, Sleeping } from '../../../__tests__/machinefile/nights.ts';
import { fails } from '../../../__tests__/machinefile/proofs.ts';

const went =
    'Spwn went on applying everything in @studio/dev, as it did before this version; a source that joins it later will wait for you';
const stop =
    'run `spwn-next machinefile follow --on dev @studio/dev --no-nightly` if you want no night at all';
const allow = 'run `spwn-next machinefile follow --on dev @studio/dev` to allow it';
const unread = `Spwn updated what is installed and added nothing new from @studio/dev: Spwn can no longer read what you allowed; ${allow}`;
const done = `machinefile.nightly dev done: ${went}; ${stop}`;

const shelf = (text = 'words: [hello]\n'): Shelf => ({
    '@studio/dev': { commit, from: 'https://git.test/studio', text },
});

async function followedBefore(on: Sleeping, nightly?: string): Promise<void> {
    const followed = JSON.stringify({ file: '@studio/dev', nightly });
    await on.dev.remember(background(), 'follows', followed);
}

// value: the next write of one history of the machine refused, as a full disk refuses it, and every other kept.
function refusing(on: Sleeping, history: string, first: () => void = () => undefined): void {
    const { remember } = on.dev;
    let left = 1;
    Object.defineProperty(on.dev, 'remember', {
        value: async (...said: Parameters<typeof remember>) => {
            if (said[1] === history && left > 0) {
                left -= 1;
                first();
                throw new Error('the disk is full');
            }
            await remember(...said);
        },
    });
}

describe('unwritten', () => {
    afterEach(settled);

    test.each([
        ['marks', []],
        ['follows', []],
        ['shares', ['say done']],
    ])('a follow whose write of `%s` fails is no older association', async (history, runs) => {
        // Given - a follow of this engine cut short by a failed write
        const on = await sleeping({ keys: [hooked(quiet)], shelf: shelf() });
        refusing(on, history);
        const said = await on.ask('follow', '@studio/dev', '--nightly', '03:00').catch(fails);
        await on.night('2026-12-01T12:00');

        // Then - the night adds nothing nobody allowed
        const [ran] = await on.night('2026-12-02T03:00');
        expect(said).toContain('disk is full');
        expect(ran).toStrictEqual(runs);
    });

    test('a word given for another file allows nothing on a follow cut before its own', async () => {
        // Given - a word for one file, then a follow of another file of the same source whose word is not written
        const files: Shelf = {
            ...shelf('words: []\n'),
            '@studio/next': { commit, from: 'https://git.test/studio', text: 'words: [hello]\n' },
        };
        const on = await sleeping({ keys: [hooked(quiet)], shelf: files });
        await on.ask('follow', '@studio/dev', '--nightly', '03:00');
        refusing(on, 'shares');
        const said = await on.ask('follow', '@studio/next', '--nightly', '03:00').catch(fails);
        await on.night('2026-12-01T12:00');

        // Then - the night adds nothing of the file nobody allowed
        const [ran] = await on.night('2026-12-02T03:00');
        const left = await on.left();
        expect(said).toContain('disk is full');
        expect([ran, left]).toStrictEqual([
            ['say done'],
            [{ key: '', says: unread.replaceAll('@studio/dev', '@studio/next') }],
        ]);
    });

    test.each([
        ['another form', '{"file":"@studio/dev","sources":["@studio"]}'],
        ['no form at all', '{"file":'],
    ])('a word of %s with no mark beside it allows nothing', async (_, text) => {
        // Given - an association, a word this engine cannot read, and no mark
        const on = await sleeping({ keys: [hooked(quiet)], shelf: shelf() });
        await followedBefore(on, '03:00');
        await on.dev.remember(background(), 'shares', text);
        await on.night('2026-12-01T12:00');

        // Then - new work waits for one follow
        const [ran] = await on.night('2026-12-02T03:00');
        const left = await on.left();
        expect([ran, left]).toStrictEqual([['say done'], [{ key: '', says: unread }]]);
    });

    test('a first night whose word was not written gives it the night after', async () => {
        // Given - an older association, and a write that fails once
        const on = await sleeping({ keys: [hooked(quiet)], shelf: shelf() });
        await followedBefore(on, '03:00');
        await on.night('2026-12-01T12:00');
        refusing(on, 'shares');

        // Then - the failed night says only that, in plain words, and the next runs whole
        const [failed] = await on.night('2026-12-02T03:00');
        const left = await on.left();
        const says =
            'Spwn stopped before the end: something unexpected went wrong (the disk is full); run `spwn-next machinefile plan --on dev` by day to see what is left';
        expect([failed, left]).toStrictEqual([['say done'], [{ key: '', says }]]);
        const [ran] = await on.night('2026-12-03T03:00');
        const after = await on.left();
        expect([ran, after]).toStrictEqual([
            ['say done', 'say hello'],
            [{ key: '', says: `${went}; ${stop}` }],
        ]);
        expect(on.journal.at(-1)).toBe(done);
    });

    test('a first night cut before its word was given says it once when it runs again', async () => {
        // Given - an older association, and a night that ends as the word is written
        const on = await sleeping({ keys: [hooked(quiet)], shelf: shelf() });
        await followedBefore(on, '03:00');
        await on.night('2026-12-01T12:00');
        const [context, end] = withCancel(background());
        refusing(on, 'shares', end);
        await on.night('2026-12-02T03:00', context);

        // Then - one notice and one line of the journal
        const [ran] = await on.night('2026-12-02T03:01');
        const left = await on.left();
        expect([ran, left]).toStrictEqual([
            ['say done', 'say hello'],
            [{ key: '', says: `${went}; ${stop}` }],
        ]);
        expect(on.journal).toStrictEqual(['machinefile.nightly dev machinefile.night-cut', done]);
    });

    test('a file that sets its own hour is left by unfollowing it', async () => {
        // Given - an older association with no hour of its own
        const on = await sleeping({
            keys: [hooked(quiet)],
            shelf: shelf('update-at: "03:00"\nwords: [hello]\n'),
        });
        await followedBefore(on);
        await on.night('2026-12-01T12:00');
        await on.night('2026-12-02T03:00');

        // Then - the command said is one that is taken
        const left = await on.left();
        const out = 'run `spwn-next machinefile unfollow --on dev` if you want no night at all';
        expect(left).toStrictEqual([{ key: '', says: `${went}; ${out}` }]);
        const unfollowed = await on.ask('unfollow', '--yes');
        expect(unfollowed).toContain('dev');
    });
});
