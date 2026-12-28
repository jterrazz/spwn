import { settled } from '@spwn/test/double';
import { mountedAt, readingMounts, systemDisk } from '@spwn/test/mounted';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { cleaned, fresh, names, text } from '../../../__tests__/machine/copying.ts';
import { signed } from '../../../__tests__/machine/seen.ts';
import { programsBeside } from '../../../__tests__/machine/shell.adapter.ts';
import { writer } from '../../../internal/domain/scripts.ts';

const swapped = 'mv -- "$t/new" "$p" || back';

// value: a rename that the list of mounts follows, as the system's does: a disk goes with the folder put back.
const followed = `mv() { command mv "$@" || return; [ -e "$t/old" ] || echo "${systemDisk}${mountedAt('$p/mnt').trim()}" > 'LIST'; }`;

// value: the trade in one step, then the same with a disk mounted in what it took away before it is looked at, the list
// of mounts followed as the names are traded back.
const looked = 'free "$t/new" || { echo "$in" >&2; traded "$t/new" "$p" ||';
const mountedLate = `echo "${mountedAt('$t/new/mnt').trim()}" >> 'LIST'; free "$t/new" || { echo "$in" >&2; traded "$t/new" "$p" && echo "${systemDisk.trim()}" > 'LIST' ||`;

// value: a home that holds a folder, and a write of a file over it, with the list of mounts given in place of the
// system's and the words of the script changed by the pair given; the names trade places in one step only when asked,
// as on a machine with no perl otherwise.
async function over(
    list: (site: string) => string,
    change: readonly [string, string] = ['', ''],
    trades = false,
): Promise<{ readonly at: string; readonly exit: number; readonly said: string }> {
    const [, at] = await fresh();
    const site = join(at, 'site');
    mkdirSync(join(site, 'mnt'), { recursive: true });
    writeFileSync(join(site, 'mnt', 'theirs'), 'theirs');
    const lines = join(at, 'mounts');
    writeFileSync(lines, list(site));
    const [from, to] = change;
    const script = readingMounts(
        trades ? writer : writer.replace('perl -e', 'false'),
        lines,
    ).replace(from, () => to.replaceAll('LIST', lines));
    const done = Bun.spawnSync(
        ['sh', '-c', script, 'sh', at, 'site', 'replace', 'file', '3', '644'],
        {
            env: { HOME: at, PATH: programsBeside(at) },
            stderr: 'pipe',
            stdin: signed(new TextEncoder().encode('new')),
            stdout: 'pipe',
        },
    );
    return { at, exit: done.exitCode ?? -1, said: done.stderr.toString() };
}

function besides(site: string): string {
    return systemDisk + mountedAt(`${site}s`);
}

function aside(at: string): readonly string[] {
    return readdirSync(at).filter((name) => name.startsWith('.spwn-copy.'));
}

describe('mounted', () => {
    afterEach(settled);

    afterAll(cleaned);

    test('a copy never replaces a folder with something mounted in it, whenever it was mounted', async () => {
        // Given - a mount in the folder before the copy, and one made once the folder is renamed aside, or traded
        const before = await over((site) => systemDisk + mountedAt(join(site, 'mnt')));
        const during = await over(
            () => systemDisk,
            [
                swapped,
                `${swapped}; echo "${mountedAt('$t/old/mnt').trim()}" >> 'LIST'; ${followed}`,
            ],
        );
        const traded = await over(() => systemDisk, [looked, mountedLate], true);

        // Then - each is refused and says why, with the folder whole at its name and nothing aside
        const kept = [before, during, traded].map(({ at, exit, said }) => [
            exit,
            text(join(at, 'site/mnt/theirs')),
            aside(at),
            said.startsWith('something is mounted in '),
        ]);
        expect(kept).toStrictEqual([
            [1, 'theirs', [], true],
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
                `${swapped}\n    free "$t/old" || { echo "$in" >&2; mv -- "$p" "$t/new"; back; }`,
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
        const renamed = await over(besides);
        const traded = await over(besides, undefined, true);

        // Then - what came is at its name, by two renames or by one trade
        expect(
            [renamed, traded].map(({ at, exit }) => [exit, text(join(at, 'site')), aside(at)]),
        ).toStrictEqual([
            [0, 'new', []],
            [0, 'new', []],
        ]);
    });
});
