import { settled } from '@spwn/test/double';

import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { bench, installing, laid, recordOf, removal, simulates } from '../__setup__/bench.ts';
import type { Bench } from '../__setup__/bench.ts';

const context = background();

// value: the format dpkg-query is asked for, a field of its own between `${` and `}`, written so.
const format = ['--showformat=$', String.raw`{Version}\n`].join('');

const rooted =
    "kind: plugin\nsummary: 'A script run as root.'\napp:\n    sudo: true\n    install:\n        script:\n            - run: install-it\n              installed-if: { path: ~/.it }\n";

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

    test('an install whose guard was killed at its second apt step of three stays begun, is not installed, and the next install repairs the missing package', async () => {
        // Given - dev, whose port kills the guard of the second step of tool
        const benched = bench();
        const { dev, root, shelf } = benched;
        root.hold('tool-data', false);
        root.unsupervised = 'apt-get install -y -qq --no-remove tool-data=1.0';
        const killed = await dev.command(...installing('tool'));
        const begun = await recordOf(shelf, context, 'tool');
        const shownBegun = await installed(benched, 'tool');
        root.unsupervised = '';
        root.ran.splice(0);

        // When - tool is installed again
        const told = await dev.command(...installing('tool'));
        const record = await recordOf(shelf, context, 'tool');
        const shown = await installed(benched, 'tool');

        // Then - begun and not installed after the kill; then only the missing package was repaired
        expect([killed[0], begun?.begun, begun?.added, shownBegun]).toStrictEqual([
            1,
            true,
            ['tool'],
            false,
        ]);
        expect([told[0], told[2], root.ran, record?.begun, record?.added, shown]).toStrictEqual([
            0,
            '',
            ['apt-get update -qq', 'apt-get install -y -qq --no-remove tool-data=1.0'],
            undefined,
            ['tool', 'tool-data'],
            true,
        ]);
    });

    test('a root script whose guard was killed stays begun, and the next install of the key runs it again without its name', async () => {
        // Given - dev, and a script run as root whose guard is killed
        const benched = bench();
        const { root, shelf } = benched;
        root.library.set('rooted', rooted);
        root.unsupervised = '/bin/sh -c install-it';
        const killed = await carriedByKey(benched, '["rooted"]');
        const begun = await recordOf(shelf, context, 'rooted');
        root.unsupervised = '';
        root.ran.splice(0);

        // When - the key is carried again
        const failed = await carriedByKey(benched, '["rooted"]');
        const record = await recordOf(shelf, context, 'rooted');

        // Then - begun after the kill; then the script ran again as root, and the record is settled
        expect([killed?.message, begun?.begun]).toStrictEqual([
            'plugins.root-unsupervised: dev: system.root-unsupervised: /bin/sh',
            true,
        ]);
        expect([failed, root.ran, record?.begun, record?.names]).toStrictEqual([
            undefined,
            ['/bin/sh -c install-it'],
            undefined,
            ['install-it'],
        ]);
    });

    test('an install killed at its first step keeps none of the names no step began, so a removal never takes one the owner installed by hand after', async () => {
        // Given - dev, whose port kills the guard of the first step of tool, then the owner installs tool-data by hand
        const benched = bench();
        const { dev, root, shelf } = benched;
        root.hold('tool-data', false);
        root.unsupervised = 'apt-get install -y -qq --no-remove tool=1.0';
        await dev.command(...installing('tool'));
        const begun = await recordOf(shelf, context, 'tool');
        root.unsupervised = '';
        root.hold('tool-data', true);
        simulates(dev, 'tool');

        // When - tool is removed
        const told = await dev.command(...removal('tool'));
        const record = await recordOf(shelf, context, 'tool');

        // Then - neither package received a receipt, so both stay
        expect([begun?.begun, begun?.added]).toStrictEqual([true, []]);
        expect([
            told[0],
            told[2],
            root.held.get('tool'),
            root.held.get('tool-data'),
            record,
        ]).toStrictEqual([0, '', true, true, undefined]);
    });

    test('the key killed at its first apt step keeps its record begun, holding none of the names no step began', async () => {
        // Given - dev, whose port kills the guard of the first step of tool
        const benched = bench();
        const { root, shelf } = benched;
        root.unsupervised = 'apt-get install -y -qq --no-remove tool=1.0';

        // When - the key is carried for tool
        const failed = await carriedByKey(benched, '["tool"]');
        const record = await recordOf(shelf, context, 'tool');

        // Then - unsupervised, and the record is begun without receipts
        expect([failed?.message, record?.begun, record?.added]).toStrictEqual([
            'plugins.root-unsupervised: dev: system.root-unsupervised: apt-get',
            true,
            [],
        ]);
    });

    test('an install refused the rights of an administrator leaves no record: `plugins list` then holds nothing of it, and the next install runs and settles', async () => {
        // Given - dev, a script run as root, and a port of root whose owner does not give the rights
        const { dev, root, shelf } = bench();
        root.library.set('rooted', rooted);
        root.authorizing = () => {
            throw new Error('the owner did not give the rights');
        };

        // When - the script is installed, then the machine listed, then installed again once the owner gives them
        const refused = await dev.command(...installing('rooted'));
        const [, listed] = await dev.command('plugins', 'list', '--on', 'dev');
        const record = await recordOf(shelf, context, 'rooted');
        root.authorizing = undefined;
        const [again] = await dev.command(...installing('rooted'));
        const settledRecord = await recordOf(shelf, context, 'rooted');

        // Then - refused for root, nothing ran, no record begun and nothing listed; then it ran and settled
        expect([
            refused[0],
            refused[2].includes('plugins.root-refused'),
            listed,
            record,
        ]).toStrictEqual([2, true, '{"machine":"dev","plugins":[]}\n', undefined]);
        expect([again, root.ran, settledRecord?.begun, settledRecord?.plugin]).toStrictEqual([
            0,
            ['/bin/sh -c install-it'],
            undefined,
            'rooted',
        ]);
    });

    test('`plugins list` marks a record still begun, and no longer once its install settled', async () => {
        // Given - dev, whose port kills the guard of the second step of tool
        const { dev, root } = bench();
        root.hold('tool-data', false);
        root.unsupervised = 'apt-get install -y -qq --no-remove tool-data=1.0';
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
        root.hold('tool-data', false);
        root.unsupervised = 'apt-get install -y -qq --no-remove tool-data=1.0';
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
            ['tool'],
            false,
        ]);
        expect([told[0], told[2], root.ran, record?.begun, record?.added]).toStrictEqual([
            0,
            '',
            [
                'apt-get remove -y -qq tool',
                'apt-get update -qq',
                'apt-get install -y -qq --no-remove tool=1.0',
                'apt-get install -y -qq --no-remove tool-data=1.0',
                'apt-get install -y -qq --no-remove git=1.0',
            ],
            undefined,
            ['tool', 'tool-data'],
        ]);
    });

    test('a removal takes only what the manager confirms it holds now: a name dpkg-query answers with no version is not taken', async () => {
        // Given - a record of plain, which dpkg-query knows of with no version
        const { dev, root, shelf } = bench();
        shelf.lay('plain on dev', laid('plain'));
        dev.answer('', 0, 'dpkg-query', '--show', format, 'plain');

        // When - plain is removed
        const told = await dev.command(...removal('plain'));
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
