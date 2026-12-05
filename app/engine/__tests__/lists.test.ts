import { libraryPage, openedFile } from '../library.ts';
import { journalPage } from '../lists.ts';

describe('lists', () => {
    test('the Journal is a page of the Machine space that draws what Spwn did, the newest first', () => {
        // Given - a journal that kept a refused create, then a create done
        const answer =
            '{"lines":[{"at":"2026-12-04T13:47:55Z","call":"machines.create","outcome":"refused","failure":"machine.no-image"},{"at":"2026-12-04T13:50:01Z","call":"machines.create","outcome":"done"}],"damaged":[]}';

        // When - its page is drawn
        const drawn = JSON.stringify(journalPage.blocks(answer));

        // Then - it opens the Machine tree under no title, and lists the newest act first
        expect([journalPage.id, journalPage.group, journalPage.space]).toStrictEqual([
            'journal',
            '',
            'machine',
        ]);
        expect(drawn.indexOf('13:50:01')).toBeLessThan(drawn.indexOf('13:47:55'));
        expect(drawn).toContain('{"kind":"badge","text":"Refused","tone":"warn"}');
        expect(drawn).toContain('"text":"machine.no-image"');
    });

    test('the Library is a page of the Machine space that lists every file of yours and of the store', () => {
        // Given - a Library of one file of the owner and one the store ships, the first one open
        const answer = `{"sources":${sources},"opened":[${mine}]}`;

        // When - its page is drawn
        const drawn = JSON.stringify(libraryPage.blocks(answer));

        // Then - it opens the Machine tree under no title, and lists both files by source
        expect([libraryPage.id, libraryPage.group, libraryPage.space]).toStrictEqual([
            'library',
            '',
            'machine',
        ]);
        expect(drawn).toContain('"label":"my-tools"');
        expect(drawn).toContain('"label":"ubuntu-24.04"');
        expect(drawn).toContain('"label":"@spwn"');
    });

    test('the Library is the tree of its files beside the one open, as the demo draws it (D6)', () => {
        // Given - a Library of a plugin of the owner, an image and a plugin of Spwn, the plugin of Spwn open
        const answer = `{"sources":${sources},"opened":[${git}]}`;

        // When - its page is drawn
        const drawn = libraryPage.blocks(answer);

        // Then - one browser: each source, its folders unfolded, each file opening its own page under the Library's;
        // beside, the file open read only, with what names it and its text, and the act that copies it to the owner's
        const [block] = drawn.blocks;
        expect([libraryPage.pattern, libraryPage.opens, drawn.says, drawn.blocks.length]).toStrictEqual([
            'document',
            true,
            'A bare name is a file of yours, @spwn/name ships with Spwn, @source/name is shared',
            1,
        ]);
        expect(block?.kind).toBe('browser');
        if (block?.kind !== 'browser') {
            return;
        }
        expect(
            block.rows.map((row) => [
                row.deep,
                row.label,
                row.small ?? '',
                row.page ?? '',
                row.current,
                row.unfolded,
            ]),
        ).toStrictEqual([
            [0, 'yours', 'your folder', '', false, undefined],
            [1, 'packs/', '', '', false, true],
            [2, 'web-tools', '', 'machine/library/yours/pack/web-tools', false, undefined],
            [1, 'plugins/', '', '', false, true],
            [2, 'my-tools', '', 'machine/library/yours/plugin/my-tools', false, undefined],
            [0, '@spwn', 'built in', '', false, undefined],
            [1, 'plugins/', '', '', false, true],
            [2, 'git', '', 'machine/library/spwn/plugin/git', true, undefined],
            [1, 'images/', '', '', false, true],
            [2, 'ubuntu-24.04', '', 'machine/library/spwn/image/ubuntu-24.04', false, undefined],
        ]);
        expect([block.sought.label, block.none, drawn.none]).toStrictEqual([
            'Find a file',
            'No file has that name, and none holds it.',
            'A file appears here as soon as one is written.',
        ]);
        const { beside } = block;
        expect([beside.label, beside.mark, beside.says]).toStrictEqual([
            'git',
            'plugin',
            'Plugin · @spwn/git · built in',
        ]);
        const acts = JSON.stringify(beside.actions);
        expect([beside.actions.length, ...['"call":"library.copy"', '"label":"Copy to Yours"', '"target":"@spwn/git"', '"asks":{"kind":"none"}'].map((one) => acts.includes(one))]).toStrictEqual([1, true, true, true, true]);
        expect(beside.blocks.map((one) => [one.kind, 'title' in one ? one.title : ''])).toStrictEqual([
            ['notice', 'Read only'],
            ['table', 'Used by'],
            ['code', 'plugins/git.yaml'],
        ]);
        const said = JSON.stringify(beside.blocks);
        expect(['"text":"kind: plugin"', '"label":"web-tools"', '"opens":"machine/library/yours/pack/web-tools"'].map((one) => said.includes(one))).toStrictEqual([true, true, true]);
    });

    test('a file of the owner is open with no notice and no copy, and a Library with no file says so', () => {
        // Given - the owner's plugin open, and a Library that holds nothing
        const open = libraryPage.blocks(`{"sources":${sources},"opened":[${mine}]}`);
        const none = libraryPage.blocks('{"sources":[],"opened":[]}');

        // When - each is read
        const [block] = open.blocks;
        const [empty] = none.blocks;

        // Then - the owner's file says nothing of a copy, and is the current row; the empty Library says it holds none
        expect(block?.kind === 'browser' ? [block.beside.actions, block.beside.blocks.map((one) => one.kind), block.rows.find((row) => row.current)?.label] : []).toStrictEqual([
            [],
            ['words', 'code'],
            'my-tools',
        ]);
        expect(empty?.kind === 'browser' ? [empty.rows, empty.beside.label, none.none] : []).toStrictEqual([
            [],
            '',
            'A file appears here as soon as one is written.',
        ]);
    });

    test('the Library opens the file its page names under it, the first file when it names none, and none it does not hold', () => {
        // Given - the tree of the Library
        const tree = JSON.parse(sources) as Parameters<typeof openedFile>[0];

        // When - the file each name under the Library's page opens is asked
        const opened = ['', 'spwn/plugin/git', 'yours/plugin/my-tools', 'spwn/plugin/none', 'spwn/pack/git', 'yours'].map(
            (one) => openedFile(tree, one),
        );

        // Then - the file of that source, kind and name, the first one for none, and none for a name it does not hold
        expect(opened).toStrictEqual(['web-tools', '@spwn/git', 'my-tools', undefined, undefined, undefined]);
        expect(openedFile([], '')).toBeUndefined();
    });
});

// value: a Library of a plugin of the owner, an image and a plugin of Spwn, as `library list` answers it.
const sources =
    '[{"source":"yours","kinds":[{"kind":"plugin","files":[{"name":"my-tools","summary":"my tools"}]},{"kind":"pack","files":[{"name":"web-tools","summary":"web tools"}]}]},' +
    '{"source":"spwn","kinds":[{"kind":"image","files":[{"name":"@spwn/ubuntu-24.04","summary":"Ubuntu"}]},{"kind":"plugin","files":[{"name":"@spwn/git","summary":"Git"}]}]}]';

// value: the plugin of Spwn, as `library show` answers it, named by a pack of the owner.
const git =
    '{"name":"@spwn/git","source":"spwn","kind":"plugin","path":"plugins/git.yaml","summary":"Git","names":[],"usedBy":["web-tools"],"text":"kind: plugin\\ndescription: Git\\n"}';

// value: the plugin of the owner, as `library show` answers it, named by none.
const mine =
    '{"name":"my-tools","source":"yours","kind":"plugin","path":"/home/me/.spwn/plugins/my-tools.yaml","summary":"my tools","names":[],"usedBy":[],"text":"kind: plugin\\n"}';
