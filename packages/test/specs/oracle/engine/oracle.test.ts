import { packageData } from '../../../case/own.ts';
import { bin, pinned } from '../../../double/src/bin.ts';
import { ubuntu } from '../../../double/src/held-systems.ts';
import { refusal } from '../../../double/src/proof.ts';
import { settled } from '../../../double/src/settle.ts';
import { fleet, image, ownHypervisor } from './__setup__/fleet.ts';
import { built, opened, told } from './__setup__/oracle.ts';

describe('oracle', () => {
    afterEach(settled);

    test('the Go oracle built as it ships runs its programs through a bin, and its pinned ones past it', async () => {
        // Given - the oracle built, its engine opened on a bin of Ubuntu alone, and a source added over https
        const linux = await bin(ubuntu(packageData()));
        const made = built();
        const engine = await opened(linux);
        const added = told(linux, ['sources', 'add', 'crew', 'https://example.invalid/crew.git']);
        await engine.ended();
        const ssh = Bun.spawnSync([pinned[0] ?? '', '-V'], {
            env: { HOME: linux.home, PATH: linux.path },
        });

        // Then - its git clone reached the bin and was refused there, and the pinned ssh ran the host's own unread
        expect([
            made && engine.answered,
            added.exit,
            added.stderr.includes('nobody has proven what `git -c core.hooksPath=/dev/null'),
        ]).toStrictEqual([true, 1, true]);
        expect(refusal(() => linux.close())).toStartWith(
            'an emulated system refused 1 run: nobody has proven what `git -c core.hooksPath=/dev/null',
        );
        expect([ssh.exitCode, ssh.stderr.toString().startsWith('OpenSSH')]).toStrictEqual([
            0,
            true,
        ]);
    }, 300_000);

    test('the Go oracle answers a call through a bin, and what one of its engines made the next one reads', async () => {
        // Given - a fleet a story owns; a first engine makes a machine from its image and ends, then a second opens
        const owned = await fleet();
        const made = built();
        const first = await opened(owned, ownHypervisor);
        const created = told(owned, ['machines', 'create', 'dev', '--image', image], ownHypervisor);
        const firstEnded = await first.ended();
        const second = await opened(owned, ownHypervisor);
        const listed = told(owned, ['machines', 'list'], ownHypervisor);
        const secondEnded = await second.ended();
        const { ran } = owned.close();

        // Then - the first engine answered the act, the system's tart cloned the image, and the second engine lists it
        expect([made, first.answered, created, firstEnded]).toStrictEqual([
            true,
            true,
            {
                exit: 0,
                stderr: '',
                stdout: '{"data":{"name":"dev","state":"stopped"},"citation":null,"machine":null}\n',
            },
            0,
        ]);
        expect([second.answered, listed, secondEnded]).toStrictEqual([
            true,
            { exit: 0, stderr: '', stdout: 'dev\tstopped\n' },
            0,
        ]);
        expect(ran).toContain('tart clone <from> <to>');
    }, 300_000);
});
