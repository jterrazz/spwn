import { settled } from '@spwn/test/double';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { mountedIn, mounts } from '../../../../../kernel/step/mounts.ts';
import { cleared, laid, madeHome, onGuest } from '../../../__tests__/engine/guest/guest.ts';

// value: a disk of memory is mounted by `mount -t tmpfs`, which a marked Linux guest has and a Mac does not.
const onLinux = process.platform === 'linux' ? onGuest : describe.skip;

// value: how a removal of a folder ends, and what the look after it finds, a disk of memory being mounted at one place
// with the file `y` on it until then.
function removal(folder: string, at: string, script: string, left: readonly string[]) {
    mkdirSync(at, { recursive: true });
    const [me = '0', group = '0'] = [process.getuid?.() ?? 0, process.getgid?.() ?? 0].map(String);
    const options = `size=1m,mode=0700,uid=${me},gid=${group}`;
    const mount = ['mount', '-t', 'tmpfs', '-o', options, 'tmpfs', at];
    const told = Bun.spawnSync(['sudo', '-n', ...mount], { stderr: 'pipe' });
    if (told.exitCode !== 0) {
        throw new Error(`mount ${at}: ${told.stderr.toString()}`);
    }
    try {
        writeFileSync(join(at, 'y'), 'x');
        const ran = Bun.spawnSync(['/bin/sh', '-c', `${script}\nremoved "$1"`, 'sh', folder]);
        return [ran.exitCode, ...left.map((name) => existsSync(join(folder, name)))];
    } finally {
        Bun.spawnSync(['sudo', '-n', 'umount', at]);
    }
}

describe('emptied', () => {
    afterEach(settled);

    afterAll(cleared);

    onLinux('on a marked Linux guest, where a proof mounts a disk of memory', () => {
        test('what removes a tree empties no disk mounted at that very folder', () => {
            // Given - a folder that is itself where a disk is mounted
            const at = join(madeHome(), 'disk');

            // When - it is removed, with no look of the caller's before
            const said = removal(at, at, mounts, ['y']);

            // Then - refused, and the disk holds what it held
            expect(said).toStrictEqual([mountedIn, true]);
        });

        test('what removes a tree enters no disk in it, even one its look did not tell', () => {
            // Given - a folder with a file and a disk in it, and a list that says no such disk
            const home = madeHome();
            laid(home, { 'tree/deep/x': 'x', mountinfo: '21 1 0:2 / / rw - ext4 a rw\n' });
            const list = join(home, 'mountinfo');
            const blind = mounts.replaceAll('/proc/self/mountinfo', () => `'${list}'`);

            // When - it is removed
            const tree = join(home, 'tree');
            const said = removal(tree, join(tree, 'disk'), blind, ['deep', 'disk/y']);

            // Then - it ends badly, what is on its own disk went, and the other disk holds what it held
            expect(said).toStrictEqual([1, false, true]);
        });
    });
});
