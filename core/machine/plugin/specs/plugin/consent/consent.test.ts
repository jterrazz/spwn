import { settled } from '@spwn/test/double';

import type { Prepared } from '../../../../../extension/key.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { bench, installing, recordOf, updating } from '../__setup__/bench.ts';
import type { Bench } from '../__setup__/bench.ts';

const context = background();

const keys =
    "settings:\n    - name: keys\n      summary: 'Keys.'\n      files:\n          - from: keys\n            to: ~/.config/tool/keys\n";

// value: the mark a step of a plugin planned again by the key carries, with the plugin's sum now.
const mark = /; changed since its install, its sum now (?<sum>sha256:[0-9a-f]{64})$/u;

// value: the sums the steps of tool's plan carry in their mark, one per step, none for a step unmarked.
function marksOf(prepared: Prepared): readonly string[] {
    return prepared.steps
        .filter((step) => step.does().includes(' for tool'))
        .map((step) => mark.exec(step.does())?.groups?.sum ?? '');
}

// value: whether every step of tool's plan is marked changed since its install with one sum, which is not the one its
// record holds: `marked`, or the marks read.
function markedOver(prepared: Prepared, recorded: string): string {
    const marks = marksOf(prepared);
    const one = new Set(marks);
    return marks.length > 0 && one.size === 1 && !one.has('') && !one.has(recorded)
        ? 'marked'
        : marks.join(',');
}

// value: what an update and the key `plugins` answer for tool on dev, and how many commands root ran since `ran`: the
// key's plan read as marked, or its refusal.
async function answers(benched: Bench, ran: number): Promise<readonly unknown[]> {
    const { dev, part, root, shelf } = benched;
    const record = await recordOf(shelf, context, 'tool');
    const recorded = record?.source ?? '';
    const updated = await dev.command(...updating('tool'));
    const keyed = await part.keys?.[0]?.prepare?.(context, dev, '["tool"]', []).then(
        (prepared) => markedOver(prepared, recorded),
        (error: unknown) => (error instanceof Error ? error.message : ''),
    );
    return [updated, keyed, root.ran.length - ran];
}

const changed = [[2, '', 'plugins.source-changed: tool'], 'marked', 0];

// value: the sum the key's plan of tool marks its steps with, once the Library gives its installed file with `added`
// in it.
async function sumAfter(added: string): Promise<string> {
    const { dev, part, root } = bench();
    await dev.command(...installing('tool'));
    root.library.set('tool', `${root.library.get('tool') ?? ''}${added}`);
    const prepared = await part.keys?.[0]?.prepare?.(context, dev, '["tool"]', []);
    return prepared === undefined ? '' : (marksOf(prepared)[0] ?? '');
}

describe('consent', () => {
    afterEach(settled);

    test.each([
        ['a setting that puts a file on the machine', keys],
        [
            'a skill taken from a repository',
            "skills:\n    - name: lore\n      summary: 'Lore.'\n      repo: someone/lore\n      path: lore\n      ref: 0123456789abcdef0123456789abcdef01234567\n",
        ],
        ['a permission it asks for', 'permissions: [full-disk-access]\n'],
        ['a plugin it requires', 'requires: [plain]\n'],
        [
            'a service of the host',
            'provides: [tool]\nservice:\n    entry: [node, index.js, mcp-serve]\n',
        ],
        ['a line no reading of it keeps', '# one byte more\n'],
    ])(
        'a plugin given %s after its install answers source-changed to an update, is planned again by the key marked with its new sum, and runs nothing',
        async (_what, added) => {
            // Given - tool installed, then the Library gives its file with more in it
            const benched = bench();
            const { dev, root } = benched;
            root.files.set('tool/keys', 'one');
            await dev.command(...installing('tool'));
            root.library.set('tool', `${root.library.get('tool') ?? ''}${added}`);

            // When - it is updated, then the key is prepared for it
            const got = await answers(benched, root.ran.length);

            // Then - the update refused as changed at its source, the key's plan marked, and no manager ran
            expect(got).toStrictEqual(changed);
        },
    );

    test.each([
        [
            'lands elsewhere',
            ({ root }: Bench): void => {
                const now = (root.library.get('tool') ?? '').replace(
                    '~/.config/tool/keys',
                    '~/.config/tool/other',
                );
                root.library.set('tool', now);
            },
        ],
        [
            'holds other bytes in the store',
            ({ root }: Bench): void => {
                root.files.set('tool/keys', 'two');
            },
        ],
    ])(
        'a plugin whose setting holds a file that %s since its install answers source-changed to an update, is planned again by the key marked with its new sum, and runs nothing',
        async (_what, change) => {
            // Given - tool installed with a setting that puts a file on the machine, then that file changed
            const benched = bench();
            const { dev, root } = benched;
            root.library.set('tool', `${root.library.get('tool') ?? ''}${keys}`);
            root.files.set('tool/keys', 'one');
            const installed = await dev.command(...installing('tool'));
            change(benched);

            // When - it is updated, then the key is prepared for it
            const got = await answers(benched, root.ran.length);

            // Then - installed first; then the update refused, the key's plan marked, and no manager ran
            expect([installed[0], ...got]).toStrictEqual([0, ...changed]);
        },
    );

    test('two changes that alter no step of a plugin, a permission and a plugin it requires, mark its steps with two sums, so the plan names the bytes consented to', async () => {
        // Given - tool installed twice, once given a permission, once a plugin it requires
        const permission = await sumAfter('permissions: [full-disk-access]\n');
        const required = await sumAfter('requires: [plain]\n');

        // When - the sums of both plans are read
        const sums = [permission, required];

        // Then - each a sum, and not the same
        expect([
            sums.every((one) => one.startsWith('sha256:')),
            permission === required,
        ]).toStrictEqual([true, false]);
    });

    test('a plugin that declares a file the store does not hold is refused as unfit before anything runs, since its bytes cannot be consented to', async () => {
        // Given - tool with a setting whose file the store does not hold
        const { dev, root, shelf } = bench();
        root.library.set('tool', `${root.library.get('tool') ?? ''}${keys}`);

        // When - it is installed on the owner's word
        const told = await dev.command(...installing('tool'));
        const rows = await shelf.rows(context);

        // Then - refused in its sentence; nothing was recorded or asked of root
        expect([told, [...rows.keys()], root.asked]).toStrictEqual([
            [
                2,
                '',
                'plugins.unfit: tool: its file "keys" is read neither from the store nor from the folder beside the plugin\'s file in its source, so what it puts on a machine cannot be consented to',
            ],
            [],
            [],
        ]);
    });
});
