import { settled } from '@spwn/test/double';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { bench, installing, recordOf, updating } from '../__setup__/bench.ts';
import type { Bench } from '../__setup__/bench.ts';

const context = background();
const sentence = "summary: 'A tool.'\n";

// value: dev with tool installed on the owner's word, behind apt, its file then as `edit` leaves it.
async function edited(edit: (file: string) => string): Promise<Bench> {
    const benched = bench();
    const { dev, root, shelf } = benched;
    await dev.command(...installing('tool'));
    await shelf.aged(context);
    root.library.set('tool', edit(root.library.get('tool') ?? ''));
    return benched;
}

// value: how many steps the key `plugins` plans for a file that names tool.
async function planned({ dev, part }: Bench): Promise<number | undefined> {
    const key = part.keys?.find((one) => one.name === 'plugins');
    const plan = await key?.prepare?.(context, dev, '["tool"]', []);
    return plan?.steps.length;
}

const refused = [2, '', 'plugins.source-changed: tool'];

// invariant: a plugin is what it does. Its sentence, its title and its comments are read by a person and run nothing, so
// they install nothing again and refuse no night; every other byte that is read keeps the rule of a changed plugin.
describe('words', () => {
    afterEach(settled);

    test.each([
        ['its sentence', (file: string) => file.replace(sentence, "summary: 'Better words.'\n")],
        ['a title', (file: string) => file.replace(sentence, `${sentence}title: Tool\n`)],
        ['a comment', (file: string) => `# what it is for\n${file}`],
    ])('a plugin given %s after its install is not changed', async (_what, edit) => {
        // Given - tool installed, then other words in its file
        const benched = await edited(edit);

        // When - a file that names it is planned, and it is updated by its name
        const steps = await planned(benched);
        const [exit, , error] = await benched.dev.command(...updating('tool'));

        // Then - nothing is installed again, and the update runs
        expect([steps, exit, error]).toStrictEqual([0, 0, '']);
    });

    test.each([
        ['another package', (file: string) => file.replace('tool-data, git', 'git, tool-data')],
        ['a permission', (file: string) => `${file}permissions: [full-disk-access]\n`],
        [
            'other words and a permission',
            (file: string) =>
                `${file.replace(sentence, "summary: 'Better words.'\n")}permissions: [full-disk-access]\n`,
        ],
    ])('a plugin given %s after its install is changed', async (_what, edit) => {
        // Given - tool installed, then a file that does something else
        const { dev, root } = await edited(edit);
        const ran = root.ran.length;

        // When - it is updated by its name
        const told = await dev.command(...updating('tool'));

        // Then - it is refused, and nothing ran
        expect([told, root.ran.length - ran]).toStrictEqual([refused, 0]);
    });

    // invariant: a record made before Spwn kept what a plugin does cannot say that only its words moved.
    test('a record of an earlier engine takes any byte as a change', async () => {
        // Given - tool installed by an engine that kept one digest, then other words in its file
        const { dev, shelf } = await edited((file) => `# what it is for\n${file}`);
        const kept = await recordOf(shelf, context, 'tool');
        for (const [key, row] of await shelf.rows(context)) {
            shelf.lay(key, row.replace(/"runs":"[^"]*",/u, ''));
        }

        // When - it is updated by its name
        const told = await dev.command(...updating('tool'));

        // Then - it is refused as before
        expect(kept?.runs).toMatch(/^sha256:[0-9a-f]{64}$/u);
        expect(told).toStrictEqual(refused);
    });
});
