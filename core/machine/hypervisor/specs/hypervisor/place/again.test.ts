import { rmSync } from 'node:fs';
import { join } from 'node:path';

import { app, leaf } from '../../../../../kernel/configuration/place.ts';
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
// value: what the release lays in its app beside its program.
const rest = [
    'Info.plist',
    'Resources/Assets.car',
    'Resources/UPW Tart.icns',
    '_CodeSignature/CodeResources',
    'embedded.provisionprofile',
];
const placing = ['/bin/ps', '/usr/bin/curl', '/usr/bin/tar', '/usr/bin/tar', '/bin/ps'];

// value: a Mac whose engine placed its tart once and holds one machine, the runs it lists and what its `curl` serves.
async function mac(
    given: {
        readonly curl?: Program;
        readonly fetched?: Uint8Array;
        readonly ps?: Program;
        readonly runs?: () => string;
    } = {},
) {
    const folder = sealed(await disk(leaf)).lay('tart/LICENSE', 'theirs\n', 0o644);
    for (const name of rest) {
        folder.lay(`tart/tart.app/Contents/${name}`, 'theirs\n', 0o644);
    }
    folder.lay(guest, '{"os":"linux"}', 0o600);
    const at = join(folder.root, program);
    const ps: Program = {
        answers: () => ({ errors: '', exit: 0, output: given.runs?.() ?? '/sbin/launchd\n' }),
    };
    const runner = new Runner({
        [at]: { answers: none },
        '/bin/ps': given.ps ?? ps,
        '/usr/bin/curl': given.curl ?? fetching(given.fetched ?? archive),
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

async function refusal(asked: Promise<unknown>): Promise<unknown> {
    try {
        await asked;
        return undefined;
    } catch (error) {
        return error;
    }
}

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
        ['a file put beside its program', 'tart/tart.app/Contents/MacOS/mine', 'mine\n'],
        ['a folder put in its app', 'tart/tart.app/Contents/mine/kept', 'mine\n'],
        [
            'a folder where the release lays a file',
            'tart/tart.app/Contents/Info.plist/kept',
            'mine\n',
        ],
        ['a sum that is none of a placing', sumName, 'not a sum'],
    ] as const)(
        'a folder that holds %s is refused and left as it is',
        async (_said, name, held) => {
            // Given - a program gone, and that file in the folder
            const { folder, opening, runner } = await mac();
            taken(folder);
            rmSync(join(folder.root, 'tart/tart.app/Contents/Info.plist'));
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

    test('a file put in its app while the release is fetched stays, and nothing is placed', async () => {
        // Given - a program gone, and a file laid beside it during the fetch
        const mine = 'tart/tart.app/Contents/MacOS/mine';
        const at: { folder?: Disk } = {};
        const { folder, opening } = await mac({
            curl: {
                answers: async (command) => {
                    at.folder?.lay(mine, 'mine\n', 0o600);
                    return await (fetching(archive).answers?.(command) ??
                        Promise.reject(new Error('no curl')));
                },
            },
        });
        at.folder = folder;
        taken(folder);

        // When - the hypervisor is opened
        const said = await code(owned(context, opening, release));

        // Then - it is refused by the name of that file, which is there still, and nothing is left beside
        expect([said, textOf(folder, mine), folder.names()]).toStrictEqual([
            tartUntrusted.code,
            'mine\n',
            ['tart', 'vms'],
        ]);
    });

    test('a program that came to its place while the release is fetched is kept', async () => {
        // Given - a program gone, and another laid at its place during the fetch
        const at: { folder?: Disk } = {};
        const { folder, opening } = await mac({
            curl: {
                answers: async (command) => {
                    at.folder?.lay(program, 'theirs\n', 0o755);
                    return await (fetching(archive).answers?.(command) ??
                        Promise.reject(new Error('no curl')));
                },
            },
        });
        at.folder = folder;
        taken(folder);

        // When - the hypervisor is opened
        const said = await code(owned(context, opening, release));

        // Then - nothing is placed over it, and nothing is left beside
        expect([said, textOf(folder, program), folder.names()]).toStrictEqual([
            unplaced.code,
            'theirs\n',
            ['tart', 'vms'],
        ]);
    });

    test('a list of the runs that cannot be read is no proof that none runs, so nothing is fetched', async () => {
        // Given - a program gone, and a `ps` that fails
        const { folder, opening, runner } = await mac({ ps: { exits: 1, fails: 'ps: denied' } });
        taken(folder);

        // When - the hypervisor is opened
        const said = await code(owned(context, opening, release));

        // Then - it is refused before any fetch
        expect([said, programsOf(runner), folder.there(program)]).toStrictEqual([
            unplaced.code,
            ['/bin/ps'],
            false,
        ]);
    });

    test('with the whole folder of tart gone and its machines there, one that runs is still waited for', async () => {
        // Given - no folder of tart, and a run of it that holds a machine
        const at = { path: '' };
        const { folder, opening, runner, ...held } = await mac({ runs: () => `${at.path}\n` });
        at.path = held.at;
        rmSync(join(folder.root, 'tart'), { recursive: true });

        // When - the hypervisor is opened
        const said = await code(owned(context, opening, release));

        // Then - nothing is fetched
        expect([said, programsOf(runner), folder.names()]).toStrictEqual([
            tartHeld.code,
            ['/bin/ps'],
            ['vms'],
        ]);
    });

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
        const refused = await refusal(open(context));
        const told = await standing(opening, open).broken(context);
        sealed(folder);
        const after = await open(context);

        // Then - the list says a machine is waited for, the doctor too, and the same hypervisor goes on
        expect(unread(refused)).toBe(`${tartHeld.when}: ${tartHeld.repair}`);
        expect(told?.says).toContain('is missing, and waits for a machine to stop');
        expect(after).toBe(before);
    });

    test('while the first placing runs, the doctor is told to wait at once; one that fails could not be put in place', async () => {
        // Given - a Mac with no tart, whose fetch goes on until it is let go, then fails
        const started = Promise.withResolvers<undefined>();
        const over = Promise.withResolvers<undefined>();
        const curl: Program = {
            answers: async () => {
                started.resolve(undefined);
                await over.promise;
                return { errors: 'no network', exit: 6, output: '' };
            },
        };
        const { folder, opening } = await mac({ curl });
        rmSync(join(folder.root, 'tart'), { recursive: true });
        const open = opener(opening);
        const { broken, preparing } = standing(opening, open);

        // When - it is asked before, during and after the placing
        const before = await preparing(context);
        const opened = refusal(open(context));
        await started.promise;
        const during = await preparing(context);
        over.resolve(undefined);
        const refused = await opened;
        const after = await preparing(context);
        const told = await broken(context, refused);

        // Then - only the placing asks to wait, and its failure is said as one, with its own repair
        expect([before, during, after]).toStrictEqual([
            undefined,
            `${app} is still preparing Tart. Try again in a moment.`,
            undefined,
        ]);
        expect([told?.says, told?.repair]).toStrictEqual([
            'tart, the program that runs the machines, could not be put in place',
            unplaced.repair,
        ]);
    });

    test('a second who asks while the tart is placed again waits for it, though a program stands at its place', async () => {
        // Given - an open hypervisor whose program is gone, and a fetch that goes on until it is let go
        const started = Promise.withResolvers<undefined>();
        const over = Promise.withResolvers<undefined>();
        const read = Promise.withResolvers<undefined>();
        const looking = { second: false };
        const curl: Program = {
            answers: async () => {
                started.resolve(undefined);
                await over.promise;
                return { errors: 'no network', exit: 6, output: '' };
            },
        };
        const { folder, opening } = await mac({ curl });
        const open = opener({
            ...opening,
            installs: {
                installed: async () => {
                    const found = await opening.installs.installed();
                    if (looking.second) {
                        read.resolve(undefined);
                    }
                    return found;
                },
            },
        });
        await open(context);
        taken(folder);

        // When - one asks, a program comes to the place meanwhile, a second asks and reads it, then the fetch ends
        const first = code(open(context));
        await started.promise;
        sealed(folder);
        looking.second = true;
        const second = code(open(context));
        await read.promise;
        await Bun.sleep(0);
        over.resolve(undefined);

        // Then - the second had the answer of the placing, never the hypervisor of before it
        expect([await first, await second]).toStrictEqual([unplaced.code, unplaced.code]);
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

        // Then - one that failed is tried again when it is asked again
        await code(open(context));
        expect(programsOf(runner)).toHaveLength(4);
    });
});
