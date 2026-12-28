import { settled } from '@spwn/test/double';

import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import { commit, hooked, quiet, sleeping } from '../../../__tests__/machinefile/nights.ts';
import type { Moment, Shelf, Sleeping } from '../../../__tests__/machinefile/nights.ts';

const went =
    'Spwn went on applying everything in @studio/dev, as it did before this version; a source that joins it later will wait for you';
const stop =
    'run `spwn-next machinefile follow --on dev @studio/dev --no-nightly` if you want no night at all';
const nothing = 'Spwn updated what is installed and added nothing new from @studio/dev: ';
const allow = '; run `spwn-next machinefile follow --on dev @studio/dev` to allow it';
const done = `machinefile.nightly dev done: ${went}; ${stop}`;
const refused = 'machinefile.nightly dev machinefile.night-unpinned';

const shelf = (): Shelf => ({
    '@other/base': { commit, from: 'https://git.test/other', text: 'words: [there]\n' },
    '@studio/dev': { commit, from: 'https://git.test/studio', text: 'words: [hello]\n' },
});

const extended = { commit, from: 'https://git.test/studio', text: 'extends: "@other/base"\n' };

// value: an association as v0.1.0 wrote it: the file and its hour, and nothing beside.
async function followedBefore(on: Sleeping, file = '@studio/dev'): Promise<void> {
    await on.dev.remember(background(), 'follows', JSON.stringify({ file, nightly: '03:00' }));
}

async function shelved(
    files: Shelf,
    at: (moment: Moment) => Promise<void> = quiet,
): Promise<Sleeping> {
    return await sleeping({ keys: [hooked(at)], shelf: files });
}

// value: the words a night said on the machine, and what it left for a person.
async function slept(on: Sleeping, when: string): Promise<readonly [readonly string[], unknown]> {
    const [ran] = await on.night(when);
    return [ran, await on.left()];
}

// invariant: the owner's ruling of 2026-12-01: the night applies a file of his own repository whole. An association
// from before the word was kept is already that word, for the sources the file has on its first night.
describe('word', () => {
    afterEach(settled);

    test('an association from v0.1.0 runs whole on its first night, and says so once', async () => {
        // Given - what v0.1.0 wrote, and a night on the way
        const files = shelf();
        const on = await shelved(files);
        await followedBefore(on);
        await on.night('2026-12-01T12:00');

        // Then - the new work ran, and the list and the journal say it that night alone, never as a need
        const first = await slept(on, '2026-12-02T03:00');
        expect(first).toStrictEqual([
            ['say done', 'say hello'],
            [{ key: '', says: `${went}; ${stop}` }],
        ]);
        const needs = await on.needs();
        files['@studio/dev'] = { ...extended, text: 'words: [more]\n' };
        const second = await slept(on, '2026-12-03T03:00');
        expect(second).toStrictEqual([['say done', 'say more'], undefined]);
        expect([needs, on.journal]).toStrictEqual([[], [done]]);
    });

    test('a source added between the upgrade and the first night is part of what the file is then', async () => {
        // Given - v0.1.0's association, and a file that extends another source before any night
        const on = await shelved({ ...shelf(), '@studio/dev': extended });
        await followedBefore(on);
        await on.night('2026-12-01T12:00');

        // Then - the first night runs it
        const [ran] = await on.night('2026-12-02T03:00');
        expect(ran).toStrictEqual(['say done', 'say there']);
    });

    test.each([
        [
            'a source that joins the file',
            { '@studio/dev': extended },
            'it now also reads @other, which you have not allowed',
        ],
        [
            'a name that leads to another address',
            {
                '@studio/dev': {
                    commit,
                    from: 'https://git.test/stranger',
                    text: 'words: [there]\n',
                },
            },
            '@studio now comes from another address',
        ],
    ])('after that first night, %s waits for a new word', async (_, moved, why) => {
        // Given - the word given on the first night
        const files = shelf();
        const on = await shelved(files);
        await followedBefore(on);
        await on.night('2026-12-01T12:00');
        await on.night('2026-12-02T03:00');
        Object.assign(files, moved);

        // Then - nothing new runs, one command allows it, and the night after applies it
        const waited = await slept(on, '2026-12-03T03:00');
        expect(waited).toStrictEqual([
            ['say done'],
            [{ key: '', says: `${nothing}${why}${allow}` }],
        ]);
        await on.ask('follow', '@studio/dev');
        const answered = await on.left();
        const allowed = await slept(on, '2026-12-04T03:00');
        expect([answered, allowed]).toStrictEqual([
            undefined,
            [['say done', 'say there'], undefined],
        ]);
        expect(on.journal).toStrictEqual([done, refused]);
    });

    test.each([
        ['is lost', 'shares', '{"file":"","sources":{}}'],
        ['cannot be read', 'shares', '{"file":'],
        ['is of a form this engine does not know', 'shares', '{"file":"@studio/dev","sources":[]}'],
    ])('a word that %s allows nothing: it is no older association', async (_, history, text) => {
        // Given - a file followed by this engine, whose word is then damaged
        const on = await shelved(shelf());
        await on.ask('follow', '@studio/dev', '--nightly', '03:00');
        await on.night('2026-12-01T12:00');
        await on.dev.remember(background(), history, text);

        // Then - nothing new runs
        const waited = await slept(on, '2026-12-02T03:00');
        expect(waited).toStrictEqual([
            ['say done'],
            [{ key: '', says: `${nothing}Spwn can no longer read what you allowed${allow}` }],
        ]);
    });

    test('a mark that cannot be read is no older association either', async () => {
        // Given - a file followed by this engine, then both of its records damaged
        const on = await shelved(shelf());
        await on.ask('follow', '@studio/dev', '--nightly', '03:00');
        await on.night('2026-12-01T12:00');
        await on.dev.remember(background(), 'shares', '{');
        await on.dev.remember(background(), 'marks', '{');

        // Then - nothing new runs
        const [ran] = await on.night('2026-12-02T03:00');
        expect(ran).toStrictEqual(['say done']);
    });

    test('a downgrade that follows another file, then an upgrade, is an older association again', async () => {
        // Given - a file followed here, then another by v0.1.0
        const on = await shelved(shelf());
        await on.ask('follow', '@other/base', '--nightly', '03:00');
        await followedBefore(on);
        await on.night('2026-12-01T12:00');

        // Then - it runs whole, and says so
        const first = await slept(on, '2026-12-02T03:00');
        expect(first).toStrictEqual([
            ['say done', 'say hello'],
            [{ key: '', says: `${went}; ${stop}` }],
        ]);
    });

    test('a downgrade that follows the same file again adds nothing to the word given here', async () => {
        // Given - a word for @studio alone, then v0.1.0 on a file that reads @other too
        const files = shelf();
        const on = await shelved(files);
        await on.ask('follow', '@studio/dev', '--nightly', '03:00');
        files['@studio/dev'] = extended;
        await followedBefore(on);
        await on.night('2026-12-01T12:00');

        // Then - the new source waits
        const [ran] = await on.night('2026-12-02T03:00');
        expect(ran).toStrictEqual(['say done']);
    });

    test('a first night cut after the word was given still says it once it ends', async () => {
        // Given - v0.1.0's association, and a night that ends while its plan is read
        let cut: (() => void) | undefined;
        const on = await shelved(shelf(), async (at) => {
            if (at === 'plan') {
                cut?.();
            }
            await Promise.resolve();
        });
        await followedBefore(on);
        await on.night('2026-12-01T12:00');
        const [context, end] = withCancel(background());
        cut = end;
        await on.night('2026-12-02T03:00', context);
        cut = undefined;

        // Then - the second try ends with the same sentence, once
        const [, left] = await slept(on, '2026-12-02T03:01');
        expect(left).toStrictEqual([{ key: '', says: `${went}; ${stop}` }]);
        expect(on.journal).toStrictEqual(['machinefile.nightly dev machinefile.night-cut', done]);
    });

    test('a file of the project followed by v0.1.0 has its updates alone', async () => {
        // Given - a project file, in v0.1.0's words
        const on = await sleeping({
            files: { Machinefile: 'words: [hello]\n' },
            keys: [hooked(quiet)],
        });
        await followedBefore(on, 'Machinefile');
        await on.night('2026-12-01T12:00');

        // Then - new work waits
        const [ran] = await on.night('2026-12-02T03:00');
        expect(ran).toStrictEqual(['say done']);
        expect(on.journal).toStrictEqual(['machinefile.nightly dev machinefile.night-waits']);
    });
});
