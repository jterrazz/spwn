import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Default } from '../../../../../plugin/manifest.ts';
import { acted } from '../../../internal/application/giving.ts';
import { consented } from '../../../internal/application/judged.ts';
import { markAt } from '../../../internal/application/marking.ts';
import { isSaid } from '../../../internal/domain/agented.ts';
import { unwritesDefault } from '../../../internal/domain/defaulted.ts';
import { marks } from '../../../internal/domain/filed.ts';
import { home, owner, plugin, roots } from './__setup__/home.ts';
import {
    applied,
    autohide,
    held,
    keyOf,
    mac,
    manifestOf,
    markNames,
    other,
    planned,
    plannedTogether,
    removed,
    run,
    scaling,
    set,
    tilesize,
} from './__setup__/macos.ts';

describe('defaults', () => {
    afterEach(() => {
        for (const root of roots.splice(0)) {
            rmSync(root, { force: true, recursive: true });
        }
    });

    // invariant: a default is written over what the plan read, its mark keeping what the key held before, and a taking
    // back gives that back: the key deleted where it held none, his value written again where it held one.
    test('defaults are written, planned empty once written, and given back what they held before', async () => {
        // Given - a Mac whose Dock has a size of his and no autohide
        const at = mac();
        set(at, ['com.apple.dock', 'tilesize', 'int', '36']);
        const manifest = manifestOf([autohide, tilesize, scaling]);

        // When - the defaults are written, planned again, then taken back
        const first = await planned(at, manifest);
        const exits = first.map((one) => run(at, one.step.run()));
        const written = [
            held(at, 'com.apple.dock', 'autohide'),
            held(at, 'com.apple.dock', 'tilesize'),
            held(at, 'NSGlobalDomain', 'com.apple.mouse.scaling'),
        ];
        const again = await planned(at, manifest);
        const taken = await removed(at);

        // Then - three writes then the one restart of the Dock, last and by day alone; nothing more to do; and his size is back
        expect(first.map((one) => [one.step.does(), one.changed, one.daytime])).toStrictEqual([
            [
                `${plugin}: write the default com.apple.dock autohide as bool "true"`,
                undefined,
                undefined,
            ],
            [
                `${plugin}: write the default com.apple.dock tilesize as int "48"`,
                undefined,
                undefined,
            ],
            [
                `${plugin}: write the default NSGlobalDomain com.apple.mouse.scaling as float "0.5"`,
                undefined,
                undefined,
            ],
            ['restart Dock, so it reads the defaults written', undefined, 'it restarts Dock'],
        ]);
        expect([exits, written, again, taken]).toStrictEqual([
            [0, 0, 0, 0],
            ['bool 1', 'int 48', 'float 0.5'],
            [],
            [0, 0, 0, 0],
        ]);
        expect([
            held(at, 'com.apple.dock', 'autohide'),
            held(at, 'com.apple.dock', 'tilesize'),
            held(at, 'NSGlobalDomain', 'com.apple.mouse.scaling'),
            readdirSync(join(at, marks)),
        ]).toStrictEqual(['none', 'int 36', 'none', []]);
    });

    // invariant: a key he set since Spwn wrote it is his, left by the plan and by the taking back; a key that holds a
    // kind no plugin writes is his; a key he set between the plan and its step stops the step with nothing written.
    test('a value he set since, a kind no plugin writes, and a value changed under the plan are left', async () => {
        // Given - a Mac, autohide written by Spwn, then set by him; and a key of his that holds an array
        const at = mac();
        await applied(at, manifestOf([autohide]));
        set(at, ['com.apple.dock', 'autohide', 'bool', '0']);
        set(at, ['com.apple.dock', 'persistent-others', 'array', '()']);
        const others: Default = {
            domain: 'com.apple.dock',
            key: 'persistent-others',
            type: 'string',
            value: 'x',
        };

        // When - planned again, the plugin taken back, then a plan of a new key whose value changes before its step
        const again = await applied(at, manifestOf([autohide, others]));
        const taken = await removed(at);
        const [late] = await planned(at, manifestOf([tilesize]));
        set(at, ['com.apple.dock', 'tilesize', 'int', '20']);
        const stopped = run(at, late?.step.run() ?? []);

        // Then - his values stay, and the plan says why
        expect(again).toStrictEqual({
            exits: [],
            said: [
                `${plugin}: the default com.apple.dock autohide was set since Spwn wrote it: it is the owner's now, and left`,
                `${plugin}: the default com.apple.dock persistent-others holds a kind no plugin writes, an array, a dictionary, a date or bytes: it is the owner's, and left`,
            ],
        });
        expect([
            taken,
            held(at, 'com.apple.dock', 'autohide'),
            stopped,
            held(at, 'com.apple.dock', 'tilesize'),
        ]).toStrictEqual([[0, 0], 'bool 0', 1, 'int 20']);
    });

    // invariant: a key another plugin's mark names is that plugin's (ADR-037 §3): the later plugin is told and writes
    // nothing, its taking back leaves the key and the mark, even a step handed that mark; and in one plan the first
    // plugin that gives the key holds it.
    test("a key another plugin wrote is that plugin's: the later one is told, its taking back leaves it, and in one plan the first holds it", async () => {
        // Given - a Mac where the plugin wrote com.example k
        const at = mac();
        const first = await applied(at, manifestOf([keyOf('a')]));
        const written = markNames(at);

        // When - another plugin gives the same key, is taken back, and a step takes back the mark in its name
        const later = await applied(at, manifestOf([keyOf('b')]), other);
        const taken = await removed(at, other.plugin);
        const handed = run(
            at,
            unwritesDefault(other.plugin, {
                domain: 'com.example',
                key: 'k',
                mark: markAt('default', '', 'com.example/k'),
            }).run(),
        );

        // Then - the key and its mark stay the plugin's, and the other is told why
        expect([first, later]).toStrictEqual([
            { exits: [0], said: [] },
            {
                exits: [],
                said: [
                    `${other.plugin}: the default com.example k is written by ${plugin}: one key has one value, and it is left`,
                ],
            },
        ]);
        expect([taken, handed, held(at, 'com.example', 'k'), markNames(at)]).toStrictEqual([
            [],
            0,
            'string a',
            written,
        ]);

        // When - on a fresh Mac, two plugins that no mark names give the key in one plan
        const fresh = mac();
        const together = await plannedTogether(fresh, [
            [owner, manifestOf([keyOf('a')])],
            [other, manifestOf([keyOf('b')])],
        ]);
        const exits = together
            .filter((one) => !isSaid(one.step))
            .map((one) => run(fresh, one.step.run()));

        // Then - the first writes it, the second is told, and the apply runs through
        expect([
            exits,
            together.filter((one) => isSaid(one.step)).map((one) => one.step.does()),
            held(fresh, 'com.example', 'k'),
        ]).toStrictEqual([
            [0],
            [
                `${other.plugin}: the default com.example k is written by ${plugin}: one key has one value, and it is left`,
            ],
            'string a',
        ]);
    });

    // invariant: a mark written before the restart had its line (the layout of L4b: the header, then what the key held)
    // is read as it was written: a write over it keeps what the key held before, and the taking back gives that back.
    test('a mark of the layout before the restart line is read right, by a write over it and by the taking back', async () => {
        // Given - his tilesize of 36, written by Spwn, its mark then in the layout before the restart line
        const at = mac();
        set(at, ['com.apple.dock', 'tilesize', 'int', '36']);
        await applied(at, manifestOf([tilesize]));
        const [name = ''] = markNames(at);
        const file = join(at, marks, name);
        const [head = '', , ...before] = readFileSync(file, 'utf8').split('\n');
        writeFileSync(file, [head, ...before].join('\n'));

        // When - a new size is written over it, then the plugin is taken back
        const over = await applied(at, manifestOf([{ ...tilesize, value: '64' }]));
        const written = held(at, 'com.apple.dock', 'tilesize');
        const taken = await removed(at);

        // Then - his 36 is back and no mark is left
        expect([over.exits, written, taken]).toStrictEqual([[0, 0], 'int 64', [0, 0]]);
        expect([held(at, 'com.apple.dock', 'tilesize'), markNames(at)]).toStrictEqual([
            'int 36',
            [],
        ]);
    });

    // invariant: a machine with no `defaults` is no Mac: the plan says so and writes nothing.
    test('a machine with no defaults is said to be no Mac', async () => {
        // Given - a home with no `defaults` on its PATH
        const at = home();

        // When - the plugin is planned
        const steps = await planned(at, manifestOf([autohide]), owner, '/usr/bin:/bin');

        // Then - one sentence, and nothing to run
        expect(steps.map((one) => [isSaid(one.step), one.step.does()])).toStrictEqual([
            [
                true,
                `${plugin}: the machine has no \`defaults\`, being no Mac: its defaults are not written`,
            ],
        ]);
    });

    // invariant: a restart runs only on the word given to the day's apply: the night refuses the plan that holds one.
    test('the night refuses a plan that restarts a process', async () => {
        // Given - the steps of a default that restarts the Dock, as acts of a plan
        const at = mac();
        const { acts } = acted(plugin, await planned(at, manifestOf([autohide])));

        // When - the night's apply, which withholds the word, is asked to consent
        let refused = '';
        try {
            consented(background(), acts);
        } catch (error) {
            refused = error instanceof Error ? error.message : String(error);
        }

        // Then - refused before anything runs, naming the restart, with the repair of a changed plugin: apply it by day
        expect(refused).toBe(
            `plugins.source-changed: ${plugin}: it restarts Dock, a step that runs only on the word given to the day's apply of the plan that shows it, which the night never gives`,
        );
    });
});
