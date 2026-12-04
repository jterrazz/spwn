import { settled } from '@spwn/test/double';

import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { bench, installing, laid, recordOf, simulates } from '../__setup__/bench.ts';
import type { Bench } from '../__setup__/bench.ts';

const context = background();

// value: the format dpkg-query is asked for, a field of its own between `${` and `}`, written so.
const format = ['--showformat=$', String.raw`{Version}\n`].join('');

const rooted =
    "kind: plugin\nsummary: 'A script run as root.'\napp:\n    needs: [sudo]\n    methods:\n        - os: any\n          script:\n              run: install-it\n";

// value: whether `plugins show` calls a plugin installed on dev.
async function installed(benched: Bench, plugin: string): Promise<boolean> {
    const [, shown] = await benched.dev.command('plugins', 'show', '--on', 'dev', plugin);
    return shown.includes('"installed":true');
}

// value: the key `plugins` carried with the rights of one authorization asked of the proofs' port, as a Machinefile
// carries it; the failure it answers, if any.
async function carriedByKey(benched: Bench, wanted: string): Promise<Error | undefined> {
    const { dev, part, root } = benched;
    const prepared = await part.keys?.[0]?.prepare?.(context, dev, wanted, []);
    const authorized = await root.authorize(context, []);
    const carried = await prepared?.carry?.(given(context), async (ran, step) => {
        const [program = '', ...args] = step.run();
        const done = await authorized.run(ran, { args, program });
        return { exit: done.exit, output: done.output };
    });
    return carried?.[1];
}

describe('begun', () => {
    afterEach(settled);

    test('an install whose guard was killed at its second apt step of three stays begun, is not installed, and the next install runs every step and settles it', async () => {
        // Given - dev, whose port kills the guard of the second step of tool
        const benched = bench();
        const { dev, root, shelf } = benched;
        root.unsupervised = 'apt-get install -y -qq tool-data=1.0';
        const killed = await dev.command(...installing('tool'));
        const begun = await recordOf(shelf, context, 'tool');
        const shownBegun = await installed(benched, 'tool');
        root.unsupervised = '';
        root.ran.splice(0);

        // When - tool is installed again
        const told = await dev.command(...installing('tool'));
        const record = await recordOf(shelf, context, 'tool');
        const shown = await installed(benched, 'tool');

        // Then - begun and not installed after the kill; then every step ran again, and the record is settled
        expect([killed[0], begun?.begun, begun?.added, shownBegun]).toStrictEqual([
            1,
            true,
            ['tool', 'tool-data'],
            false,
        ]);
        expect([told[0], told[2], root.ran, record?.begun, record?.added, shown]).toStrictEqual([
            0,
            '',
            [
                'apt-get update -qq',
                'apt-get install -y -qq tool=1.0',
                'apt-get install -y -qq tool-data=1.0',
                'apt-get install -y -qq git=1.0',
            ],
            undefined,
            ['tool'],
            true,
        ]);
    });

    test('a root script whose guard was killed stays begun, and the next install of the key runs it again without its name', async () => {
        // Given - dev, and a script run as root whose guard is killed
        const benched = bench();
        const { root, shelf } = benched;
        root.library.set('rooted', rooted);
        root.unsupervised = 'sh -c install-it';
        const killed = await carriedByKey(benched, '["rooted"]');
        const begun = await recordOf(shelf, context, 'rooted');
        root.unsupervised = '';
        root.ran.splice(0);

        // When - the key is carried again
        const failed = await carriedByKey(benched, '["rooted"]');
        const record = await recordOf(shelf, context, 'rooted');

        // Then - begun after the kill; then the script ran again as root, and the record is settled
        expect([killed?.message, begun?.begun]).toStrictEqual([
            'plugins.root-unsupervised: dev: system.root-unsupervised: sh',
            true,
        ]);
        expect([failed, root.ran, record?.begun, record?.names]).toStrictEqual([
            undefined,
            ['sh -c install-it'],
            undefined,
            ['install-it'],
        ]);
    });

    test('an install killed at its first step keeps none of the names no step began, so a removal never takes one the owner installed by hand after', async () => {
        // Given - dev, whose port kills the guard of the first step of tool, then the owner installs tool-data by hand
        const benched = bench();
        const { dev, root, shelf } = benched;
        root.unsupervised = 'apt-get install -y -qq tool=1.0';
        await dev.command(...installing('tool'));
        const begun = await recordOf(shelf, context, 'tool');
        root.unsupervised = '';
        root.hold('tool-data', true);
        simulates(dev, 'tool');

        // When - tool is removed
        const told = await dev.command('plugins', 'remove', '--on', 'dev', 'tool', '--yes');
        const record = await recordOf(shelf, context, 'tool');

        // Then - the begun record holds tool alone; the removal took tool, and the owner's tool-data stays
        expect([begun?.begun, begun?.added]).toStrictEqual([true, ['tool']]);
        expect([
            told[0],
            told[2],
            root.asked.at(-1),
            root.held.get('tool-data'),
            record,
        ]).toStrictEqual([0, '', ['apt-get remove -y -qq tool'], true, undefined]);
    });

    test('the key killed at its first apt step keeps its record begun, holding none of the names no step began', async () => {
        // Given - dev, whose port kills the guard of the first step of tool
        const benched = bench();
        const { root, shelf } = benched;
        root.unsupervised = 'apt-get install -y -qq tool=1.0';

        // When - the key is carried for tool
        const failed = await carriedByKey(benched, '["tool"]');
        const record = await recordOf(shelf, context, 'tool');

        // Then - unsupervised, and the record is begun with tool alone
        expect([failed?.message, record?.begun, record?.added]).toStrictEqual([
            'plugins.root-unsupervised: dev: system.root-unsupervised: apt-get',
            true,
            ['tool'],
        ]);
    });

    test('`plugins list` marks a record still begun, and no longer once its install settled', async () => {
        // Given - dev, whose port kills the guard of the second step of tool
        const { dev, root } = bench();
        root.unsupervised = 'apt-get install -y -qq tool-data=1.0';
        await dev.command(...installing('tool'));
        const [, begun] = await dev.command('plugins', 'list', '--on', 'dev');
        root.unsupervised = '';

        // When - tool is installed again, and the machine listed
        await dev.command(...installing('tool'));
        const [, listed] = await dev.command('plugins', 'list', '--on', 'dev');

        // Then - marked begun after the kill, and not once settled
        expect([begun.includes('"begun":true'), listed.includes('"begun"')]).toStrictEqual([
            true,
            false,
        ]);
    });

    test('a move whose new install had its guard killed leaves its record begun, and the next move runs every step and settles it', async () => {
        // Given - tool installed, then moved to apt while the port kills the guard of its second step
        const benched = bench();
        const { dev, root, shelf } = benched;
        await dev.command(...installing('tool'));
        simulates(dev, 'tool');
        root.unsupervised = 'apt-get install -y -qq tool-data=1.0';
        const killed = await dev.command('plugins', 'move', '--on', 'dev', 'tool', '--to', 'apt');
        const begun = await recordOf(shelf, context, 'tool');
        const shownBegun = await installed(benched, 'tool');
        root.unsupervised = '';
        root.ran.splice(0);

        // When - it is moved again
        const told = await dev.command('plugins', 'move', '--on', 'dev', 'tool', '--to', 'apt');
        const record = await recordOf(shelf, context, 'tool');

        // Then - begun and not installed after the kill; then the old copy went, every step ran, and it is settled
        expect([killed[0], begun?.begun, begun?.added, shownBegun]).toStrictEqual([
            1,
            true,
            ['tool', 'tool-data'],
            false,
        ]);
        expect([told[0], told[2], root.ran, record?.begun, record?.added]).toStrictEqual([
            0,
            '',
            [
                'apt-get remove -y -qq tool',
                'apt-get update -qq',
                'apt-get install -y -qq tool=1.0',
                'apt-get install -y -qq tool-data=1.0',
                'apt-get install -y -qq git=1.0',
            ],
            undefined,
            ['tool'],
        ]);
    });

    test('a removal takes only what the manager confirms it holds now: a name dpkg-query answers with no version is not taken', async () => {
        // Given - a record of plain, which dpkg-query knows of with no version
        const { dev, root, shelf } = bench();
        shelf.lay('plain on dev', laid('plain'));
        dev.answer('', 0, 'dpkg-query', '--show', format, 'plain');

        // When - plain is removed
        const told = await dev.command('plugins', 'remove', '--on', 'dev', 'plain', '--yes');
        const record = await recordOf(shelf, context, 'plain');

        // Then - nothing was simulated or removed, and the record is gone
        expect([
            told[0],
            root.asked,
            dev.ran.filter((line) => line.startsWith('apt-get ')),
            record,
        ]).toStrictEqual([0, [], [], undefined]);
    });
});
