import { settled } from '@spwn/test/double';

import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import {
    archived,
    bench,
    installing,
    recordOf,
    removal,
    simulates,
} from '../../../__tests__/plugin/bench.ts';
import type { Bench } from '../../../__tests__/plugin/bench.ts';

const context = background();

// value: the key `plugins` carried with the rights of one authorization asked of the proofs' port, as a Machinefile
// carries it; the failure it answers, if any.
async function carriedByKey(
    benched: Bench,
    wanted: string,
    gone: readonly string[],
): Promise<Error | undefined> {
    const { dev, part, root } = benched;
    const prepared = await part.keys?.[0]?.prepare?.(context, dev, wanted, gone);
    const authorized = await root.authorize(context, []);
    const carried = await prepared?.carry?.(given(context), async (ran, step) => {
        const [program = '', ...args] = step.run();
        const done = await authorized.run(ran, { args, program });
        return { exit: done.exit, output: done.output };
    });
    return carried?.[1];
}

// value: whether a line the machine ran is a script by its shell, never the read of the path a script creates.
function scriptRan(line: string): boolean {
    return line.startsWith('/bin/sh ') && !line.startsWith('/bin/sh -c test -e ');
}

describe('clauses', () => {
    afterEach(settled);

    test('a removal by the key whose guard was killed is not settled: its record stays as it was, though the machine no longer holds the name', async () => {
        // Given - tool applied by the key, then a port that kills the guard of its removal once the name is gone
        const benched = bench();
        const { dev, root, shelf } = benched;
        simulates(dev, 'tool');
        await carriedByKey(benched, '["tool"]', []);
        const before = await recordOf(shelf, context, 'tool');
        root.unsupervised = 'apt-get remove -y -qq tool';

        // When - the key is carried with tool gone
        const failed = await carriedByKey(benched, '[]', ['tool']);
        const record = await recordOf(shelf, context, 'tool');

        // Then - unsupervised, and the record is the one written before the removal
        expect([failed?.message, root.held.get('tool'), record]).toStrictEqual([
            'plugins.root-unsupervised: dev: system.root-unsupervised: apt-get',
            false,
            before,
        ]);
    });

    test('a step of the key that climbs to root by itself refuses the whole plan before anything runs or is recorded', async () => {
        // Given - dev, and the key asked for a script that calls sudo by its path
        const benched = bench();
        const { dev, shelf } = benched;

        // When - the key is carried on the owner's word
        const failed = await carriedByKey(benched, '["climber"]', []);
        const rows = await shelf.rows(context);

        // Then - refused as escalating; nothing ran as the user and nothing was recorded
        expect([failed?.message, dev.ran.filter(scriptRan), [...rows.keys()]]).toStrictEqual([
            'plugins.escalates: climber: run the install script of climber',
            [],
            [],
        ]);
    });

    test('a recorded plugin whose method now installs by another way is refused, even named again, before anything runs', async () => {
        // Given - tool installed by apt, then its manifest installs it by a script
        const { dev, root, shelf } = bench();
        await dev.command(...installing('tool'));
        const before = await recordOf(shelf, context, 'tool');
        root.library.set(
            'tool',
            "kind: plugin\nsummary: 'A tool.'\napp:\n    install:\n        script:\n            - run: install-it\n              installed-if: { path: ~/.it }\n",
        );
        const ran = root.ran.length;

        // When - it is installed again, named
        const told = await dev.command(...installing('tool'));

        // Then - refused for its way; nothing ran, and the record is the apt one
        expect([
            told,
            root.ran.length,
            dev.ran.includes('/bin/sh -c install-it'),
            await recordOf(shelf, context, 'tool'),
        ]).toStrictEqual([
            [2, '', 'plugins.source-changed: tool: it now installs by script'],
            ran,
            false,
            before,
        ]);
    });

    test('an install whose rights of root did not end is said failed, and is recorded installed; a step that failed first is what is said', async () => {
        // Given - dev, whose port of root does not take its rights back
        const { dev, root, shelf } = bench();
        root.keeps = true;

        // When - tool is installed, then a removal of it fails as root
        const told = await dev.command(...installing('tool'));
        const record = await recordOf(shelf, context, 'tool');
        simulates(dev, 'tool');
        root.fails = 'apt-get remove -y -qq tool';
        const removed = await dev.command(...removal('tool'));

        // Then - the first says the rights stayed though all it installed is kept, and the second says its own step
        expect([told[0], told[2], record?.begun, record?.added]).toStrictEqual([
            1,
            'plugins.root-kept: dev: system.root-kept: /usr/bin/sudo',
            undefined,
            ['tool'],
        ]);
        expect([removed[0], removed[2].split(':', 1), root.ended]).toStrictEqual([
            1,
            ['plugins.step-failed'],
            2,
        ]);
    });

    test('a removal takes of what its record added only the names the machine holds now', async () => {
        // Given - a record of plain that added plain and gone, and dev holding plain alone
        const { dev, root } = bench();
        root.library.set(
            'plain',
            (root.library.get('plain') ?? '').replace('[plain]', '[plain, gone]'),
        );
        archived(dev, 'gone');
        const [started] = await dev.command(...installing('plain'));
        expect(started).toBe(0);
        root.hold('gone', false);
        root.asked.splice(0);
        dev.ran.splice(0);
        simulates(dev, 'plain');

        // When - plain is removed
        const told = await dev.command(...removal('plain'));

        // Then - apt simulated as the user for the plan and before the step, and root removed plain alone
        expect([
            told[0],
            told[2],
            dev.ran.filter((line) => line.startsWith('apt-get ')),
            root.asked.flat(),
        ]).toStrictEqual([
            0,
            '',
            ['apt-get -s remove plain', 'apt-get -s remove plain'],
            ['apt-get remove -y -qq plain'],
        ]);
    });
});
