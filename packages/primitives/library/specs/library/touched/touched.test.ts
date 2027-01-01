import { background } from '@spwn/core/kernel/confirmation/context';

import { changing, refusal, world } from '../../../__tests__/library/world.ts';
import type { Following, Verdict } from '../../../internal/application/gateway/gateways.ts';

const context = background();
const pack = changing('@fleet/tools-base', { add: ['@spwn/git'] });

const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);

function followed(...followers: Awaited<ReturnType<Following>>): Following {
    return async () => await Promise.resolve(followers);
}

// value: the steps of a plan that say what the change touches, without the lines it writes.
async function toldBy({ library }: ReturnType<typeof world>): Promise<readonly string[]> {
    const { steps } = await library.changing(context, pack);
    return steps.filter((step) => !step.startsWith('Add line'));
}

describe('touched', () => {
    test('a file nobody can read, and what extends it, are named with the machines that follow them', async () => {
        // Given - a parent being edited, a file that extends it, and a machine on each of three files
        const given = world({
            following: followed(
                { file: '@fleet/api', machine: 'one' },
                { file: '@fleet/web', machine: 'two' },
                { file: '@fleet/base', machine: 'three' },
            ),
        });
        given.fleet.files.set(
            'machinefiles/api.yaml',
            bytes("kind: machinefile\nsummary: Api.\nextends: '@fleet/web'\n"),
        );
        given.fleet.files.set(
            'machinefiles/web.yaml',
            bytes("extends: '@fleet/base'\nplugins: [\n"),
        );

        // When - a change of a pack its parent lists is foretold
        const said = await toldBy(given);

        // Then - what is sure and what is not are told apart
        expect(said).toStrictEqual([
            'Machinefiles it touches: @fleet/base',
            'Machines that follow one, none changed until you apply: three',
            'These files cannot be read, and may name it too: torn, @fleet/web',
            'These build on a file nobody can read, and may reach it too: @fleet/api',
            'These machines may follow it too, nobody can read what they follow: one, two',
        ]);

        // Then - the page of the parent names both too, apart from what surely touches it
        const shown = await given.library.show(context, { name: '@fleet/base' });
        expect(shown).toMatchObject({
            touches: [],
            unsure: ['torn', '@fleet/web', '@fleet/api'],
            usedBy: [],
        });
    });

    test('a machine whose record nobody can read is named', async () => {
        // Given - one machine read and one not
        const given = world({
            following: followed(
                { file: '@fleet/base', machine: 'one' },
                { file: '', machine: 'two', unread: true },
            ),
        });

        // When - a change is foretold
        const said = await toldBy(given);

        // Then - the second is said to be unsure, never left out
        expect(said).toContain('Machines that follow one, none changed until you apply: one');
        expect(said).toContain(
            'These machines may follow it too, nobody can read what they follow: two',
        );
    });

    test('a file of a project is followed through its parents, and named when they cannot be read', async () => {
        // Given - three machines on files of a project: one reaches the pack, one does not, one cannot be read
        const verdicts = new Map<string, Verdict>([
            ['/app/far.yaml', { given: new Map(), reached: ['/app/far.yaml'], refused: [] }],
            [
                '/app/lost.yaml',
                { given: new Map(), reached: [], refused: ['torn'], unread: '@fleet/web' },
            ],
            [
                '/app/near.yaml',
                { given: new Map(), reached: ['/app/near.yaml', '@fleet/base'], refused: [] },
            ],
        ]);
        const given = world({
            following: followed(
                { file: '/app/far.yaml', machine: 'far' },
                { file: '/app/lost.yaml', machine: 'lost' },
                { file: '/app/near.yaml', machine: 'near' },
            ),
            verdict: (file) => verdicts.get(file),
        });

        // When - a change of the pack its parent lists is foretold
        const said = await toldBy(given);

        // Then - the first is left out, the last is touched, and the one nobody can read is named
        expect(said).toContain('Machines that follow one, none changed until you apply: near');
        expect(said).toContain(
            'These machines may follow it too, nobody can read what they follow: lost',
        );
    });

    test('a source that cannot be read is named', async () => {
        // Given - a shared folder that is away beside the one that changes
        const given = world({ away: true });

        // When - a change is foretold
        const said = await toldBy(given);

        // Then - its name is there, in the plan and on the page of the file
        expect(said).toContain('These sources cannot be read, and may name it too: away');
        const shown = await given.library.show(context, { name: '@fleet/tools-base' });
        expect(shown.unread).toStrictEqual(['away']);
    });

    test('a machine on a file of a source that cannot be read is named, and one on a file that is gone is not', async () => {
        // Given - a shared folder that is away, and a machine on a file of each folder
        const given = world({
            away: true,
            following: followed(
                { file: '@away/web', machine: 'one' },
                { file: '@fleet/gone', machine: 'two' },
            ),
        });

        // When - a change is foretold
        const said = await toldBy(given);

        // Then - the first alone may follow it
        expect(said).toContain(
            'These machines may follow it too, nobody can read what they follow: one',
        );
    });

    test('a piece that is not in the file is said so when it is dropped', async () => {
        // Given - a file that does not list git
        const { library, yours } = world();
        const before = yours.text('machinefiles/dev.yaml');

        // When - lint is dropped from it
        const asked = library.change(context, changing('dev', { drop: ['@fleet/lint'] }));

        // Then - it says which piece is not in which file, and nothing is written
        await expect(asked).rejects.toThrow('@fleet/lint is not in dev');
        await expect(refusal(asked)).resolves.toBe('library.value-refused');
        expect(yours.text('machinefiles/dev.yaml')).toBe(before);
    });

    test('a long file says the lines that differ and no other', async () => {
        // Given - a pack of four thousand lines of comments
        const given = world();
        const long = Array.from({ length: 4000 }, (_none, at) => `# line ${String(at)}`);
        const text = `kind: pack\nsummary: Base tools.\n${long.join('\n')}\nplugins:\n  - lint\n`;
        given.fleet.files.set('packs/tools-base.yaml', bytes(text));

        // When - a plugin is added at its end
        const answer = await given.library.change(context, pack);

        // Then - that line alone is told
        expect(answer.lines).toStrictEqual([{ is: "  - '@spwn/git'", line: 4005 }]);
    });
});
