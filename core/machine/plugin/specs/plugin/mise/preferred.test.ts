import { settled } from '@spwn/test/double';

import { strict } from '../../../../../extension/strict.ts';
import { planned } from '../../../contract/documents.ts';
import { installing } from '../__setup__/asked.ts';
import { following, inWorld, planOf } from '../__setup__/store.ts';

const node = '@spwn/node';

// value: a machine of the world that holds what is given, whose file names what is given under `plugins`.
function holding(os: 'linux' | 'macos', held: readonly string[], file?: string) {
    const dev = inWorld(
        os,
        undefined,
        undefined,
        file === undefined ? undefined : following({ plugins: file }),
    );
    for (const one of ['path:/usr/lib/aarch64-linux-gnu/libatomic.so.1', ...held]) {
        dev.held.add(one);
    }
    return dev;
}

// value: the steps that install Node or a library for it, of its plan on that machine, and the refusal when there is one.
async function stepsOn(dev: ReturnType<typeof holding>) {
    const [exit, answer, refusal] = await planOf(dev, node);
    const steps = exit === 0 ? strict(answer, planned).steps : [];
    return { does: steps.map((step) => step.does).filter((does) => /\bnode/u.test(does)), refusal };
}

const byMise = `install node (24.1.0) with mise for ${node}`;

describe('preferred', () => {
    afterEach(settled);

    test('a Linux with no Node installs it by mise, and brings mise when it lacks it', async () => {
        // Given - a Linux that holds mise, and one that does not
        const [with_, without] = [holding('linux', ['mise']), holding('linux', [])];

        // When - Node is planned on each
        const [there, brought] = [await stepsOn(with_), await stepsOn(without)];

        // Then - mise installs it on both
        expect(there.does).toStrictEqual([byMise]);
        expect(brought.does).toStrictEqual([
            `install node with mise for ${node}, checked once mise is installed`,
        ]);
    });

    // invariant: a copy a person has, whatever put it there, is never replaced, and no second one comes beside it.
    test.each([
        ['by hand', 'node:v20.11.0'],
        ['by nvm, which only their own shell finds', 'nvm:v18.20.0'],
        ['by apt', 'apt:nodejs'],
    ])('a Node a person installed %s stays, and nothing is planned', async (_how, held) => {
        // Given - a Linux with that Node
        const dev = holding('linux', ['mise', held]);

        // When - Node is planned
        const { does, refusal } = await stepsOn(dev);

        // Then - nothing is
        expect([does, refusal]).toStrictEqual([[], '']);
    });

    test('a Node a person installed asks for no library either', async () => {
        // Given - a Linux with a Node by hand and without the library
        const dev = holding('linux', ['mise', 'node:v20.11.0']);
        dev.held.delete('path:/usr/lib/aarch64-linux-gnu/libatomic.so.1');

        // When - Node is planned
        const [, answer] = await planOf(dev, node);

        // Then - the plan holds no step
        expect(strict(answer, planned).steps).toStrictEqual([]);
    });

    test("apt's Node of an older Spwn is kept by apt", async () => {
        // Given - a Node Spwn installed by apt, as its file asked then
        const dev = holding('linux', ['mise'], `[{"name":"${node}","via":"apt"}]`);
        const [installed] = await dev.command(...installing(node));

        // When - the same machine is planned
        const { does } = await stepsOn(dev);

        // Then - it is there by apt, and nothing moves
        expect([installed, dev.held.has('apt:nodejs')]).toStrictEqual([0, true]);
        expect(does).toStrictEqual([]);
    });

    test.each([
        ['apt', `[{"name":"${node}","via":"apt"}]`, `install nodejs (1.0) with apt for ${node}`],
        [
            'a version',
            `[{"name":"${node}","version":"22"}]`,
            `install node (22.24.0) with mise for ${node}`,
        ],
    ])('a file that names %s decides alone, beside any other Node', async (_way, file, step) => {
        // Given - a Linux with a Node by hand, whose file says how Node is installed
        const dev = holding('linux', ['mise', 'node:v20.11.0'], file);

        // When - Node is planned
        const { does } = await stepsOn(dev);

        // Then - it is installed as the file says
        expect(does).toStrictEqual([step]);
    });

    test('a Mac still installs it by Homebrew, asking no shell', async () => {
        // Given - a Mac that holds mise too
        const mac = holding('macos', ['mise']);

        // When - Node is planned
        const { does } = await stepsOn(mac);

        // Then - Homebrew installs it
        expect(does).toHaveLength(1);
        expect(does[0]).toContain('install the formula node ');
        expect(mac.ran.some((words) => words.includes('command -v node'))).toBe(false);
    });

    test('a shell that does not answer refuses the plan, and says how to go on', async () => {
        // Given - a Linux whose account's own shell never answers
        const dev = holding('linux', ['mise', 'shell-silent']);

        // When - Node is planned
        const { refusal } = await stepsOn(dev);

        // Then - it is refused, for a Node may be there
        expect(refusal).toContain('plugins.shell-unanswered: ');
        expect(refusal).toContain('via: mise');
    });
});
