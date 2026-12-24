import { settled } from '@spwn/test/double';
import { mountedAt, readingMounts, systemDisk } from '@spwn/test/mounted';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { writer } from '../../../internal/domain/scripts.ts';
import { cleaned, fresh, names, text } from '../__setup__/copying.ts';

const swapped = 'mv -- "$t/new" "$p" || back';

// value: a rename that the list of mounts follows, as the system's does: a disk goes with the folder put back.
const followed = `mv() { command mv "$@" || return; [ -e "$t/old" ] || echo "${systemDisk}${mountedAt('$p/mnt').trim()}" > 'LIST'; }`;

// value: a home that holds a folder, and a write of a file over it, with the list of mounts given in place of the
// system's and the words of the script changed by the pair given.
async function over(
    list: (site: string) => string,
    change: readonly [string, string] = ['', ''],
): Promise<{ readonly at: string; readonly exit: number; readonly said: string }> {
    const [, at] = await fresh();
    const site = join(at, 'site');
    mkdirSync(join(site, 'mnt'), { recursive: true });
    writeFileSync(join(site, 'mnt', 'theirs'), 'theirs');
    const lines = join(at, 'mounts');
    writeFileSync(lines, list(site));
    const [from, to] = change;
    const script = readingMounts(writer, lines).replace(from, () => to.replaceAll('LIST', lines));
    const done = Bun.spawnSync(
        ['sh', '-c', script, 'sh', at, 'site', 'replace', 'file', '3', '-', '644'],
        {
            env: { HOME: at, PATH: '/usr/bin:/bin' },
            stderr: 'pipe',
            stdin: new TextEncoder().encode('new'),
            stdout: 'pipe',
        },
    );
    return { at, exit: done.exitCode, said: done.stderr.toString() };
}

function aside(at: string): readonly string[] {
    return readdirSync(at).filter((name) => name.startsWith('.spwn-copy.'));
}

describe('mounted', () => {
    afterEach(settled);

    afterAll(cleaned);

    test('a copy never replaces a folder with something mounted in it, whenever it was mounted', async () => {
        // Given - a mount in the folder before the copy, and one made once the folder is renamed aside
        const before = await over((site) => systemDisk + mountedAt(join(site, 'mnt')));
        const during = await over(
            () => systemDisk,
            [
                swapped,
                `${swapped}; echo "${mountedAt('$t/old/mnt').trim()}" >> 'LIST'; ${followed}`,
            ],
        );

        // Then - both are refused and say why, with the folder whole at its name and nothing aside
        const kept = [before, during].map(({ at, exit, said }) => [
            exit,
            text(join(at, 'site/mnt/theirs')),
            aside(at),
            said.startsWith('something is mounted in '),
        ]);
        expect(kept).toStrictEqual([
            [1, 'theirs', [], true],
            [1, 'theirs', [], true],
        ]);
    });

    test('a folder that could not be put back is kept and said, never taken away', async () => {
        // Given - a rename of what came that fails, and one of the old folder back that fails too
        const { at, exit, said } = await over(
            () => systemDisk,
            [swapped, 'chmod 500 "$d"; false || back'],
        );

        // When - the folder of the machine is read again
        Bun.spawnSync(['/bin/chmod', '700', at]);
        const [left = ''] = aside(at);

        // Then - the old one is there whole, under the name it says
        expect([exit, names(join(at, left, 'old'))]).toStrictEqual([1, ['mnt']]);
        expect(said).toContain(`is now ${join(at, left, 'old')}`);
    });

    test('a folder whose name is taken is kept aside and said, never put inside what took it', async () => {
        // Given - a mount seen once the folder is aside, and what came that cannot be moved out of its name
        const { at, exit, said } = await over(
            () => systemDisk,
            [
                `${swapped}\n  free "$t/old" || { echo "$in" >&2; mv -- "$p" "$t/new"; back; }`,
                'mkdir "$p"; back',
            ],
        );

        // Then - it is whole aside, under the name it says, and what took its name holds nothing of it
        const [left = ''] = aside(at);
        expect([exit, names(join(at, 'site')), names(join(at, left, 'old'))]).toStrictEqual([
            1,
            [],
            ['mnt'],
        ]);
        expect(said).toContain(`is now ${join(at, left, 'old')}`);
    });

    test('a folder with nothing mounted in it is replaced', async () => {
        // Given - a mount beside the folder alone
        const { at, exit } = await over((site) => systemDisk + mountedAt(`${site}s`));

        // Then - what came is at its name
        expect([exit, text(join(at, 'site')), aside(at)]).toStrictEqual([0, 'new', []]);
    });
});
