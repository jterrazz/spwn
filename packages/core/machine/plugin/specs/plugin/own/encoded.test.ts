import { createHash } from 'node:crypto';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { stdinOf, wordsOf } from '../../../__tests__/plugin/stdin.ts';
import { inWorld } from '../../../__tests__/plugin/store.ts';
import { fetched } from '../../../internal/application/fetching.ts';
import { scriptsOf } from '../../../internal/application/seen.ts';
import { installs } from '../../../internal/domain/steps.ts';

const address = 'https://tools.example/install.sh';

// value: a script that prints its first argument, whose letters are given, with a comment in the same encoding, and
// ends by them with no line feed.
function printing(letters: readonly number[]): Uint8Array {
    const [before, after] = ['# ', "\nprintf '%s' "].map((text) => new TextEncoder().encode(text));
    return Uint8Array.from([...(before ?? []), ...letters, ...(after ?? []), ...letters]);
}

// value: a machine whose curl reads those bytes, answered as the machine's own run answers them.
function serving(body: Uint8Array) {
    const dev = inWorld('linux', { beside: new Map(), store: false });
    Object.defineProperty(dev, 'runGiven', {
        value: async () =>
            await Promise.resolve({
                bytes: body,
                errors: '',
                exit: 0,
                output: new TextDecoder().decode(body),
            }),
    });
    return dev;
}

// invariant: a script fetched runs as its maker serves it, byte for byte, whatever its encoding.
describe('encoded', () => {
    test.each(
        (['sh', 'bash'] as const).flatMap((shell) =>
            (
                [
                    ['Latin-1', [0x63, 0x61, 0x66, 0xe9]],
                    ['utf8', [0x63, 0x61, 0x66, 0xc3, 0xa9]],
                    ['the letter U+FFFD', [0x63, 0xef, 0xbf, 0xbd]],
                ] as const
            ).map(([named, letters]) => [shell, named, letters] as const),
        ),
    )('a script %s runs, in %s, prints the very bytes it holds', async (shell, _, letters) => {
        // Given - a script in that encoding, served to the machine
        const body = printing(letters);
        const dev = serving(body);

        // When - it is fetched, and the step that runs it is run
        const read = await fetched(background(), dev, 'tool', address);
        const method = { manager: 'script', names: [], script: { fetch: address, shell } } as const;
        const [step] = installs('tool', {}, method, { body: read, held: new Map(), source: '' });
        if (step === undefined) {
            throw new Error('no step runs it');
        }
        const done = Bun.spawnSync(wordsOf(step), { ...stdinOf(step), stdout: 'pipe' });

        // Then - it printed them, and the sum a person is told is the one of what was served
        expect([...done.stdout]).toStrictEqual([...letters]);
        expect(scriptsOf([{ fetched: true, plugin: 'tool', step }])).toStrictEqual([
            { plugin: 'tool', sum: createHash('sha256').update(body).digest('hex') },
        ]);
    });
});
