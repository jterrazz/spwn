import { settled } from '@spwn/test/double';

import { comparing, withDocuments } from '../../../../../extension/filed.ts';
import { withheld } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { installing } from '../../../__tests__/plugin/asked.ts';
import { following, inWorld } from '../../../__tests__/plugin/store.ts';

const plugin = '@fleet/tool';
const tool =
    "kind: plugin\nsummary: 'A tool.'\nprovides:\n    - tool\napp:\n    install:\n        mise: tool\n";
const wanted = JSON.stringify([plugin]);

// value: an Ubuntu that holds mise and what is given, whose file names the tool.
function ubuntu(...held: readonly string[]) {
    const beside = new Map([[plugin, tool]]);
    const dev = inWorld(
        'linux',
        { beside, store: true },
        new Map(),
        following({ plugins: wanted }),
    );
    for (const one of ['mise', ...held]) {
        dev.held.add(one);
    }
    return dev;
}

// value: what the file plans on the machine, in the context given: what each step does, and what is said beside.
async function planned(dev: ReturnType<typeof ubuntu>, context: Context) {
    const key = (dev.part.keys ?? []).find((one) => one.name === 'plugins');
    const filed = withDocuments(context, new Map([['plugins', wanted]]), new Map());
    const prepared = await key?.prepare?.(filed, dev, wanted, []);
    return [(prepared?.steps ?? []).map((step) => step.does()), prepared?.notices ?? []];
}

describe('linked', () => {
    afterEach(settled);

    // invariant: a tool installed before its commands were linked is found by the next apply, with no install again; the
    // machine is in order meanwhile, so a listing and a night say nothing of it.
    test('a tool from before the links has one step by day, and none for a listing or a night', async () => {
        // Given - a tool Spwn installed, whose commands have no link
        const dev = ubuntu();
        await dev.command(...installing(plugin));
        dev.held.add('mise-unlinked:tool');

        // When - its file is planned by day, read to compare, and planned by a night
        const day = await planned(dev, background());
        const listing = await planned(dev, comparing(background()));
        const night = await planned(dev, withheld(background()));

        // Then - the day alone has the step
        const step = `link the commands of tool in ~/.local/bin for ${plugin}, where a shell finds them`;
        expect([day, listing, night]).toStrictEqual([
            [[step], []],
            [[], []],
            [[], []],
        ]);
    });

    test('the step runs with the next install, and is not planned again', async () => {
        // Given - the same machine
        const dev = ubuntu();
        await dev.command(...installing(plugin));
        dev.held.add('mise-unlinked:tool');

        // When - the plugin is installed again
        const [exit] = await dev.command(...installing(plugin));

        // Then - nothing is left to do
        const after = await planned(dev, background());
        expect([exit, after]).toStrictEqual([0, [[], []]]);
    });

    test('a command whose name is taken is said in the plan', async () => {
        // Given - a file of the person's by the name of the tool's command
        const dev = ubuntu('taken:tool');

        // When - the file is planned
        const [steps, says] = await planned(dev, background());

        // Then - the tool installs, and the plan says which file its name starts
        expect([steps?.length, says]).toStrictEqual([
            1,
            [
                `${plugin}: ~/.local/bin/tool is already another file, which Spwn leaves: the tool installs, and typing tool there runs that file`,
            ],
        ]);
    });

    test('a package of Bun from before the links has one step too, which the next install runs', async () => {
        // Given - a package Spwn installed by Bun, whose command has no link
        const dev = inWorld(
            'linux',
            { beside: new Map([[plugin, tool.replace('mise: tool', 'bun: tool')]]), store: true },
            new Map(),
            following({ plugins: wanted }),
        );
        dev.held.add('bun');
        await dev.command(...installing(plugin));
        dev.held.add('bun-unlinked:tool');

        // When - its file is planned, then the plugin installed again
        const before = await planned(dev, background());
        await dev.command(...installing(plugin));
        const after = await planned(dev, background());

        // Then - one step links it, once
        const step = `link the commands of tool in ~/.local/bin for ${plugin}, where a shell finds them`;
        expect([before, after]).toStrictEqual([
            [[step], []],
            [[], []],
        ]);
    });
});
