import { settled } from '@spwn/test/double';

import { background } from '../../../../../kernel/confirmation/context.ts';
import {
    bench,
    installing,
    recordOf,
    removal,
    simulates,
} from '../../../__tests__/plugin/bench.ts';
import { walk } from '../../../__tests__/plugin/ownership/walk.adapter.ts';

const tool = '@fleet/tool';
const context = background();

// value: apt brings `tool-data` with `tool`, and prints it as it prints a package of several architectures.
function bringing(before: (one: ReturnType<typeof walk>) => void) {
    const one = walk('apt');
    const { run } = one.dev;
    Object.defineProperty(one.dev, 'run', {
        value: async (...args: Parameters<typeof run>) => {
            if (!args.includes('install') || args.at(-1) !== 'tool=1.0') {
                return await run(...args);
            }
            before(one);
            const pulled = !one.present('tool-data');
            const ran = await run(...args);
            if (pulled) {
                one.dev.held.add('apt:tool-data');
            }
            return {
                ...ran,
                output: `${pulled ? 'Unpacking tool-data:arm64 (1.0) ...\n' : ''}${ran.output}`,
            };
        },
    });
    return one;
}

afterEach(settled);

describe('dependencies', () => {
    test('a package brought with an earlier step installs, and is taken back with it', async () => {
        // Given - tool depends on tool-data, which the same plugin also names
        const one = bringing(() => undefined);
        const [exit, , error] = await one.dev.command(...installing(tool));
        expect([exit, error]).toStrictEqual([0, '']);
        const record = await recordOf(one.dev.shelf, context, tool);
        expect([...(record?.added ?? [])].toSorted()).toStrictEqual(['tool', 'tool-data']);

        // Then - removal takes both copies and leaves the owner’s git
        const [removed] = await one.dev.command(...removal(tool));
        expect([
            removed,
            one.present('tool'),
            one.present('tool-data'),
            one.present('git'),
        ]).toStrictEqual([0, false, false, true]);
    });

    test('a dependency the owner supplied before the step stays the owner’s', async () => {
        // Given - the owner brings tool-data after the last check of the step that depends on it
        const one = bringing((model) => {
            model.supply('tool-data');
        });
        await one.dev.command(...installing(tool));
        const record = await recordOf(one.dev.shelf, context, tool);
        expect(record?.added).toStrictEqual(['tool']);

        // Then - removal takes tool alone and names what it left
        const [, out] = await one.dev.command(...removal(tool));
        expect([one.present('tool'), one.present('tool-data')]).toStrictEqual([false, true]);
        expect(out).toContain('tool-data');
    });

    test('a formula upgraded as a dependency over the owner’s copy grants no receipt', async () => {
        // Given - the owner brings rg after the plan, and pouring jq upgrades it
        const one = walk('formula');
        const other = '@fleet/rg';
        one.beside.set(other, one.file.replace('brew: jq', 'brew: rg'));
        const { run } = one.dev;
        let looks = 0;
        Object.defineProperty(one.dev, 'run', {
            value: async (...args: Parameters<typeof run>) => {
                looks += Number(args.includes('info') && args.at(-1) === 'jq');
                if (looks === 2) {
                    one.supply('rg');
                }
                const ran = await run(...args);
                return args.includes('install') && args.at(-1) === 'jq'
                    ? { ...ran, output: `🍺  /opt/homebrew/Cellar/rg/1.0: 9 files\n${ran.output}` }
                    : ran;
            },
        });
        await one.dev.command(...installing(tool, other));

        // Then - removing both leaves the owner’s formula
        await one.dev.command(...removal(tool, other));
        expect([one.present('jq'), one.present('rg')]).toStrictEqual([false, true]);
    });

    test('a package of the owner’s that came to need ours after the plan stops the removal', async () => {
        // Given - the first simulation saw nothing else, then the owner installs a package that depends on plain
        const { dev, root } = bench();
        await dev.command(...installing('plain'));
        simulates(dev, 'plain');
        root.authorizing = () => {
            dev.answer(
                'Remv owners [2.0]\nRemv plain [1.0]\n',
                0,
                'apt-get',
                '-s',
                'remove',
                'plain',
            );
        };

        // Then - apt is never asked to remove, and the answer names the package in the way
        const [exit, out, error] = await dev.command(...removal('plain'));
        expect([exit === 0, root.held.get('plain')]).toStrictEqual([false, true]);
        expect(root.ran.some((line) => line.startsWith('apt-get remove'))).toBe(false);
        expect(out + error).toContain('owners');
    });
});
