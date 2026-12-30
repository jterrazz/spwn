import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Default } from '../../../../../plugin/manifest.ts';
import { home, owner, plugin, roots } from '../../../__tests__/plugin/files/home.ts';
import {
    applied,
    autohide,
    fakeMac,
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
} from '../../../__tests__/plugin/files/macos.ts';
import { acted } from '../../../internal/application/giving.ts';
import { consented } from '../../../internal/application/judged.ts';
import { carriedOn } from '../../../internal/application/marked.ts';
import { markAt } from '../../../internal/application/marking.ts';
import { isSaid } from '../../../internal/domain/agented.ts';
import { unwritesDefault } from '../../../internal/domain/defaulted.ts';
import { marks } from '../../../internal/domain/filed.ts';

async function oldMark(): Promise<string> {
    const at = mac();
    set(at, ['com.apple.dock', 'tilesize', 'int', '36']);
    await applied(at, manifestOf([tilesize]));
    const [name = ''] = markNames(at);
    const file = join(at, marks, name);
    const [head = '', , ...before] = readFileSync(file, 'utf8').split('\n');
    writeFileSync(file, [head, ...before].join('\n'));
    return at;
}

async function undoOldMark(): Promise<void> {
    // Given - a previous install recorded a Dock tile size of 36
    const at = await oldMark();
    const taken = await removed(at);

    // Then - removal restores size 36 and clears the old marker
    expect([taken, held(at, 'com.apple.dock', 'tilesize'), markNames(at)]).toStrictEqual([
        [0],
        'int 36',
        [],
    ]);
}

async function overwriteOldMark(): Promise<void> {
    // Given - a previous install recorded a Dock tile size of 36
    const at = await oldMark();

    // When - apply a new size and then remove it
    const over = await applied(at, manifestOf([{ ...tilesize, value: '64' }]));
    const written = held(at, 'com.apple.dock', 'tilesize');
    const taken = await removed(at);

    // Then - size 64 is visible until removal restores 36 and clears the marker
    expect([over.exits, written, taken]).toStrictEqual([[0, 0], 'int 64', [0, 0]]);
    expect([held(at, 'com.apple.dock', 'tilesize'), markNames(at)]).toStrictEqual(['int 36', []]);
}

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
        const exits = first.map((one) => run(at, one.step));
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
        const stopped = run(at, late?.step ?? []);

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
    test('a later plugin cannot change a marked key or remove its ownership', async () => {
        // Given - a Mac where the plugin wrote com.example k
        const at = mac();
        const first = await applied(at, manifestOf([keyOf('a')]));
        expect(markNames(at)).toStrictEqual(['f77cde32b10ea99da9d5768384b03c9a']);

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
                    '@fleet/other-prefs: the default com.example k is written by @fleet/shell-prompt: one key has one value, and it is left',
                ],
            },
        ]);
        expect([taken, handed, held(at, 'com.example', 'k'), markNames(at)]).toStrictEqual([
            [],
            0,
            'string a',
            ['f77cde32b10ea99da9d5768384b03c9a'],
        ]);
    });

    test('the first of two plugins claiming the same unmarked key wins in a single plan', async () => {
        // Given - a Mac with no prior value or ownership mark
        const fresh = mac();

        // When - the owner installs both plugins together
        const together = await plannedTogether(fresh, [
            [owner, manifestOf([keyOf('a')])],
            [other, manifestOf([keyOf('b')])],
        ]);
        const exits = together
            .filter((one) => !isSaid(one.step))
            .map((one) => run(fresh, one.step));

        // Then - the first writes it, the second is told, and the apply runs through
        expect([
            exits,
            together.filter((one) => isSaid(one.step)).map((one) => one.step.does()),
            held(fresh, 'com.example', 'k'),
        ]).toStrictEqual([
            [0],
            [
                '@fleet/other-prefs: the default com.example k is written by @fleet/shell-prompt: one key has one value, and it is left',
            ],
            'string a',
        ]);
    });

    test('an old mark restores the original size directly', undoOldMark);

    test('an old mark keeps the original size through another write', overwriteOldMark);

    // invariant: a machine with no `defaults` is no Mac: the plan says so and writes nothing.
    test('a machine with no defaults is said to be no Mac', async () => {
        // Given - a home with no `defaults` on its PATH
        const at = home();

        // When - the plugin is planned
        const steps = await planned(at, manifestOf([autohide]), owner, at);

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

    test('a plugin that only writes a setting of macOS is there by it until the setting is given back', async () => {
        // Given - a plugin of one default, its steps run by a real shell on a Mac whose defaults are files
        const at = mac();
        const { exits } = await applied(at, manifestOf([autohide]));

        // When - what is placed on the Mac is read, then read again once the setting is given back
        const { plugins: there } = await carriedOn(background(), fakeMac(at), []);
        await removed(at);
        const { plugins: after } = await carriedOn(background(), fakeMac(at), []);

        // Then - it is there once, by the setting it wrote, then no more
        const key = ['com.apple.dock/autohide'];
        expect(exits).toContain(0);
        expect(there).toStrictEqual([{ added: key, names: key, plugin, way: 'defaults' }]);
        expect(after).toStrictEqual([]);
    });
});
