import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { cleared, guest, installers, rootOf, scriptOf } from './__setup__/guest.ts';

afterEach(cleared);

describe('placing', () => {
    // invariant: a Mac's `ln` and `mv` have no `-T`, so what it guards is asked by the script itself, right before each.
    test.each(installers)('%s places its tools with words a Mac has too', (name) => {
        // Given - the part of the script that places its tools
        const script = scriptOf(name);
        const placing = script.slice(script.indexOf('# invariant: a folder is placed whole'));

        // Then - no command of it takes the option of Linux alone
        expect(placing.match(/^\s*(?:ln|mv) .*$/gmu)).toStrictEqual([
            '    mv "$1" "$2"',
            '        ln -sfn "$share/$root/bin/$name" "$link"',
        ]);
    });

    test.each(installers)('%s leaves what appeared while it was building', (name, commands) => {
        // Given - a person's program, then a person's folder, put where the script writes once its tools are built
        const script = scriptOf(name);
        const root = rootOf(script);
        const [command] = commands;
        const during = (words: string) =>
            script.replace('    sync -f .\n', `    sync -f .\n${words}\n`);
        const program = guest();
        const folder = guest();

        // When - the script comes to place its own
        const refused = [
            program.run(during(`echo owner > "$HOME/.local/bin/${command}"`)),
            folder.run(during(`mkdir "$share/$root"; echo mine > "$share/$root/mine.txt"`)),
        ];

        // Then - it stops, and each is as the person left it
        expect(refused).toStrictEqual([1, 0]);
        expect(readFileSync(join(program.bin, command), 'utf8')).toBe('owner\n');
        expect(readFileSync(join(folder.share, `${root}.aside-1`, 'mine.txt'), 'utf8')).toBe(
            'mine\n',
        );
    });
});
