import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { cleared, guest, installers, rootOf, scriptOf } from './__setup__/guest.ts';

// value: one line of the system's list of mounts, of something mounted at the place given.
function line(place: string): string {
    return `30 22 0:21 / ${place} rw - ext4 /dev/sda1 rw\n`;
}

afterEach(cleared);

// invariant: a folder of the person mounted in the scratch folder of a job would lose its files to `rm`, so the scripts
// ask the system's own list first.
describe('mounted', () => {
    test.each(installers)('%s removes no scratch folder with something mounted in it', (name) => {
        // Given - a scratch folder an earlier run left, and a list of mounts with one in it
        const at = guest();
        const family = rootOf(scriptOf(name)).replace(/-\d.*$/u, '');
        const stage = join(at.share, `.${family}.part`);
        const list = join(at.home, 'mounts');
        const script = scriptOf(name).replace('/proc/self/mountinfo', () => list);
        mkdirSync(join(stage, 'mine'), { recursive: true });
        writeFileSync(join(stage, 'mine/file'), 'mine');
        writeFileSync(list, line(`${stage}/mine`));

        // When - the script runs, then runs again with nothing mounted in the folder
        const refused = at.run(script);
        const said = at.lastWord(script);
        const kept = existsSync(join(stage, 'mine/file'));
        writeFileSync(list, line(`${stage}-other`));

        // Then - the first stops with the file there, and the second installs and leaves no scratch folder
        expect([refused, kept]).toStrictEqual([1, true]);
        expect(said).toBe(
            `Something is mounted in ~/.local/share/.${family}.part. Unmount it, then apply the job again.`,
        );
        expect([at.run(script), existsSync(stage)]).toStrictEqual([0, false]);
    });
});
