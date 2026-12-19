import { chmodSync, readdirSync, readFileSync, statSync, utimesSync } from 'node:fs';
import { join } from 'node:path';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { spell } from '../../../internal/application/ssh.ts';
import type { Spelled } from '../../../internal/application/ssh.ts';
import { cleaned, fresh } from '../__setup__/copying.ts';

const context = background();

const key = `ssh-ed25519 ${'A'.repeat(68)}`;

function spelled(at: string, device: string): Spelled {
    return {
        device,
        his: 'Host lab\n  User me\n',
        machines: [
            { hostKey: key, name: 'build' },
            { hostKey: key, name: 'lab' },
        ],
        places: {
            agent: join(at, 'agent.sock'),
            device: join(at, 'ssh/device.pub'),
            hosts: '',
            known: join(at, 'ssh/known_hosts'),
            program: '/Applications/Spwn.app/spwn',
        },
    };
}

// value: every name under a folder, by its path below it, with its permission bits.
function tree(folder: string, below = ''): readonly string[] {
    return readdirSync(join(folder, below))
        .toSorted()
        .flatMap((name) => {
            const path = below === '' ? name : `${below}/${name}`;
            const stat = statSync(join(folder, path));
            const line = `${path} ${(stat.mode % 0o1000).toString(8)}`;
            return stat.isDirectory() ? [line, ...tree(folder, path)] : [line];
        });
}

afterAll(cleaned);

describe('ssh', () => {
    test("the files of Spwn's own ssh are written only in the folder ssh of its state, closed to others, each file 0600", async () => {
        // Given - an empty folder of the program's state
        const [state, at] = await fresh();

        // When - the files are written from two pinned machines, one of which the owner's file declares
        await spell(context, state, spelled(at, 'ssh-ed25519 DEVICE'));

        // Then - only the folder ssh holds anything, 0700, each file 0600; his Include reads no block of his machine
        const included = readFileSync(join(at, 'ssh/included'), 'utf8');
        expect([
            tree(at),
            readFileSync(join(at, 'ssh/known_hosts'), 'utf8'),
            readFileSync(join(at, 'ssh/device.pub'), 'utf8'),
            included.includes('Host build\n'),
            included.includes('Host lab\n'),
            readFileSync(join(at, 'ssh/config'), 'utf8').includes('Host lab\n'),
        ]).toStrictEqual([
            [
                'ssh 700',
                'ssh/config 600',
                'ssh/device.pub 600',
                'ssh/included 600',
                'ssh/known_hosts 600',
            ],
            `build ${key}\nlab ${key}\n`,
            'ssh-ed25519 DEVICE\n',
            true,
            false,
            true,
        ]);
    });

    test('a file whose bytes do not change is never written again', async () => {
        // Given - the files written once, each then dated to the epoch by hand
        const [state, at] = await fresh();
        await spell(context, state, spelled(at, 'ssh-ed25519 DEVICE'));
        const files = ['ssh/config', 'ssh/device.pub', 'ssh/included', 'ssh/known_hosts'];
        for (const file of files) {
            utimesSync(join(at, file), 0, 0);
        }

        // When - they are written again with another device key
        await spell(context, state, spelled(at, 'ssh-ed25519 OTHER'));

        // Then - the device file alone was written anew, still 0600; the others keep their date
        expect([
            files.map((file) => statSync(join(at, file)).mtimeMs === 0),
            tree(at),
            readFileSync(join(at, 'ssh/device.pub'), 'utf8'),
        ]).toStrictEqual([
            [true, false, true, true],
            [
                'ssh 700',
                'ssh/config 600',
                'ssh/device.pub 600',
                'ssh/included 600',
                'ssh/known_hosts 600',
            ],
            'ssh-ed25519 OTHER\n',
        ]);
    });

    test('a folder and files left loose are closed again by the next spell, though no byte of them changes', async () => {
        // Given - the files written once, then the folder opened to all and every file to its group and others
        const [state, at] = await fresh();
        await spell(context, state, spelled(at, 'ssh-ed25519 DEVICE'));
        chmodSync(join(at, 'ssh'), 0o777);
        for (const file of ['ssh/config', 'ssh/device.pub', 'ssh/included', 'ssh/known_hosts']) {
            chmodSync(join(at, file), 0o666);
        }

        // When - they are written again from the same records
        await spell(context, state, spelled(at, 'ssh-ed25519 DEVICE'));

        // Then - the folder is 0700 again and every file 0600
        expect(tree(at)).toStrictEqual([
            'ssh 700',
            'ssh/config 600',
            'ssh/device.pub 600',
            'ssh/included 600',
            'ssh/known_hosts 600',
        ]);
    });
});
