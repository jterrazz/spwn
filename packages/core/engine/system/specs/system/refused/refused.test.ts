import { closeSync, existsSync, openSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import {
    code,
    context,
    install,
    installed,
    Places,
    realSystem,
} from '../../../__tests__/environment/installed.ts';
import { failed, noProgram } from '../../../contract/errors.ts';
import type { Command } from '../../../contract/local.ts';
import { temporaryFolder } from '../../../internal/infrastructure/local/__tests__/support/temporary.ts';

const places = new Places(temporaryFolder);

afterEach(() => {
    places.end();
});

async function codes(commands: readonly Command[]): Promise<readonly string[]> {
    return await Promise.all(
        commands.map(
            async (command) =>
                await code(async () => await realSystem().programs.run(context, command)),
        ),
    );
}

describe('refused', () => {
    test('a program is found on the path it is given and never on the engine’s, even one the engine has', async () => {
        // Given - `sh`, which the engine's own path holds
        // When - it is run by its bare name with no path, then with a path of nothing
        const told = await codes([{ program: 'sh' }, { env: ['PATH=/nowhere'], program: 'sh' }]);

        // Then - it is no program
        expect(told).toStrictEqual([noProgram.code, noProgram.code]);
    });

    test('a name that climbs, a path that is not from the root, and a folder are no program', async () => {
        // Given - the suite's programs, a folder on the path, names that climb out of it, and a path not from the root
        const place = installed(places);
        const env = [`PATH=${place}/first`];
        const commands: readonly Command[] = [
            { env, program: '..' },
            { env, program: '.' },
            { env, program: '' },
            { env, program: '../first/greets' },
            { env, program: `${place}/first` },
            { env: [`PATH=${place}`], program: 'first' },
            { env: [`PATH=${place.slice(1)}/first`], program: 'greets' },
        ];

        // When - each is run
        const told = await codes(commands);

        // Then - none is a program
        expect(told).toStrictEqual(commands.map(() => noProgram.code));
    });

    test('a file that cannot be run is no program, though the path holds it', async () => {
        // Given - a plain file with no bit to run it, on the path
        const place = places.place();
        writeFileSync(join(place, 'plain'), '#!/bin/sh\nexit 0\n', { mode: 0o644 });

        // When - it is run by name and by path
        const told = await codes([
            { env: [`PATH=${place}`], program: 'plain' },
            { program: join(place, 'plain') },
        ]);

        // Then - it is no program
        expect(told).toStrictEqual([noProgram.code, noProgram.code]);
    });

    test('the words of a command reach the program as they are written, through no shell', async () => {
        // Given - a program that says each word it is handed on a line of its own, and words a shell would read
        const place = places.place();
        install(
            join(place, 'words'),
            '#!/bin/sh\nfor word in "$@"; do printf \'%s\\n\' "$word"; done\n',
        );
        const words = [
            '$(touch made)',
            '`touch made`',
            '; touch made',
            '$HOME',
            "'",
            '"',
            '*',
            '',
            'a b',
        ];

        // When - it is run with them, in its folder
        const ran = await realSystem().programs.run(context, {
            args: words,
            dir: place,
            program: join(place, 'words'),
        });

        // Then - each word came as written, and nothing was made
        expect([ran.output, existsSync(join(place, 'made'))]).toStrictEqual([
            words.map((word) => `${word}\n`).join(''),
            false,
        ]);
    });

    test('a program runs in the folder it is given', async () => {
        // Given - a folder, and the system's own `pwd`
        const place = places.place();

        // When - it is run there
        const ran = await realSystem().programs.run(context, {
            args: ['-P'],
            dir: place,
            program: '/bin/pwd',
        });

        // Then - it said that folder
        expect(ran.output).toBe(`${place}\n`);
    });

    test('a program is handed no descriptor the engine holds', async () => {
        // Given - a file the engine holds open, and a program that reads that descriptor's number
        const place = places.place();
        writeFileSync(join(place, 'held'), 'held by the engine');
        const fd = openSync(join(place, 'held'), 'r');
        install(
            join(place, 'reads'),
            `#!/bin/sh\nif (cat <&${String(fd)}) 2>/dev/null; then :; fi\nprintf done\n`,
        );

        // When - it runs
        const ran = await realSystem().programs.run(context, { program: join(place, 'reads') });
        closeSync(fd);

        // Then - it read nothing the engine holds
        expect(ran.output).toBe('done');
    });

    test('a variable written twice is the child’s last, and a line that is no variable is refused before anything runs', async () => {
        // Given - a program that says a variable, and one that marks a file if it runs
        const place = installed(places);
        install(join(place, 'marks'), `#!/bin/sh\n: > '${join(place, 'ran')}'\n`);

        // When - it is given the variable twice, then the other a line that is no variable
        const twice = await realSystem().programs.run(context, {
            env: ['GIVEN=first', 'GIVEN=last'],
            program: `${place}/first/given`,
        });
        const told = await codes([
            { env: ['GIVEN'], program: join(place, 'marks') },
            { env: ['=value'], program: join(place, 'marks') },
        ]);

        // Then - it said the last, the lines were refused, and nothing ran
        expect([twice.output, told, existsSync(join(place, 'ran'))]).toStrictEqual([
            'last',
            [failed.code, failed.code],
            false,
        ]);
    });

    test('a variable of any name the shell allows reaches the child, `__proto__` among them', async () => {
        // Given - a program that says `__proto__` and `constructor`
        const place = places.place();
        install(
            join(place, 'says'),
            `#!/bin/sh\nprintf '%s %s' "\${__proto__-unset}" "\${constructor-unset}"\n`,
        );

        // When - it is given both
        const ran = await realSystem().programs.run(context, {
            env: ['__proto__=x', 'constructor=y'],
            program: join(place, 'says'),
        });

        // Then - it said both
        expect(ran.output).toBe('x y');
    });

    test('a folder not from the root is refused before anything runs', async () => {
        // Given - a program that marks a file if it runs
        const place = places.place();
        install(join(place, 'marks'), `#!/bin/sh\n: > '${join(place, 'ran')}'\n`);

        // When - it is run in a folder named from where the engine stands
        const told = await codes([{ dir: '.', program: join(place, 'marks') }]);

        // Then - it was refused, and nothing ran
        expect([told, existsSync(join(place, 'ran'))]).toStrictEqual([[failed.code], false]);
    });

    test('what a program says that is no text is read with a mark in place of each byte that is none', async () => {
        // Given - a program that says a letter, a byte that is no text, and a letter
        const place = places.place();
        install(join(place, 'bytes'), "#!/bin/sh\nprintf 'a\\377b'\n");

        // When - it is run
        const ran = await realSystem().programs.run(context, { program: join(place, 'bytes') });

        // Then - the byte that is no text is the replacement mark
        expect(ran.output).toBe('a�b');
    });
});
