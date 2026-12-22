import { existsSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';

import { hearing, homeOf, left, seatIn } from '../__setup__/device.ts';

afterEach(left);

// value: the machine a terminal uses, the one before, and whether the terminal has a name, as `use --json` answers.
function used(out: string): readonly unknown[] {
    const answered: unknown = JSON.parse(out);
    const data: unknown =
        typeof answered === 'object' && answered !== null
            ? Reflect.get(answered, 'data')
            : undefined;
    return typeof data === 'object' && data !== null
        ? [
              Reflect.get(data, 'machine'),
              Reflect.get(data, 'before'),
              Reflect.get(data, 'terminal') !== '',
          ]
        : [];
}

const header = (machine: string): string => `on ${machine} (spwn-next use)\n`;

// invariant: the shipped command line keeps the machine each terminal chose, and never acts on another than the one it
// says (audit C08, C09).
describe('chosen', () => {
    test('each of two terminals acts on the machine it chose, says it first, and a pipe or a terminal that chose none acts on This Mac', async () => {
        // Given - an engine that hears each call, and three terminals, two of which chose a machine
        const home = homeOf();
        const engine = hearing(home);
        const [first, second, third] = [seatIn(home), seatIn(home), seatIn(home)];
        const chose = [await first.typed('use build'), await second.typed('use lab')];

        // When - each asks a call that acts on a machine, the first with a machine named, for every machine, and in a pipe
        const heard: (readonly [boolean, boolean, string])[] = [];
        for (const [seat, words, to] of [
            [first, 'plugins list'],
            [second, 'plugins list'],
            [third, 'plugins list'],
            [first, 'plugins list --on dev'],
            [first, 'settings set timezone utc --all'],
            [first, '--all settings set timezone utc'],
            [first, 'plugins list --json'],
            [first, 'plugins list', '< /dev/null 2> "$E" | cat > "$O"'],
        ] as const) {
            const { err } = await seat.typed(words, to);
            const sent = engine.sent();
            const said = err.startsWith('on ') ? err.slice(0, err.indexOf('\n') + 1) : '';
            heard.push([sent.includes('build'), sent.includes('lab'), said]);
        }
        engine.stop();

        // Then - the engine was asked for the machine each terminal said, and for none where none was said
        expect(chose.map(({ exit }) => exit)).toStrictEqual([0, 0]);
        expect(heard).toStrictEqual([
            [true, false, header('build')],
            [false, true, header('lab')],
            [false, false, ''],
            [false, false, ''],
            [false, false, ''],
            [false, false, ''],
            [true, false, header('build')],
            [false, false, ''],
        ]);
    });

    test('use answers the machine kept, comes back to the one before, and refuses one before when there is none', async () => {
        // Given - a terminal of a home where Spwn never ran
        const home = homeOf();
        const seat = seatIn(home);

        // When - it asks which machine it uses, comes back too early, then uses two and comes back
        const none = await seat.typed('use --json');
        const untouched = existsSync(join(home, '.local'));
        const early = await seat.typed('use -');
        await seat.typed('use build');
        await seat.typed('use lab');
        const back = await seat.typed('use - --json');
        const now = await seat.typed('use --json');

        // Then - This Mac with nothing written, a refusal, then the machine before, kept for the next command
        expect([used(none.out), untouched]).toStrictEqual([['This Mac', '', true], false]);
        expect([
            early.exit,
            early.err.startsWith('this terminal used no other machine'),
        ]).toStrictEqual([2, true]);
        expect([used(back.out), used(now.out)]).toStrictEqual([
            ['build', 'lab', true],
            ['build', 'lab', true],
        ]);
    });

    test('a person reads the machine and the hour on the terminal, and a choice that cannot be read stops the command', async () => {
        // Given - a terminal that chose a machine, and an engine that hears each call
        const home = homeOf();
        const engine = hearing(home);
        const seat = seatIn(home);
        await seat.typed('use build');

        // When - a command is typed with nothing redirected, then again once the folder of the choices is a link
        seat.shown();
        await seat.typed('plugins list', '');
        const shown = seat.shown();
        engine.sent();
        const uses = join(home, '.local', 'state', 'spwn-next', 'use');
        rmSync(uses, { recursive: true });
        await Bun.$`ln -s /tmp ${uses}`.quiet();
        const { err, exit } = await seat.typed('plugins list');
        const sent = engine.sent();
        engine.stop();

        // Then - the terminal showed the machine in the accent, and the unreadable choice asked the engine nothing
        expect(shown).toContain('\u001B[34m▸ on build · chosen by spwn-next use at ');
        expect([exit, err.startsWith('the machine this terminal uses'), sent]).toStrictEqual([
            1,
            true,
            '',
        ]);
    });

    test('with the errors sent elsewhere, the machine and its new name are still said on the terminal', async () => {
        // Given - a terminal that chose a machine since renamed, which the engine could not say in its choice
        const home = homeOf();
        const engine = hearing(home);
        const seat = seatIn(home);
        await seat.typed('use build');
        const uses = join(home, '.local', 'state', 'spwn-next', 'use');
        writeFileSync(join(uses, 'renamed.json'), '{"build":"forge"}\n', { mode: 0o600 });

        // When - two commands are typed with the errors thrown away
        seat.shown();
        engine.sent();
        await seat.typed('plugins list', '2> /dev/null > "$O"');
        const [renamed, sent] = [seat.shown(), engine.sent()];
        await seat.typed('plugins list', '2> /dev/null > "$O"');
        const again = seat.shown();
        engine.stop();

        // Then - the screen says the new name once and the machine each time, and the engine is asked for it
        expect(renamed).toContain('this terminal used build, now named forge');
        expect(renamed).toContain('on forge · chosen by spwn-next use at ');
        expect(sent).toContain('forge');
        expect([again.includes('now named'), again.includes('on forge · chosen')]).toStrictEqual([
            false,
            true,
        ]);
    });

    test('a choice cut short or empty erases nothing, and use comes back to This Mac', async () => {
        // Given - a terminal that chose a machine, and an engine that hears each call
        const home = homeOf();
        const engine = hearing(home);
        const seat = seatIn(home);
        const uses = join(home, '.local', 'state', 'spwn-next', 'use');

        // When - its choice is broken, it removes a plugin, then follows each way out and lists
        const ran = [];
        for (const [broken, out] of [
            ['{"machine":"bu', 'use -'],
            ['', 'use "This Mac"'],
        ] as const) {
            await seat.typed('use build');
            const [name = ''] = readdirSync(uses);
            writeFileSync(join(uses, name), broken, { mode: 0o600 });
            engine.sent();
            const { err, exit } = await seat.typed('plugins remove git --yes');
            const sent = engine.sent();
            const { exit: left } = await seat.typed(out);
            engine.sent();
            await seat.typed('plugins list');
            const asked = engine.sent();
            ran.push([exit, err.includes(name), sent, left, asked.includes('build'), asked !== '']);
        }
        engine.stop();

        // Then - the engine is asked nothing until the terminal is back on This Mac
        expect(ran).toStrictEqual([
            [1, true, '', 0, false, true],
            [1, true, '', 0, false, true],
        ]);
    });
});
