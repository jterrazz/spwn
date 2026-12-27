import { example } from '@spwn/extensions/example';

import { Program } from '../../../../../kernel/command/command.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { over } from '../../../composition.ts';
import type { Process } from '../../../composition.ts';

async function told(
    process: Process,
    ...args: readonly string[]
): Promise<readonly [number, string]> {
    const core = over({ process, started: { pid: 41, since: '', socket: '' } }, {}, example());
    const [exit, answered] = await new Program({ calls: core.calls, name: 'spwn' }).told(
        background(),
        ['engine', ...args],
    );
    return [exit, answered.trim()];
}

// value: a program no folder of the PATH holds, with another file at the place of its link, or none.
const standing = (path: string): Process => ({
    answers: () => true,
    first: async () => await Promise.resolve({ own: false, path: '' }),
    held: () => true,
    linked: async () => await Promise.resolve(''),
    taken: async () => await Promise.resolve(path),
});

describe('linked', () => {
    // invariant: a program linked outside the PATH that was sent is said with its folder, never as a link to make.
    test('a program linked where the install links it, outside the PATH sent, asks for the PATH and for no link', async () => {
        // Given - a program no folder of the PATH holds, its own link standing in the folder of the install
        const process: Process = {
            answers: () => true,
            first: async () => await Promise.resolve({ own: false, path: '' }),
            held: () => true,
            linked: async () => await Promise.resolve('/home/o/.local/bin'),
        };

        // When - the doctor is asked with a short PATH
        const [, answered] = await told(process, 'doctor', '--path', '/usr/bin:/bin');

        // Then - its repair is the PATH
        expect(answered).toContain('"check":"path"');
        expect(answered).toContain('is linked in /home/o/.local/bin, which is not on the PATH');
        expect(answered).toContain('add /home/o/.local/bin to PATH');
        expect(answered).not.toContain('ln -s');
    });

    // invariant: a link to a place macOS takes away with the app is never offered: Spwn is moved first.
    test('a program macOS runs from a temporary place is asked to be moved to Applications, never to be linked there', async () => {
        // Given - a program macOS translocated, that no folder of the PATH holds
        const place =
            '/private/var/folders/x/AppTranslocation/1/d/Spwn.app/Contents/Resources/bin/spwn';
        const process: Process = {
            answers: () => true,
            bundled: () => place,
            first: async () => await Promise.resolve({ own: false, path: '' }),
            held: () => true,
            linked: async () => await Promise.resolve(''),
        };

        // When - the doctor is asked with a PATH
        const [, answered] = await told(process, 'doctor', '--path', '/usr/bin:/bin');

        // Then - it says to move Spwn, and offers no link to that place
        expect(answered).toMatch(/move Spwn.*\.app to Applications/u);
        expect(answered).not.toContain('ln -s');
        expect(answered).not.toContain('AppTranslocation');
    });

    // invariant: `ln -s` fails on a name another file holds, so what stands there is said before the link is.
    test('a name another file holds where the link would go is asked to be moved first, and a free one is not', async () => {
        // Given - a program no folder of the PATH holds, with another file at the place of its link, then none

        // When - the doctor is asked with a PATH for each
        const [, taken] = await told(
            standing('/home/o/.local/bin/spwn'),
            'doctor',
            '--path',
            '/usr/bin:/bin',
        );
        const [, free] = await told(standing(''), 'doctor', '--path', '/usr/bin:/bin');

        // Then - the file is named and moved before the link is made, and a free place only gets the link
        expect(taken).toMatch(/move \/home\/o\/\.local\/bin\/spwn away.*ln -s/u);
        expect(free).toContain('ln -s');
        expect(free).not.toContain('away');
    });

    // invariant: a quit never says Spwn is closed when the app is about to start its engine again.
    test.each([
        { back: true, says: 1 },
        { back: false, says: 0 },
    ])(
        'a quit and its plan say the engine comes back when it does: $back',
        async ({ back, says }) => {
            // Given - an engine held open, that its app starts again or not
            const ends: boolean[] = [];
            const process: Process = {
                answers: () => true,
                comesBack: () => back,
                end: (again) => {
                    ends.push(again);
                    return true;
                },
                held: () => true,
            };

            // When - its quit is planned, then asked
            const [, plan] = await told(process, 'quit', '--plan');
            const [exit, answered] = await told(process, 'quit', '--yes');

            // Then - both say it, or neither, and the end is asked all the same
            const counted = [plan, answered].map((one) => one.split('starts it again').length - 1);
            expect([exit, counted, ends]).toStrictEqual([0, [says, says], [false]]);
        },
    );
});
