import { mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { Program } from '../../../../../kernel/command/command.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { over } from '../../../composition.ts';
import { Copier } from '../../../internal/application/copy.ts';
import { bytesOf, copying, names, ownTree, spread, text } from '../__setup__/copying.ts';
import type { Copying } from '../__setup__/copying.ts';
import { Host } from '../__setup__/host.adapter.ts';

const context = background();

async function copied(c: Copying, source: string, destination: string, overwrite = false) {
    return await c.copier.copy(context, {
        destination,
        overwrite: overwrite ? 'true' : '',
        source,
    });
}

// value: the code of the failure a copy threw, `none` when it threw none.
async function refusal(act: () => Promise<unknown>): Promise<string> {
    try {
        await act();
    } catch (error) {
        return held(error)?.mode.code ?? `not a failure: ${String(error)}`;
    }
    return 'none';
}

function lay(root: string, name: string, data: string): void {
    mkdirSync(join(root, name, '..'), { recursive: true });
    writeFileSync(join(root, name), data, { mode: 0o600 });
}

function homeOf(c: Copying, name: string): string {
    return c.homes.get(name) ?? '';
}

describe('copy', () => {
    test('testACopyToAMachineNeverWritesOverAFileUnlessAsked', async () => {
        // Given - a machine whose home holds a folder Documents
        const c = await copying();
        mkdirSync(join(homeOf(c, 'build'), 'Documents'));
        const landed = join(homeOf(c, 'build'), 'Documents', 'report.pdf');

        // When - a file of the home goes there, by its path, then by a path of the project, over the one there
        const first = await copied(c, `${c.mac}/Documents/report.pdf`, 'build:~/Documents/');
        const firstHeld = text(landed);
        writeFileSync(landed, "the owner's own\n");
        const unasked = await refusal(
            async () => await copied(c, 'report.pdf', 'build:~/Documents/report.pdf'),
        );
        const kept = text(landed);
        await copied(c, 'report.pdf', 'build:Documents', true);

        // Then - it lands under its own name, is never written over unless asked, and is then replaced
        expect([first, firstHeld, unasked, kept, text(landed)]).toStrictEqual([
            {
                bytes: 11,
                destination: 'build:~/Documents/report.pdf',
                source: `${c.mac}/Documents/report.pdf`,
            },
            'the report\n',
            'machine.exists',
            "the owner's own\n",
            'the report\n',
        ]);
    });

    test('testACopyFromAMachineNeverWritesOverAFileUnlessAsked', async () => {
        // Given - a machine that holds a file past one read of the machine's
        const c = await copying();
        const big = spread(1024 * 1024 + 77);
        writeFileSync(join(homeOf(c, 'build'), 'big.bin'), big);

        // When - it comes to the home, over a file there unasked then asked, and goes to another machine
        const first = await copied(c, 'build:~/big.bin', `${c.mac}/Downloads`);
        const came = bytesOf(join(c.mac, 'Downloads/big.bin'));
        const unasked = await refusal(
            async () => await copied(c, 'build:~/big.bin', `${c.mac}/Documents/report.pdf`),
        );
        const kept = text(join(c.mac, 'Documents/report.pdf'));
        await copied(c, 'build:~/big.bin', `${c.mac}/Documents/report.pdf`, true);
        await copied(c, 'build:big.bin', 'lab:~/');
        const atLab = bytesOf(join(homeOf(c, 'lab'), 'big.bin'));

        // Then - byte for byte, kept unless asked, and between machines
        expect([first, came, unasked, kept, atLab]).toStrictEqual([
            {
                bytes: big.length,
                destination: `${c.mac}/Downloads/big.bin`,
                source: 'build:~/big.bin',
            },
            big,
            'machine.exists',
            'the report\n',
            big,
        ]);
    });

    test('testAFolderIsCopiedWholeAndNeverOverOneUnlessAsked', async () => {
        // Given - a folder of a project in the home
        const c = await copying();
        const site = join(homeOf(c, 'build'), 'site');

        // When - it goes to a machine, again unasked, then asked over a changed one, to another machine and back
        const first = await copied(c, `${c.mac}/Projects/site`, 'build:~/');
        const landed = [
            text(join(site, 'index.html')),
            bytesOf(join(site, 'assets/logo.bin')),
            names(site),
        ];
        const again = await refusal(
            async () => await copied(c, `${c.mac}/Projects/site`, 'build:~/'),
        );
        writeFileSync(join(site, 'kept.txt'), 'kept\n');
        writeFileSync(join(site, 'index.html'), 'changed\n');
        await copied(c, `${c.mac}/Projects/site`, 'build:~/', true);
        const replaced = [text(join(site, 'index.html')), names(site)];
        await copied(c, 'build:~/site', 'lab:~/');
        const between = bytesOf(join(homeOf(c, 'lab'), 'site/assets/logo.bin'));
        const back = await copied(c, 'lab:site', `${c.mac}/Downloads`);
        const home = [
            text(join(c.mac, 'Downloads/site/index.html')),
            bytesOf(join(c.mac, 'Downloads/site/assets/logo.bin')),
        ];
        const twice = await refusal(async () => await copied(c, 'lab:site', `${c.mac}/Downloads`));
        lay(c.mac, 'Backups/site/other.txt', 'other\n');
        const merged = await refusal(async () => await copied(c, 'lab:site', `${c.mac}/Backups`));
        symlinkSync('/etc', join(homeOf(c, 'lab'), 'site', 'etc'));
        const linked = await refusal(async () => await copied(c, 'lab:site', `${c.mac}/Documents`));
        const backups = names(join(c.mac, 'Backups/site'));
        const documents = names(join(c.mac, 'Documents'));

        // Then - whole, byte for byte, never over one unasked, replaced whole when asked, a link writing nothing
        expect({
            again,
            back: back.destination,
            between,
            first,
            home,
            landed,
            linked,
            merged,
            replaced,
            twice,
        }).toStrictEqual({
            again: 'machine.exists',
            back: `${c.mac}/Downloads/site`,
            between: spread(3000),
            first: { bytes: 3012, destination: 'build:~/site', source: `${c.mac}/Projects/site` },
            home: ['<p>site</p>\n', spread(3000)],
            landed: ['<p>site</p>\n', spread(3000), ['assets', 'empty', 'index.html']],
            linked: 'machine.bad-path',
            merged: 'machine.exists',
            replaced: ['<p>site</p>\n', ['assets', 'empty', 'index.html']],
            twice: 'machine.exists',
        });
        expect([backups, documents.includes('site')]).toStrictEqual([['other.txt'], false]);
    });

    test('testAnOverwriteReplacesWhatIsThereWhole', async () => {
        // Given - a machine and a home each holding a file where a folder comes and a folder where a file comes
        const c = await copying();
        const build = homeOf(c, 'build');
        for (const [name, content] of Object.entries({
            'box/report.pdf/inner/x': 'x\n',
            'box2/site': 'mine\n',
            note: 'note\n',
            'site/index.html': '<p>site</p>\n',
            'site/sub/a.txt': 'a\n',
        })) {
            lay(build, name, content);
        }
        lay(c.mac, 'Backups/site/other.txt', 'other\n');
        lay(c.mac, 'Inbox/note/x', 'x\n');
        lay(c.mac, 'Shelf/site', 'mine\n');
        const copies: readonly (readonly [string, string])[] = [
            ['build:~/site', `${c.mac}/Backups`],
            ['build:~/note', `${c.mac}/Inbox`],
            ['build:~/site', `${c.mac}/Shelf`],
            [`${c.mac}/Documents/report.pdf`, 'build:~/box/'],
            [`${c.mac}/Projects/site`, 'build:~/box2/'],
        ];

        // When - each copy is made unasked, then asked to overwrite
        const unasked = [];
        for (const [source, destination] of copies) {
            unasked.push(await refusal(async () => await copied(c, source, destination)));
        }
        const untouched = [
            names(join(c.mac, 'Backups/site')),
            names(join(c.mac, 'Inbox/note')),
            names(join(c.mac, 'Shelf')),
            text(join(build, 'box2/site')),
            text(join(build, 'box/report.pdf/inner/x')),
        ];
        const asked = [];
        for (const [source, destination] of copies) {
            asked.push(await refusal(async () => await copied(c, source, destination, true)));
        }

        // Then - unasked, nothing is touched; asked, what is there is replaced whole and nothing is left beside it
        expect({ asked, unasked, untouched }).toStrictEqual({
            asked: ['none', 'none', 'none', 'none', 'none'],
            unasked: Array.from({ length: 5 }, () => 'machine.exists'),
            untouched: [['other.txt'], ['x'], ['site'], 'mine\n', 'x\n'],
        });
        expect([
            names(join(c.mac, 'Backups')),
            names(join(c.mac, 'Backups/site')),
            names(join(c.mac, 'Inbox')),
            text(join(c.mac, 'Inbox/note')),
            names(join(c.mac, 'Shelf')),
            names(join(c.mac, 'Shelf/site')),
            text(join(build, 'box/report.pdf')),
            text(join(build, 'box2/site/index.html')),
            names(join(build, 'box2')),
        ]).toStrictEqual([
            ['site'],
            ['index.html', 'sub'],
            ['note'],
            'note\n',
            ['site'],
            ['index.html', 'sub'],
            'the report\n',
            '<p>site</p>\n',
            ['site'],
        ]);
    });

    test('a copy cut short at the trade leaves the folder there whole, and nothing beside it', async () => {
        // Given - a home whose trade of two names never happens, as a Mac that loses power at that step
        const c = await copying();
        lay(homeOf(c, 'build'), 'site/index.html', '<p>site</p>\n');
        lay(c.mac, 'Archive/site/other.txt', 'other\n');
        c.copier = new Copier({
            guests: c.guests,
            home: async () =>
                await Promise.resolve({
                    files: {
                        ...c.files,
                        exchange: async () => {
                            await Promise.reject(new Error('the Mac lost power'));
                        },
                    },
                    path: c.mac,
                }),
            machines: c.machines,
            project: '',
        });

        // When - a folder is copied over the one there, asked to overwrite
        const cut = await refusal(
            async () => await copied(c, 'build:~/site', `${c.mac}/Archive`, true),
        );

        // Then - the copy fails, and the folder there is whole with nothing beside it
        expect([
            cut === 'none',
            names(join(c.mac, 'Archive')),
            names(join(c.mac, 'Archive/site')),
        ]).toStrictEqual([false, ['site'], ['other.txt']]);
    });

    test('testACopyIsRefusedOutsideWhatItMayReach', async () => {
        // Given - a home that holds the program's own tree, and a machine's note
        const c = await copying();
        writeFileSync(join(homeOf(c, 'build'), 'note'), 'note\n');
        const refusals: readonly (readonly [string, string, string])[] = [
            [`${c.mac}/.ssh/config`, 'build:~/', 'machine.bad-path'],
            [`${c.mac}/.local/state/spwn-next/vault.json`, 'build:~/', 'machine.bad-path'],
            [`${c.mac}/.tart/vms/dev/config.json`, 'build:~/', 'machine.bad-path'],
            [`${c.mac}/library/x`, 'build:~/', 'machine.bad-path'],
            [`${c.mac}/Documents/keys/config`, 'build:~/', 'machine.bad-path'],
            [`${c.mac}/Documents`, 'build:~/', 'machine.bad-path'],
            [c.mac, 'build:~/', 'machine.bad-path'],
            ['/etc/passwd', 'build:~/', 'machine.bad-path'],
            ['../../etc/passwd', 'build:~/', 'machine.bad-path'],
            ['build:~/note', `${c.mac}/.zshrc`, 'machine.bad-path'],
            ['build:~/note', `${c.mac}/.config/spwn-next/preferences.json`, 'machine.bad-path'],
            ['build:~/note', `${c.mac}/Library/note`, 'machine.bad-path'],
            ['build:~', `${c.mac}/Downloads`, 'machine.bad-path'],
            [`${c.mac}/Documents/report.pdf`, `${c.mac}/Downloads/`, 'machine.bad-path'],
            [`${c.mac}/Documents/report.pdf`, 'off:~/', 'machine.not-running'],
            [`${c.mac}/Documents/report.pdf`, 'raw:~/', 'machine.unpinned'],
            [`${c.mac}/Documents/report.pdf`, 'ghost:~/', 'machine.no-machine'],
            ['build:~/none', `${c.mac}/Downloads/`, 'machine.bad-path'],
        ];

        // When - each copy is asked, with --overwrite
        const said: (readonly [string, string, string])[] = [];
        for (const [source, destination] of refusals) {
            said.push([
                source,
                destination,
                await refusal(async () => await copied(c, source, destination, true)),
            ]);
        }
        const tree = Object.keys(ownTree).map((name) => text(join(c.mac, name)));

        // Then - each is refused in its mode, the program's own tree as it was, nothing unpinned or stopped dialed
        expect(said).toStrictEqual([...refusals]);
        expect(tree).toStrictEqual(Object.values(ownTree));
        expect(c.dialed.filter((name) => name === 'raw' || name === 'off')).toStrictEqual([]);
    });

    test('an end of a copy is read as the oracle reads it: a machine named as no machine may be, or a path that climbs, is refused', async () => {
        // Given - ends that name a machine wrongly, a path of a machine that climbs out of its home, or reads as a URL
        const c = await copying();
        const ends = [
            'Dev:.',
            'This Mac:/etc/passwd',
            '-oProxyCommand=x:.',
            'build:../x',
            'build:a/../../x',
            'build:..',
            'build://x',
            'build:',
            'build:a\0b',
        ];

        // When - a file of the home is copied to each
        const said = [];
        for (const end of ends) {
            said.push(
                await refusal(async () => await copied(c, `${c.mac}/Documents/report.pdf`, end)),
            );
        }

        // Then - a bad name is a bad name, a climbing path a bad path, and no machine is dialed
        expect(said).toStrictEqual([
            'machine.bad-name',
            'machine.bad-name',
            'machine.bad-name',
            'machine.bad-path',
            'machine.bad-path',
            'machine.bad-path',
            'machine.bad-path',
            'machine.bad-path',
            'machine.bad-path',
        ]);
        expect(c.dialed).toStrictEqual([]);
    });

    test('a path of this Mac whose colon follows a slash is a path of this Mac, never a machine', async () => {
        // Given - a file of the home whose name holds a colon
        const c = await copying();
        writeFileSync(join(c.mac, 'Documents', 'a:b'), 'colon\n');

        // When - it is copied to a machine
        const done = await copied(c, `${c.mac}/Documents/a:b`, 'build:~/');

        // Then - it lands under its own name
        expect([done.destination, text(join(homeOf(c, 'build'), 'a:b'))]).toStrictEqual([
            'build:~/a:b',
            'colon\n',
        ]);
    });

    test('the scripts, run by a real shell, read each path of a machine from its home, a dash-led one never as an option', async () => {
        // Given - machines answered by the system's own sh, working in a folder other than the home, and a file of the
        // home and a folder of the machine whose names start with a dash
        const c = await copying('real');
        writeFileSync(join(c.mac, 'Documents', '-zz'), 'dash\n');
        mkdirSync(join(homeOf(c, 'build'), '-oo'));

        // When - the file goes into the folder and comes back alone; a folder of the home goes there, then both are
        // replaced by newer ones; then the machine's folder comes back whole
        await copied(c, `${c.mac}/Documents/-zz`, 'build:-oo');
        await copied(c, 'build:-oo/-zz', `${c.mac}/Downloads`);
        await copied(c, `${c.mac}/Projects/site`, 'build:-oo');
        writeFileSync(join(c.mac, 'Documents', '-zz'), 'newer\n');
        writeFileSync(join(c.mac, 'Projects/site/index.html'), '<p>newer</p>\n');
        await copied(c, `${c.mac}/Documents/-zz`, 'build:-oo', true);
        await copied(c, `${c.mac}/Projects/site`, 'build:-oo', true);
        await copied(c, 'build:-oo', `${c.mac}/Projects`);

        // Then - each landed under its own name, read from the machine's home, and nothing was left beside them
        expect([
            text(join(c.mac, 'Downloads/-zz')),
            names(join(homeOf(c, 'build'), '-oo')),
            text(join(c.mac, 'Projects/-oo/-zz')),
            text(join(c.mac, 'Projects/-oo/site/index.html')),
            bytesOf(join(c.mac, 'Projects/-oo/site/assets/logo.bin')),
        ]).toStrictEqual(['dash\n', ['-zz', 'site'], 'newer\n', '<p>newer</p>\n', spread(3000)]);
    });

    test('machines cp report.pdf Dev:. is refused by the name of the machine', async () => {
        // Given - the calls of a fleet whose way in is the copy's
        const c = await copying();
        const program = new Program({
            calls: over(new Host({ name: 'build', state: 'running' }), [], {
                guests: c.guests,
                home: async () =>
                    await Promise.resolve({ account: c.mac, files: c.files, path: c.mac }),
            }).reaching(`${c.mac}/Documents`).calls,
            name: 'spwn',
        });

        // When - the command is told with a machine named in capitals
        const told = await program.told(background(), ['machines', 'cp', 'report.pdf', 'Dev:.']);

        // Then - it is refused by the name, never read as a path of this Mac
        expect(told).toStrictEqual([2, '', 'machine.bad-name: Dev']);
    });

    test('each path a copy hands a machine is a parameter of a fixed script, never a word of it nor an option', async () => {
        // Given - a file of the home whose name starts with a dash, and a machine
        const c = await copying();
        writeFileSync(join(c.mac, 'Documents', '-zz'), 'dash\n');

        // When - it goes to the machine under a folder whose name starts with a dash, then comes back
        mkdirSync(join(homeOf(c, 'build'), '-oo'));
        await copied(c, `${c.mac}/Documents/-zz`, 'build:-oo');
        await copied(c, 'build:-oo/-zz', `${c.mac}/Downloads`);

        const scripts = c.shells
            .flatMap((shell) => shell.asked)
            .filter((words) => words[0] === 'sh');
        const fixed = scripts.every((words) => {
            const script = words[2] ?? '';
            return (
                words[1] === '-c' &&
                words[3] === 'sh' &&
                !script.includes('-zz') &&
                !script.includes('-oo')
            );
        });
        const landed = [
            text(join(homeOf(c, 'build'), '-oo/-zz')),
            text(join(c.mac, 'Downloads/-zz')),
        ];

        // Then - each script is `sh -c <script> sh <parameters>`, no name a word of it, the file under its own name
        expect([scripts.length > 0, fixed, landed]).toStrictEqual([
            true,
            true,
            ['dash\n', 'dash\n'],
        ]);
    });
});
