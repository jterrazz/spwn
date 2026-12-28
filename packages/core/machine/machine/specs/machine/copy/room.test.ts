import { statSync, truncateSync, writeFileSync } from 'node:fs';
import { constants } from 'node:os';
import { join } from 'node:path';

import { filling } from '../../../../../engine/system/__tests__/environment/installed.ts';
import type { Files } from '../../../../../engine/system/contract/files.ts';
import { progressingOn } from '../../../../../kernel/call/progress.ts';
import type { Measure } from '../../../../../kernel/call/progress.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { from } from '../../../../../kernel/failure/mode.ts';
import { bytesOf, cleaned, copying, names, spread } from '../../../__tests__/machine/copying.ts';
import type { Copying } from '../../../__tests__/machine/copying.ts';
import { sh } from '../../../__tests__/machine/shell.adapter.ts';
import { Copier } from '../../../internal/application/copy.ts';
import { copying as foretold } from '../../../internal/application/copying.ts';
import type { Shell } from '../../../internal/application/gateway/guest.ts';
import { Marks, unkept } from '../../../internal/application/marks.ts';
import { prover, reader } from '../../../internal/domain/scripts.ts';
import { homeOf } from '../../../internal/infrastructure/own/homed.ts';

const mebi = 1024 * 1024;

// value: what a Mac's `df` prints of a volume whose name holds a space, by the KiB it has free.
function columns(free: number): string {
    return [
        'Filesystem 1024-blocks Used Available Capacity Mounted on',
        `/dev/disk3s5 971350180 1 ${String(free)} 94% /Volumes/My disk`,
        '',
    ].join('\n');
}

// value: a machine whose every script runs with a program of the system stood in by a function of the shell.
function standing(program: string): (home: string) => Copying['shells'][number] {
    return (home) => {
        const shell = sh(home, join(home, '..'));
        const run: Shell['run'] = async (
            context,
            [one = '', two = '', script = '', ...more],
            input,
        ) => await shell.run(context, [one, two, `${program}\n${script}`, ...more], input);
        return { ...shell, run };
    };
}

// value: a copier whose home of this Mac stands on a disk with so many KiB free, its files through the door handed.
function copierOn(c: Copying, free: number, files: Files = c.files): Copier {
    const { guests, mac, machines } = c;
    const programs = {
        run: async () => await Promise.resolve({ errors: '', exit: 0, output: columns(free) }),
    };
    const homed = async () => await Promise.resolve({ account: '', files, path: mac });
    const home = homeOf({ homed, programs });
    return new Copier({ guests, home, machines, marks: new Marks(unkept()), project: mac });
}

// value: what a copy over what is there answers, then what its plan does.
async function both(copier: Copier, source: string, destination: string): Promise<string[]> {
    const input = { destination, overwrite: 'true', source };
    const said: string[] = [];
    for (const act of [
        async () => await copier.copy(background(), input),
        async () => await foretold(copier, background(), input),
    ]) {
        try {
            await act();
            said.push('done');
        } catch (error) {
            said.push(from(error).message);
        }
    }
    return said;
}

// value: the door of the files of a home whose disk is full after two parts of a file, or whose quota is.
async function fullOf(c: Copying, errno?: number): Promise<Files> {
    const told = await filling(2, errno).opened(join(c.mac, '../state'), join(c.mac, '..'));
    if ('refused' in told) {
        throw new Error(told.refused);
    }
    return await told.local.files(c.mac);
}

afterAll(cleaned);

// invariant: a copy that would fill the disk it lands on is refused before its first byte, with both numbers, and one
// whose disk fills on the way leaves nothing of it and the old file whole.
describe('room', () => {
    test('a disk of this Mac with no room refuses before the first byte, with both numbers', async () => {
        // Given - a film of 2 MiB in a machine, an old one here, and a disk with 1.5 MiB free, then with 3
        const c = await copying('real');
        writeFileSync(join(c.homes.get('build') ?? '', 'film.mov'), spread(2 * mebi));
        writeFileSync(join(c.mac, 'Downloads/film.mov'), 'old');
        const to = `${c.mac}/Downloads/film.mov`;

        // When - it is copied here and foretold on each
        const small = await both(copierOn(c, 1536), 'build:film.mov', to);
        const read = c.shells.flatMap(({ asked }) =>
            asked.filter((words) => words[2] === reader || words[2] === prover),
        );
        const kept = [bytesOf(to).length, names(join(c.mac, 'Downloads'))];
        const large = await both(copierOn(c, 3072), 'build:film.mov', to);

        // Then - the first says what it needs and what there is, no byte read nor summed there, the old one whole; the second
        // Then - has room
        const told = `machine.no-room: ${to}: it needs 2 MiB and the disk there has 1.5 MiB free`;
        expect([small, read]).toStrictEqual([[told, told], []]);
        expect(kept).toStrictEqual([3, ['film.mov']]);
        expect(large).toStrictEqual(['done', 'done']);
        expect(statSync(to).size).toBe(2 * mebi);
    });

    test('a disk of a machine with no room refuses before the first byte, a folder needing its room twice', async () => {
        // Given - a machine with 1.5 MiB free, an old film in it, a film of 2 MiB here and a folder of 1 MiB
        const c = await copying(standing(`df() { printf '%s' '${columns(1536)}'; }`));
        const build = c.homes.get('build') ?? '';
        writeFileSync(join(build, 'film.mov'), 'old');
        writeFileSync(join(c.mac, 'Downloads/film.mov'), spread(2 * mebi));
        writeFileSync(join(c.mac, 'Projects/site/film.mov'), spread(mebi));

        // When - each is copied there and foretold, and a small file is copied
        const film = await both(c.copier, `${c.mac}/Downloads/film.mov`, 'build:film.mov');
        const site = await both(c.copier, `${c.mac}/Projects/site`, 'build:new/site');
        const small = await both(c.copier, `${c.mac}/Documents/report.pdf`, 'build:.');

        // Then - each says what it needs and what there is, nothing is laid there, and the small one landed
        const told =
            'machine.no-room: build:~/film.mov: it needs 2 MiB and the disk there has 1.5 MiB free';
        expect(film).toStrictEqual([told, told]);
        const twice =
            'machine.no-room: build:~/new/site: it needs 2.1 MiB and the disk there has 1.5 MiB free';
        expect(site).toStrictEqual([twice, twice]);
        expect(small).toStrictEqual(['done', 'done']);
        expect(names(build)).toStrictEqual(['film.mov', 'report.pdf']);
        expect(bytesOf(join(build, 'film.mov'))).toHaveLength(3);
    });

    test('a disk that fills on the way leaves no part of it and the old file whole, at both ends', async () => {
        // Given - an old film at each end, a new one of 2 MiB at the other, and disks that fill on the way
        const cut = `cat() { head -c 4096; echo "cat: write error: No space left on device" >&2; return 1; }`;
        const c = await copying(standing(cut));
        const build = c.homes.get('build') ?? '';
        const here = join(c.mac, 'Downloads');
        writeFileSync(join(build, 'film.mov'), 'old');
        writeFileSync(join(build, 'new.mov'), spread(2 * mebi));
        writeFileSync(join(here, 'film.mov'), 'old');
        writeFileSync(join(here, 'new.mov'), spread(2 * mebi));

        // When - each is copied over the old one
        const [there] = await both(c.copier, `${here}/new.mov`, 'build:film.mov');
        const full = copierOn(c, 1024 * mebi, await fullOf(c));
        const [back] = await both(full, 'build:new.mov', `${here}/film.mov`);

        // Then - both say that the disk filled, and each old film is whole and alone
        const filled = 'the disk there filled during the copy';
        expect(there).toBe(`machine.no-room: build:film.mov: ${filled}`);
        expect(back).toBe(`machine.no-room: ${here}/film.mov: ${filled}`);
        expect([names(build), names(here)]).toStrictEqual([
            ['film.mov', 'new.mov'],
            ['film.mov', 'new.mov'],
        ]);
        expect([build, here].map((at) => bytesOf(join(at, 'film.mov')).length)).toStrictEqual([
            3, 3,
        ]);
    });

    test('a quota that fills on the way is told as no room, by its name, and never as a failure of the host', async () => {
        // Given - an old film at each end, a new one of 2 MiB at the other, and quotas that fill on the way
        const cut = `cat() { head -c 4096; echo "cat: write error: Disk quota exceeded" >&2; return 1; }`;
        const c = await copying(standing(cut));
        const build = c.homes.get('build') ?? '';
        const here = join(c.mac, 'Downloads');
        for (const at of [build, here]) {
            writeFileSync(join(at, 'film.mov'), 'old');
            writeFileSync(join(at, 'new.mov'), spread(2 * mebi));
        }

        // When - each is copied over the old one
        const [there] = await both(c.copier, `${here}/new.mov`, 'build:film.mov');
        const full = copierOn(c, 1024 * mebi, await fullOf(c, constants.errno.EDQUOT));
        const [back] = await both(full, 'build:new.mov', `${here}/film.mov`);

        // Then - both say that the quota filled, and each old film is whole
        const filled = 'the quota on the disk there filled during the copy';
        expect(there).toBe(`machine.no-room: build:film.mov: ${filled}`);
        expect(back).toBe(`machine.no-room: ${here}/film.mov: ${filled}`);
        expect([build, here].map((at) => bytesOf(join(at, 'film.mov')).length)).toStrictEqual([
            3, 3,
        ]);
    });

    test('a big file tells how far its copy is, as a percent of its size', async () => {
        // Given - a film of 20 MiB, and what an operation is told
        const c = await copying('real');
        writeFileSync(join(c.mac, 'Downloads/film.mov'), '');
        truncateSync(join(c.mac, 'Downloads/film.mov'), 20 * mebi);
        const steps: string[] = [];
        const seen: Measure[] = [];
        const context = progressingOn(background(), {
            measure: (measure) => {
                seen.push(measure);
            },
            step: (name) => {
                steps.push(name);
            },
        });

        // When - it is copied, then a small one
        const input = { destination: 'build:.', overwrite: '' };
        await c.copier.copy(context, { ...input, source: `${c.mac}/Downloads/film.mov` });
        await c.copier.copy(context, { ...input, source: `${c.mac}/Documents/report.pdf` });

        // Then - one step, its measure rising to the whole
        expect(steps).toStrictEqual(['Copy film.mov']);
        expect(seen.at(-1)).toStrictEqual({ kind: 'percent', size: 20 * mebi, value: 100 });
        const values = seen.map(({ value }) => value);
        expect(values).toStrictEqual(values.toSorted((one, other) => one - other));
    });
});
