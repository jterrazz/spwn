import { settled } from '@spwn/test/double';

import { installing } from '../../../__tests__/plugin/asked.ts';
import { world } from '../../../__tests__/plugin/standing/standing.ts';

const quiet = '@spwn/hushlogin';
const shell = '@spwn/zsh';

describe('retouched', () => {
    afterEach(settled);

    test('a plugin of the file says what a person did by hand to what it placed, and one with no app stands only then', async () => {
        // Given - a file that names the quiet login, which installs no app, and zsh, both installed and untouched
        const { dev, read } = world({ plugins: JSON.stringify([quiet, shell]) });
        await dev.command(...installing(quiet));
        await dev.command(...installing(shell));
        const before = await read();

        // When - the file of the one is deleted and the block of the other changed, and the apps are read again
        dev.homeFiles.delete('.hushlogin');
        const whole = dev.homeFiles.get('.zprofile') ?? '';
        dev.homeFiles.set('.zprofile', whole.replace(/\n(?=[^\n]*\n$)/u, '\ntrue\n'));
        const after = await read();

        // Then - nothing was said before; after, each says its own, with what brings it back
        expect(before.map((one) => [one.plugin, one.handmade])).toStrictEqual([[shell, undefined]]);
        expect(after).toStrictEqual([
            {
                handmade: {
                    fix: 'Install the plugin again',
                    state: 'gone',
                    why: '~/.hushlogin is gone',
                },
                named: true,
                placed: true,
                plugin: quiet,
            },
            {
                ...before[0],
                named: true,
                plugin: shell,
                handmade: {
                    fix: 'Take the block and its two markers out, remove the plugin, then install it again',
                    state: 'changed',
                    why: 'its block in ~/.zprofile was changed by hand, so it is yours',
                },
            },
        ]);
    });
});
