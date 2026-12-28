import { settled } from '@spwn/test/double';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { document } from '../../../../../plugin/manifest.ts';
import { bench, installing, recordOf, updating } from '../../../__tests__/plugin/bench.ts';
import type { Bench } from '../../../__tests__/plugin/bench.ts';
import { inWorld } from '../../../__tests__/plugin/store.ts';
import { runs } from '../../../internal/application/source.ts';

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

// value: the digest of what a plugin does, of a document that holds this.
function summed(held: object): string {
    const [, root] = document.parse('a', JSON.stringify({ kind: 'plugin', ...held }));
    if (root === null) {
        throw new Error('the document holds nothing');
    }
    return runs(root, []);
}

// value: how many steps the key `plugins` plans for a file that names tool.
async function planned({ dev, part }: Bench): Promise<number | undefined> {
    const key = part.keys?.find((one) => one.name === 'plugins');
    const plan = await key?.prepare?.(context, dev, '["tool"]', []);
    return plan?.steps.length;
}

const refused = [2, '', 'plugins.source-changed: tool'] as const;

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

    // invariant: only the words of the plugin's own file stop counting. What a script holds is run, and its comments are
    // bytes of it, whether it is a file beside the plugin's or written in it.
    test.each([
        ['kept beside its file', '- from: scripts/install.sh'],
        ['written in its file', "- run: 'BODY'"],
    ])('a comment more in a script %s is a change', async (_what, script) => {
        // Given - a plugin installed by its script, and a comment then written in that script
        const name = '@fleet/say';
        const beside = new Map<string, string>();
        const files = new Map<string, string>();
        const writes = (text: string) => {
            files.set('scripts/install.sh', text);
            beside.set(
                name,
                `kind: plugin\nsummary: 'A tool.'\napp:\n    install:\n        script:\n            ${script.replace('BODY', text)}\n              installed-if: { path: ~/.it }\n`,
            );
        };
        writes('echo it');
        const dev = inWorld('linux', { beside, files, store: false });
        const [first] = await dev.command(...installing(name));
        writes('echo it # a word');
        dev.ran.splice(0);

        // When - it is updated by its name
        const told = await dev.command(...updating(name));

        // Then - it is refused until a person confirms it, and the script did not run
        expect([first, told[0], told[2]]).toStrictEqual([0, 2, `plugins.source-changed: ${name}`]);
        expect(dev.ran.filter((line) => line.includes('echo it'))).toStrictEqual([]);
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

    test('the sentences of its items are words too, and nothing else of an item is', () => {
        // Given - a plugin that holds a setting, a check and a skill
        const item = { name: 'a', summary: 'One.' };
        const check = { ...item, fix: 'Do it.', read: ['tool'], values: { summary: 'on' } };
        const skill = { ...item, path: 'skills/a', ref: 'c1', repo: 'owner/a' };
        const setting = { ...item, effect: false };
        const held = {
            checks: [check],
            settings: [setting],
            skills: [skill],
            summary: 'A.',
        };
        const of = (more: Partial<typeof held>) => summed({ ...held, ...more });
        const told = { summary: 'Two.' };

        // Then - other sentences give one digest, and a word that is read or fetched another
        const same = of({
            checks: [{ ...check, ...told, fix: 'Do that.' }],
            settings: [{ ...setting, ...told }],
            skills: [{ ...skill, ...told }],
        });
        expect(same).toBe(of({}));
        expect(of({ checks: [{ ...check, values: { summary: 'off' } }] })).not.toBe(same);
        expect(of({ skills: [{ ...skill, ref: 'c2' }] })).not.toBe(same);
    });
});
