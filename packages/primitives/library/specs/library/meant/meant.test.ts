import { background } from '@spwn/core/kernel/confirmation/context';
import { held } from '@spwn/core/kernel/failure/failure';

import { world } from '../../../__tests__/library/world.ts';
import type { NewInput } from '../../../contract/inputs.ts';
import { shown } from '../../../internal/domain/hidden.ts';

const context = background();

const draft = (text: string, name = '@fleet/draft'): NewInput => ({
    kind: 'machinefile',
    name,
    seen: '',
    text,
});

async function refusedBy(asking: Promise<unknown>): Promise<string> {
    try {
        await asking;
        return 'none';
    } catch (error) {
        return held(error)?.message ?? String(error);
    }
}

const at = (point: number): string => String.fromCodePoint(point);

describe('meant', () => {
    test.each([
        ['a bell', 0x07, 'U+0007'],
        ['a soft hyphen', 0xad, 'U+00AD'],
        ['an Arabic letter mark', 0x06_1c, 'U+061C'],
        ['a zero width space', 0x20_0b, 'U+200B'],
        ['a joiner outside an emoji', 0x20_0d, 'U+200D'],
        ['a left-to-right mark', 0x20_0e, 'U+200E'],
        ['a right-to-left mark', 0x20_0f, 'U+200F'],
        ['a line separator', 0x20_28, 'U+2028'],
        ['a right-to-left override', 0x20_2e, 'U+202E'],
        ['a word joiner', 0x20_60, 'U+2060'],
        ['a left-to-right isolate', 0x20_66, 'U+2066'],
        ['the end of an isolate', 0x20_69, 'U+2069'],
        ['a Hangul filler', 0x31_64, 'U+3164'],
        ['a variation selector outside an emoji', 0xfe_0f, 'U+FE0F'],
        ['a byte order mark', 0xfe_ff, 'U+FEFF'],
        ['an annotation anchor', 0xff_f9, 'U+FFF9'],
        ['a tag', 0xe_00_41, 'U+E0041'],
    ])(
        'a text that holds %s is refused, with its line and its code',
        async (_what, point, code) => {
            // Given - a draft whose third line hides one character
            const { library } = world();
            const text = `kind: machinefile\nsummary: Web.\n# a${at(point)}b\n`;
            const said = await refusedBy(library.making(context, draft(text)));

            // Then - it is named, and the same character of a file that is inherited is shown by its code
            expect(said).toBe(
                `library.invalid: @fleet/draft: line 3: it holds a character nobody sees, ${code}`,
            );
            expect(shown(`a${at(point)}b`)).toBe(`a${code}b`);
        },
    );

    test.each([
        ['a family', '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}'],
        ['a heart', '\u2764\uFE0F'],
        ['a cook of one colour', '\u{1F468}\u{1F3FD}\u200D\u{1F373}'],
        ['a key', '1\uFE0F\u20E3'],
    ])('an emoji is no hidden character: %s', async (_what, emoji) => {
        // Given - a draft whose summary holds one
        const { fleet, library } = world();
        const text = `kind: machinefile\nsummary: 'Web ${emoji}.'\n`;
        await library.new(context, draft(text));

        // Then - it is written as it was given, and a sentence says it as it is
        expect(fleet.text('machinefiles/draft.yaml')).toBe(text);
        expect(shown(`Web ${emoji}.`)).toBe(`Web ${emoji}.`);
    });

    test('the lines of Windows are said to be that, and not a character nobody sees', async () => {
        // Given - a draft saved there
        const { library } = world();
        const text = 'kind: machinefile\r\nsummary: Web.\r\n';
        const said = await refusedBy(library.making(context, draft(text)));

        // Then - the refusal says what to do
        expect(said).toBe(
            'library.invalid: @fleet/draft: line 1: its lines end as on Windows: save it with the line ends of a Mac (LF)',
        );
    });

    test('every base is named, and a hidden character one gives is shown by its code', async () => {
        // Given - a base whose image turns what follows it around
        const image = { from: '@fleet/base', name: `@spwn/${at(0x20_2e)}ubuntu` };
        const parts = {
            extends: ['@fleet/base', '@fleet/more'],
            image,
            others: [],
            packs: [],
            plugins: [],
        };
        const { library } = world({
            verdict: () => ({
                given: new Map(),
                parts: async () => await Promise.resolve(parts),
                reached: [],
                refused: [],
            }),
        });
        const { steps } = await library.making(
            context,
            draft('kind: machinefile\nsummary: Web.\n'),
        );

        // Then - the plan holds its code, and not the character
        expect(steps).toContain('Base: @fleet/base; @fleet/more');
        expect(steps).toContain('Image: @spwn/U+202Eubuntu, from @fleet/base');
    });

    test('a script that takes back an install is kept for what ships', async () => {
        // Given - a plugin that names one
        const { fleet, library } = world();
        const text =
            'kind: plugin\nsummary: Lint.\napp:\n  install:\n    script:\n      - from: scripts/install.sh\n        removed-by: scripts/remove.sh\n';
        const before = [...fleet.files.keys()];
        const said = await refusedBy(
            library.new(context, { ...draft(text), kind: 'plugin', name: '@fleet/mine' }),
        );

        // Then - it is refused, and nothing is written
        expect(said).toContain('`removed-by` is kept for the plugins that ship inside Spwn');
        expect([...fleet.files.keys()]).toStrictEqual(before);
    });

    test.each([
        ['another fault', undefined, 'packs: is refused'],
        ['another name', '@fleet/other', 'packs: is refused'],
        ['the same word in another source', '@fleet/tools', 'packs: is refused'],
    ])('a missing name excuses no refusal about %s', async (_what, absent, reason) => {
        // Given - a draft that names a pack nobody holds, refused for something else
        const { library } = world({
            ...(absent === undefined ? {} : { absent }),
            judge: (raw) => (raw.includes('@away/') ? ['packs: is refused'] : []),
        });
        const text = "kind: machinefile\nsummary: Web.\npacks: ['@away/tools']\n";
        const said = await refusedBy(library.making(context, draft(text)));

        // Then - it is refused
        expect(said).toBe(`library.value-refused: @fleet/draft: line 3: ${reason}`);
    });

    test('a fault a missing name hid is said, whatever key names it', async () => {
        // Given - a judge that stops at the missing names, and then at the size
        const { library } = world({
            absent: '@away/base',
            judge: (raw) => [raw.includes('@away/') ? 'no file: @away/base' : 'size: is too much'],
        });
        const names = "extends: '@away/base'\nplugins: [lint, { name: '@away/node' }]\n";
        const text = `kind: machinefile\nsummary: Web.\n${names}size: { cpus: 900 }\n`;
        const said = await refusedBy(library.making(context, draft(text)));

        // Then - the line is that of the text given
        expect(said).toBe('library.value-refused: @fleet/draft: line 5: size: is too much');
    });

    test('two files asked at once under one name leave one, whatever their kinds', async () => {
        // Given - a pack, a plugin and a copy that want the same name
        const { fleet, library } = world();
        const web = 'kind: machinefile\nsummary: Web.\n';
        const plugin = draft('kind: plugin\nsummary: Web.\n', '@fleet/twin');
        const pack = draft('kind: pack\nsummary: Web.\n', '@fleet/twin');
        const making = [
            library.new(context, { ...plugin, kind: 'plugin' }),
            library.new(context, { ...pack, kind: 'pack' }),
            library.copy(context, { name: '@fleet/lint', 'new-name': '@fleet/twin' }),
            library.new(context, draft(web, '@fleet/next')),
        ];
        const asked = await Promise.all(making.map(refusedBy));

        // Then - the first is made, the two others are told, and the next name is not held back
        expect(asked.toSorted()).toStrictEqual([
            'library.exists: @fleet/twin',
            'library.exists: @fleet/twin',
            'none',
            'none',
        ]);
        expect([...fleet.files.keys()].filter((one) => one.includes('twin'))).toHaveLength(1);
    });
});
