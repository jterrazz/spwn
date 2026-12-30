import { match } from '../../../double/src/program.ts';
import { program } from '../../../double/src/programs/lsof/program.ts';
import { settled } from '../../../double/src/settle.ts';
import { same } from '../../../double/src/verify.ts';

const header = 'Filesystem   1024-blocks      Used Available Capacity  Mounted on\n';

const row = '{{device:14}} {{bytes:11}} {{bytes:8}} {{bytes:9}} {{percent:6}}    /\n';

const said = `${header}${row}`;

function listenerFields(): void {
    // Given - the listener emulator declares two possible field lists
    const { scenarios } = program;
    const matches = (field: string) =>
        scenarios.map((scenario) => match(scenario, ['-nP', '-iTCP', '-sTCP:LISTEN', field]));

    // Then - only the two supported flag spellings match and return their own fields
    expect(['-Fn', '-Fnc', '-F', '-Fnt', 'n', '-Fn|-Fnc'].map(matches)).toStrictEqual([
        [{ fields: '-Fn' }],
        [{ fields: '-Fnc' }],
        [undefined],
        [undefined],
        [undefined],
        [undefined],
    ]);
}

describe('shapes', () => {
    afterEach(settled);

    test('a listener read takes only its two declared field choices', listenerFields);

    test('a placeholder stands for one value of its shape, in the width the case gives it', () => {
        // Given - a row of a Mac's df, a device, three sizes and a share, each right where the case puts it
        const printed = `${header}/dev/disk2s1s1    77612960 12342820  15202476    45%    /\n`;

        // Then - the row is the case's, whatever the digits are
        expect([
            same(said, printed),
            same(said, printed.replace('77612960', '88888888').replace('    45%', '   100%')),
        ]).toStrictEqual([true, true]);
    });

    test('a header the case writes exactly is held exactly beside its placeholders', () => {
        // Given - the same row under a header that pads Capacity with one space where the case says two
        const wrong = `Filesystem   1024-blocks      Used Available Capacity Mounted on\n/dev/disk2s1s1    77612960 12342820  15202476    45%    /\n`;

        // Then - the case refuses it
        expect(same(said, wrong)).toBe(false);
    });

    test('a placeholder never matches an empty line, a word, a width it was not given or a whole block', () => {
        // Given - a size column printed empty, a word, a column one space too wide, and two lines where one value stands
        const empty = `${header}/dev/disk2s1s1             12342820  15202476    45%    /\n`;
        const word = `${header}/dev/disk2s1s1    seventy12 12342820  15202476    45%    /\n`;
        const wide = `${header}/dev/disk2s1s1     77612960 12342820  15202476    45%    /\n`;
        const block = `${header}/dev/disk2s1s1    77612960\n12342820  15202476    45%    /\n`;

        // Then - each is refused
        expect([empty, word, wide, block].map((printed) => same(said, printed))).toStrictEqual([
            false,
            false,
            false,
            false,
        ]);
    });

    test('a placeholder with no width stands for digits alone, and a moment keeps its own shape', () => {
        // Given - a count and a moment, and the lines that are neither
        const case1 = 'at {{iso8601}} read {{integer}} times\n';

        // Then - digits match, an empty value and a letter do not
        expect([
            same(case1, 'at 2026-12-02T10:31:09Z read 7 times\n'),
            same(case1, 'at 2026-12-02T10:31:09Z read  times\n'),
            same(case1, 'at 2026-12-02T10:31:09Z read x times\n'),
        ]).toStrictEqual([true, false, false]);
    });

    test('a percent is a share from 0 to 100, and nothing past it', () => {
        // Given - a share in a column of six
        const share = '{{percent:6}}\n';

        // Then - 0 and 100 are shares, 101 and 999 are not
        expect(
            ['    0%', '  100%', '  101%', '  999%'].map((printed) => same(share, `${printed}\n`)),
        ).toStrictEqual([true, true, false, false]);
    });

    test('a decimal is digits, a point and digits, and a load of a Mac is three of them between braces', () => {
        // Given - the load of a Mac as the case says it
        const load = '{ {{decimal:4-5}} {{decimal:4-5}} {{decimal:4-5}} }\n';

        // Then - a load matches in its range of width, a count with no point, a comma or a width past the range does not
        expect([
            same(load, '{ 0.34 0.61 0.65 }\n'),
            same(load, '{ 10.34 0.61 0.65 }\n'),
            same(load, '{ 34 0.61 0.65 }\n'),
            same(load, '{ 0,34 0,61 0,65 }\n'),
            same(load, '{ 100.34 0.61 0.65 }\n'),
        ]).toStrictEqual([true, true, false, false, false]);
    });
});
