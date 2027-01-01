import { judgeOf, realKernel } from '@spwn/core/engine/system';
import { background } from '@spwn/core/kernel/confirmation/context';
import { mkdirSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { followersBy, straightened } from '../followers.ts';
import { cleared, short } from './support/ground.ts';

afterEach(cleared);

const judge = judgeOf(
    realKernel((code) => {
        throw new Error(`the proof asked to end with ${String(code)}`);
    }),
);

describe('followers', () => {
    test('every spelling of one path is the same file, and a name of the Library stays as it is', async () => {
        // Given - a file, a link to its folder, and machines that follow it by four spellings
        const root = realpathSync(short());
        mkdirSync(join(root, 'fleet'));
        writeFileSync(join(root, 'fleet/dev.yaml'), 'kind: machinefile\n');
        symlinkSync(join(root, 'fleet'), join(root, 'other'));
        const spelled = [
            `${root}/fleet/../fleet/dev.yaml`,
            `${root}//fleet/./dev.yaml`,
            `${root}/other/dev.yaml`,
            `${root}/gone/../away.yaml`,
            '@fleet/dev',
        ];

        // When - what they follow is asked
        const { following } = straightened(
            async () =>
                await Promise.resolve(spelled.map((file, at) => ({ file, machine: String(at) }))),
            judge,
        );
        const found = await following?.(background());
        const files = found?.map(({ file }) => file);

        // Then - the first three are the one file
        const one = join(root, 'fleet/dev.yaml');
        expect(files).toStrictEqual([one, one, one, join(root, 'away.yaml'), '@fleet/dev']);
    });

    test('the machines of one source are those that follow a file of it', async () => {
        // Given - machines on two sources
        const ask = followersBy(
            async () =>
                await Promise.resolve([
                    { file: '@fleet/dev', machine: 'one' },
                    { file: '@fleet-two/dev', machine: 'two' },
                ]),
        );

        // Then - the one source names its own
        await expect(ask(background(), 'fleet')).resolves.toStrictEqual(['one']);
    });
});
