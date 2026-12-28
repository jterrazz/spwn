import { settled } from '@spwn/test/double';

import { strict } from '../../../../../extension/strict.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import {
    bench,
    installing,
    removal,
    simulates,
    updating,
} from '../../../__tests__/plugin/bench.ts';
import { requirements, walk } from '../../../__tests__/plugin/ownership/walk.adapter.ts';
import { changed } from '../../../contract/documents.ts';

const tool = '@fleet/tool';
const other = '@fleet/other';
const there =
    'it was there when this plugin was installed, and Spwn does not know who installed it';

afterEach(settled);

describe('care', () => {
    test.each(['apt', 'formula', 'cask'] as const)(
        'a new time zone and a reboot leave the %s receipt matching',
        async (by) => {
            // Given - the same copy, read under another zone and another device number
            const one = walk(by);
            await one.seed('remove');
            one.dev.held.zone = '+0200';
            one.dev.held.device = 41;

            // Then - Spwn still recognizes its copy and takes it back
            const [exit] = await one.dev.command(...removal(tool));
            expect([exit, one.present(requirements(by)[0] ?? '')]).toStrictEqual([0, false]);
        },
    );

    test.each(['install', 'update'])(
        '%s that apt would pay for with a package of the owner’s names it',
        async (verb) => {
            // Given - apt refuses under --no-remove, and its simulation says what it would take
            const { dev, root, shelf } = bench();
            const words = verb === 'update' ? updating('plain') : installing('plain');
            if (verb === 'update') {
                await dev.command(...installing('plain'));
                await shelf.aged(background());
            }
            root.ran.splice(0);
            root.fails = `apt-get install -y -qq --no-remove ${verb === 'update' ? '--only-upgrade ' : ''}plain=1.0`;
            dev.answer(
                'Remv theirs [1.0]\nInst plain (1.0 local [all])\nConf plain (1.0 local [all])\n',
                0,
                'apt-get',
                '-s',
                'install',
                'plain=1.0',
            );

            // Then - the refusal names that package and says nothing was installed
            const [exit, , error] = await dev.command(...words);
            expect(exit).not.toBe(0);
            expect(root.ran.at(-1)).toBe(root.fails);
            expect(error).toContain('nothing was installed for plain');
            expect(error).toContain('apt would have to remove theirs');
        },
    );

    test.each(['install', 'move'] as const)(
        'after %s, a package from before Spwn is said to stay for that reason alone',
        async (op) => {
            // Given - git was the owner’s before the plugin that also names it
            const one = walk('apt');
            await one.seed('remove');
            const done = op === 'install' || (await one.attempt('move'));
            expect(done).toBe(true);

            // Then - the answer gives no command to remove it
            const [, output] = await one.dev.command(...removal(tool));
            expect(strict(output, changed).notices).toStrictEqual([`${tool}: left git, ${there}`]);
            expect(one.present('git')).toBe(true);
        },
    );

    test('an old record says the same of what it had not added', async () => {
        // Given - a row written before receipts, for a plugin that found git there
        const { dev, root, shelf } = bench();
        root.hold('plain', true);
        shelf.lay(
            'plain on dev',
            `{"kind":"install","machine":"dev","plugin":"plain","way":"apt","names":["plain","git"],"added":["plain"],"source":"sha256:${'0'.repeat(64)}"}`,
        );
        simulates(dev, 'plain');

        // Then - only the package Spwn may have added comes with a command
        const [, output] = await dev.command(...removal('plain'));
        const { notices = [] } = strict(output, changed);
        expect(notices).toContain(`plain: left git, ${there}`);
        expect(notices.join('\n')).toContain('sudo apt-get remove plain');
        expect(notices.join('\n')).not.toContain('apt-get remove git');
    });

    test('one call never says a package is both removed and left', async () => {
        // Given - two plugins name the same formula, and only the first brought it
        const one = walk('formula');
        one.beside.set(other, one.file);
        const [started] = await one.dev.command(...installing(tool, other));
        expect(started).toBe(0);

        // Then - removing both takes it once and mentions nothing left
        const [exit, output] = await one.dev.command(...removal(tool, other));
        expect([exit, one.present('jq')]).toStrictEqual([0, false]);
        expect(strict(output, changed).notices).toBeUndefined();
    });
});
