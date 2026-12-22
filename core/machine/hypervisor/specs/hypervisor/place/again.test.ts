import { rmSync } from 'node:fs';
import { join } from 'node:path';

import { leaf } from '../../../../../kernel/configuration/place.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { opener, standing, unplaced as unread } from '../../../composition.ts';
import { tartHeld, tartUntrusted, unplaced } from '../../../contract/modes.ts';
import { owned } from '../../../internal/infrastructure/tart/owned.ts';
import { code } from '../../__setup__/contract.ts';
import type { Disk } from '../../__setup__/disk.ts';
import { fetching, unpacking } from '../../__setup__/release.adapter.ts';
import { Runner } from '../../__setup__/runner.adapter.ts';
import type { Program } from '../../__setup__/runner.adapter.ts';
import { disk } from '../__setup__/disk.adapter.ts';
import { hex, hosting, macho, none, ownTart, program, sealed, sumName } from '../__setup__/told.ts';

const context = background();
const archive = new Uint8Array([0x1f, 0x8b, 0x08, 0x00, 0xff, 0xfe, 0x80]);
const release = { digest: hex(archive), url: 'https://example.test/tart.tar.gz' };
const guest = 'vms/vms/dev/config.json';
const body = 'a program\n';
const placing = ['/bin/ps', '/usr/bin/curl', '/usr/bin/tar', '/usr/bin/tar', '/bin/ps'];

// value: a Mac whose engine placed its tart once and holds one machine, the runs it lists and what its `curl` serves.
async function mac(given: { readonly fetched?: Uint8Array; readonly runs?: () => string } = {}) {
    const folder = sealed(await disk(leaf)).lay('tart/LICENSE', 'theirs\n', 0o644);
    folder.lay(guest, '{"os":"linux"}', 0o600);
    const at = join(folder.root, program);
    const ps: Program = {
        answers: () => ({ errors: '', exit: 0, output: given.runs?.() ?? '/sbin/launchd\n' }),
    };
    const runner = new Runner({
        [at]: { answers: none },
        '/bin/ps': ps,
        '/usr/bin/curl': fetching(given.fetched ?? archive),
        '/usr/bin/tar': unpacking(body),
    });
    const installs = {
        installed: async () => {
            const { bytes, there } = folder.holds(program);
            const head = there && bytes.length > 0 ? macho : new Uint8Array();
            return await Promise.resolve(there ? { ...ownTart(), head, path: at } : undefined);
        },
    };
    const opening = {
        data: folder.root,
        files: folder.files,
        folder: async () => await Promise.resolve(folder.files),
        hosting,
        installs,
        runner,
    };
    return { at, folder, opening, runner };
}

const programsOf = (runner: Runner) => runner.asked().map((one) => one.program);
const textOf = (folder: Disk, name: string) => new TextDecoder().decode(folder.holds(name).bytes);

const taken = (folder: Disk): void => {
    rmSync(join(folder.root, program));
};

describe('again', () => {
    test.each([
        ['is gone', taken],
        [
            'was emptied',
            (folder: Disk): void => {
                folder.lay(program, '', 0o755);
            },
        ],
    ] as const)(
        'a tart whose program %s is placed again from the release, held to its sum, and no machine is touched',
        async (_said, broken) => {
            // Given - the folder an earlier placing left, its program no more
            const { folder, opening, runner } = await mac();
            broken(folder);

            // When - the hypervisor is opened
            await owned(context, opening, release);

            // Then - the program and its sum are the release's, nothing is left beside, and the machine is as it was
            expect(programsOf(runner)).toStrictEqual(placing);
            expect([textOf(folder, program), textOf(folder, sumName)]).toStrictEqual([
                body,
                hex(new TextEncoder().encode(body)),
            ]);
            expect([folder.names(), textOf(folder, guest)]).toStrictEqual([
                ['tart', 'vms'],
                '{"os":"linux"}',
            ]);
        },
    );

    test('a release of another sum replaces nothing, and what stood there stays', async () => {
        // Given - a program gone, and an address that serves other bytes
        const { folder, opening } = await mac({ fetched: new Uint8Array([...archive, 0x0a]) });
        taken(folder);

        // When - the hypervisor is opened
        const said = await code(owned(context, opening, release));

        // Then - it is refused, and the folder is as it was
        expect([said, folder.names(), textOf(folder, 'tart/LICENSE')]).toStrictEqual([
            unplaced.code,
            ['tart', 'vms'],
            'theirs\n',
        ]);
    });

    test.each([
        ['a file Spwn did not put there', 'tart/tart', 'mine\n'],
        ['a sum that is none of a placing', sumName, 'not a sum'],
    ] as const)(
        'a folder that holds %s is refused and left as it is',
        async (_said, name, held) => {
            // Given - a program gone, and that file in the folder
            const { folder, opening, runner } = await mac();
            taken(folder);
            folder.lay(name, held, 0o600);

            // When - the hypervisor is opened
            const said = await code(owned(context, opening, release));

            // Then - nothing is fetched, and the file is there still
            expect([said, programsOf(runner), textOf(folder, name)]).toStrictEqual([
                tartUntrusted.code,
                ['/bin/ps'],
                held,
            ]);
        },
    );

    test('while a machine runs none is placed, before the fetch or after it, and it is said; once none runs it is', async () => {
        // Given - a program gone while a run of it holds a machine, then one seen only after the fetch
        const lists = ['run', '', 'run', '', ''];
        const at = { path: '' };
        const { folder, opening, runner, ...held } = await mac({
            runs: () => (lists.shift() === 'run' ? `${at.path}\n` : '/sbin/launchd\n'),
        });
        at.path = held.at;
        taken(folder);

        // When - the hypervisor is opened three times
        const first = await code(owned(context, opening, release));
        const early = programsOf(runner);
        const second = await code(owned(context, opening, release));
        const kept = folder.there(program);
        await owned(context, opening, release);

        // Then - the first fetches nothing, neither places, and the third does
        expect([first, early, second, kept]).toStrictEqual([
            tartHeld.code,
            ['/bin/ps'],
            tartHeld.code,
            false,
        ]);
        expect(textOf(folder, program)).toBe(body);
    });

    test('an engine that opened its tart sees it go, says why and what waits, and reads its machines once it is back', async () => {
        // Given - an open hypervisor, its program gone while a machine runs
        const at = { path: '' };
        const { folder, opening, ...held } = await mac({ runs: () => `${at.path}\n` });
        at.path = held.at;
        const open = opener(opening);
        const before = await open(context);
        taken(folder);

        // When - it is asked, told to the doctor, then asked with the program back
        const refused = await open(context).then(
            () => undefined,
            (error: unknown) => error,
        );
        const told = await standing(opening)(context);
        sealed(folder);
        const after = await open(context);

        // Then - the list says a machine is waited for, the doctor too, and the same hypervisor goes on
        expect(unread(refused)).toBe(`${tartHeld.when}: ${tartHeld.repair}`);
        expect(told?.says).toContain('is missing, and waits for a machine to stop');
        expect(after).toBe(before);
    });

    test('an engine that opened its tart places it again at the next ask', async () => {
        // Given - an open hypervisor, its program gone, and no machine that runs
        const { folder, opening, runner } = await mac();
        const open = opener(opening);
        await open(context);
        taken(folder);

        // When - two ask at once
        const said = await Promise.all([code(open(context)), code(open(context))]);

        // Then - one fetch is made for both, of the release this build pins, whose sum the proof's bytes have not
        expect(said).toStrictEqual([unplaced.code, unplaced.code]);
        expect(programsOf(runner)).toStrictEqual(['/bin/ps', '/usr/bin/curl']);
    });
});
