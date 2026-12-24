import { settled } from '@spwn/test/double';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { commit, hooked, quiet, sleeping } from '../__setup__/nights.ts';
import type { Shelf, Sleeping } from '../__setup__/nights.ts';

const nothing = 'Spwn updated what is installed and added nothing new from @studio/dev: ';
const allow = '; run `spwn-next machinefile follow --on dev @studio/dev` to allow it';
const refused = 'machinefile.nightly dev machinefile.night-unpinned';

const shelf = (): Shelf => ({
    '@other/base': { commit, from: 'https://git.test/other', text: 'words: [there]\n' },
    '@studio/dev': { commit, from: 'https://git.test/studio', text: 'words: [hello]\n' },
});

const extended = { commit, from: 'https://git.test/studio', text: 'extends: "@other/base"\n' };

async function shelved(files: Shelf): Promise<Sleeping> {
    return await sleeping({ keys: [hooked(quiet)], shelf: files });
}

// value: the words a night said on the machine, and what it left for a person.
async function slept(on: Sleeping, when: string): Promise<readonly [readonly string[], unknown]> {
    const [ran] = await on.night(when);
    return [ran, await on.left()];
}

// invariant: the night applies a file of a shared source whole, for the sources a person allowed when they followed it.
describe('word', () => {
    afterEach(settled);

    test('a file followed with no word allows nothing until it is followed again', async () => {
        // Given - an association with nothing beside it, and a night on the way
        const on = await shelved(shelf());
        const followed = JSON.stringify({ file: '@studio/dev', nightly: '03:00' });
        await on.dev.remember(background(), 'follows', followed);
        await on.night('2026-12-01T12:00');

        // Then - its updates ran alone, and one follow allows the rest
        const says = `${nothing}Spwn has no word from you for this file${allow}`;
        const waited = await slept(on, '2026-12-02T03:00');
        expect(waited).toStrictEqual([['say done'], [{ key: '', says }]]);
        await on.ask('follow', '@studio/dev');
        const allowed = await slept(on, '2026-12-03T03:00');
        expect(allowed).toStrictEqual([['say done', 'say hello'], undefined]);
        expect(on.journal).toStrictEqual([refused]);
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
    ])('%s waits for a new word', async (_, moved, why) => {
        // Given - a file followed, and applied by a first night
        const files = shelf();
        const on = await shelved(files);
        await on.ask('follow', '@studio/dev', '--nightly', '03:00');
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
        expect(on.journal).toStrictEqual([refused]);
    });

    test.each([
        ['is of no file', '{"file":"","sources":{}}', 'has no word from you for this file'],
        ['cannot be read', '{"file":', 'can no longer read what you allowed'],
        [
            'is of a form this engine does not know',
            '{"file":"@studio/dev","sources":[]}',
            'can no longer read what you allowed',
        ],
    ])('a word that %s allows nothing', async (_, text, why) => {
        // Given - a file followed, whose word is then damaged
        const on = await shelved(shelf());
        await on.ask('follow', '@studio/dev', '--nightly', '03:00');
        await on.night('2026-12-01T12:00');
        await on.dev.remember(background(), 'shares', text);

        // Then - nothing new runs
        const waited = await slept(on, '2026-12-02T03:00');
        expect(waited).toStrictEqual([
            ['say done'],
            [{ key: '', says: `${nothing}Spwn ${why}${allow}` }],
        ]);
    });

    test('a file of the project has its updates alone', async () => {
        // Given - a project file, followed
        const on = await sleeping({
            files: { Machinefile: 'words: [hello]\n' },
            keys: [hooked(quiet)],
        });
        await on.ask('follow', 'Machinefile', '--nightly', '03:00');
        await on.night('2026-12-01T12:00');

        // Then - new work waits
        const [ran] = await on.night('2026-12-02T03:00');
        expect(ran).toStrictEqual(['say done']);
        expect(on.journal).toStrictEqual(['machinefile.nightly dev machinefile.night-waits']);
    });
});
