import { absent, already, deleted, find, owners, put, take, taken, written } from '../block.ts';
import type { Mark } from '../block.ts';

const path: Mark = { comment: '#', name: 'path', space: 'setting' };
const shell: Mark = { comment: '#', name: 'path', space: 'plugin' };
const before = "# the owner's own lines\nexport EDITOR=vi\n";
const after = "alias ll='ls -l'\n# his last line\n";
const block =
    '# >>> spwn setting path >>>\nexport PATH=$HOME/bin:$PATH\n# <<< spwn setting path <<<\n';
const wrote = before + block + after;
const bin = 'export PATH=$HOME/bin:$PATH';

function damage(run: () => unknown): string {
    try {
        run();
        return '';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

describe('block', () => {
    test("testTheOwnersLinesAroundABlockAreTheSameBytes: a block replaced, then taken back, leaves the owner's lines as they were", () => {
        // Given - a file of the owner's that holds a block Spwn wrote
        const replaced = put(wrote, path, 'export PATH=$HOME/tools:$PATH', bin);

        // When - the block is replaced, then taken back
        const back = take(replaced[0], path, 'export PATH=$HOME/tools:$PATH');

        // Then - only the block changed, and taken back the file is his bytes again
        expect([replaced, back]).toStrictEqual([
            [before + block.replace('bin', 'tools') + after, written],
            [before + after, taken],
        ]);
    });

    test('testANewBlockLandsAtTheEndAndItsEndMarkerEndsItsLine: a line appended after a new block never breaks it', () => {
        // Given - an empty file, a file that ends its line, and one whose last line has no end
        const files = [
            '',
            'export EDITOR=vi\n',
            '# >>> spwn plugin path >>>\nx\n# <<< spwn plugin path <<<',
        ];

        // When - a block is put in each, and a line appended after it
        const landed = files.map((file) => {
            const [text, outcome] = put(file, path, bin, undefined);
            const appended = `${text}export INSTALLER=1\n`;
            return [
                outcome,
                text.startsWith(file) && (text.endsWith(`\n${block}`) || text === block),
                find(appended, path).there,
            ];
        });

        // Then - each lands at the end, after a line end, and stays whole
        expect(landed).toStrictEqual(files.map(() => [written, true, true]));
    });

    test('testTwoSpacesOfOneNameNeverTouchEachOther: a block of a setting and one of a plugin of one name stay apart', () => {
        // Given - a file that holds a plugin's block of the name path
        const theirs =
            '# >>> spwn plugin path >>>\neval "$(brew shellenv)"\n# <<< spwn plugin path <<<\n';

        // When - a setting's block of that name is put, then the plugin's taken back
        const [beside] = put(theirs, path, bin, undefined);
        const back = take(beside, shell, 'eval "$(brew shellenv)"');

        // Then - each touched its own block alone
        expect([beside, back]).toStrictEqual([theirs + block, [block, taken]]);
    });

    test.each([
        [
            '# >>> spwn setting path >>>\na\n# >>> spwn setting path >>>\nb\n# <<< spwn setting path <<<\n',
            'its start at line 1 is met again at line 3, before its end',
        ],
        [
            'a\n# <<< spwn setting path <<<\n',
            'its end at line 2 has no start: the line `# >>> spwn setting path >>>` is missing before it',
        ],
        [
            'a\nb\n# >>> spwn setting path >>>\nc\n',
            'its start at line 3 never ends: the line `# <<< spwn setting path <<<` is missing after it',
        ],
        [`${block}x\n${block}`, 'a second block starts at line 5'],
        [
            '# >>> spwn setting path >>>\na\n# >>> spwn setting path',
            'its start at line 1 never ends: the line `# <<< spwn setting path <<<` is missing after it',
        ],
    ])('testDamageIsSaidByItsLines: %j', (file, want) => {
        // Given - a file whose markers do not pair
        const said = `the block setting path is damaged: ${want}`;

        // When - it is read, put in and taken back from
        const refused = [
            damage(() => find(file, path)),
            damage(() => put(file, path, 'y', undefined)),
            damage(() => take(file, path, 'a')),
        ];

        // Then - each is refused by its lines
        expect(refused).toStrictEqual([said, said, said]);
    });

    test('testABlockTheOwnerHoldsIsLeftAndSaid: an edited, unrecorded or deleted block is his, left and said', () => {
        // Given - the owner's file edited, rewritten and emptied in each way a block becomes his
        const edited = wrote.replace('bin', 'mine');
        const cases: readonly (readonly [string, string | undefined])[] = [
            [edited, bin],
            [wrote.replace('bin', 'new'), undefined],
            [wrote, undefined],
            [before + after, bin],
            ['', bin],
        ];

        // When - a new value is put in each, and the edited and the deleted ones are taken back
        const putting = cases.map(([file, last]) =>
            put(file, path, 'export PATH=$HOME/new:$PATH', last),
        );
        const taking = [take(edited, path, bin), take(before + after, path, bin)];

        // Then - nothing is written, and each says what became of it
        expect([putting, taking]).toStrictEqual([
            [
                [edited, owners],
                [wrote.replace('bin', 'new'), already],
                [wrote, owners],
                [before + after, deleted],
                ['', deleted],
            ],
            [
                [edited, owners],
                [before + after, absent],
            ],
        ]);
    });

    test('a block whose lines an editor ended with CRLF is still the one Spwn wrote, and never lands twice', () => {
        // Given - the whole file saved again with CRLF line ends, and one whose word was edited too
        const saved = wrote.replaceAll('\n', '\r\n');
        const edited = saved.replace('bin', 'mine');

        // Then - it is found, replaced and taken back once, and an edited word is still the owner's
        expect(put(saved, path, bin, bin)).toStrictEqual([saved, already]);
        expect(put(saved, path, 'new', bin)[0].match(/>>> spwn/gu)).toHaveLength(1);
        expect(take(saved, path, bin)[0]).toBe((before + after).replaceAll('\n', '\r\n'));
        expect([put(edited, path, 'new', bin)[1], take(edited, path, bin)[1]]).toStrictEqual([
            owners,
            owners,
        ]);
    });
});
