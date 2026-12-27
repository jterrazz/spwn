import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { homed, inTree, unmade } from '../__setup__/homes.ts';

const guest = join(import.meta.dir, '__fixtures__/guest.ts');

// value: a path each system ships or not, a folder of a Mac's own system among them, and one none does.
const paths = ['/bin/zsh', '/System/Library/Fonts', '/opt/homebrew/bin/brew', '/usr/share/nothing'];

afterAll(async () => {
    await unmade();
});

describe('together', () => {
    // invariant: a guest answers a path it is asked among others as it answers it alone, so a plan that asks its
    // probes in one run finds what a plan that asks them one by one finds.
    test.each(['linux', 'macos'] as const)(
        'a fresh %s answers the paths asked together as it answers each alone',
        (system) => {
            // Given - a guest as it is made
            const state = join(homed(), 'guest.json');
            writeFileSync(state, JSON.stringify({ held: [], ran: [], refused: [], system }));
            const ask = (...words: readonly string[]) =>
                inTree([process.execPath, guest, state, ...words], { PATH: '/usr/bin:/bin' });

            // When - each path is asked alone, then all of them in the one run a plan asks them in
            const alone = paths.map((path) => ask('test', '-e', path).exit);
            const batch = ask(
                '/bin/sh',
                '-c',
                'while [ "$#" -gt 1 ]; do\n    shift 2\ndone',
                'sh',
                ...paths.flatMap((path) => ['path', path]),
            );

            // Then - the same answers, the shipped paths there on a Mac alone
            expect(alone).toStrictEqual(system === 'macos' ? [0, 0, 0, 1] : [1, 1, 1, 1]);
            expect(batch.stdout.trim().split('\n').map(Number)).toStrictEqual(alone);
        },
    );

    // invariant: asked for a word when a program is missing, a guest prints it only for one it does not hold.
    test('a fresh Ubuntu says a program absent until its script ran', () => {
        // Given - a guest as it is made, then one a script brought uv to
        const state = join(homed(), 'guest.json');
        const words = 'command -v "$1" >/dev/null 2>&1 || echo absent';
        const looked = (...held: readonly string[]) => {
            writeFileSync(state, JSON.stringify({ held, ran: [], refused: [], system: 'linux' }));
            const asked = [process.execPath, guest, state, '/bin/sh', '-c', words, 'sh', 'uv'];
            return inTree(asked, { PATH: '/usr/bin:/bin' }).stdout;
        };

        // Then - absent, then nothing
        expect([looked(), looked('uv')]).toStrictEqual(['absent\n', '']);
    });
});
