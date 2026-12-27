import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const hand = fileURLToPath(new URL('../__setup__/handed.ts', import.meta.url));
const scratch = mkdtempSync(join(tmpdir(), 'handed-'));
const copy = (channel: string): string =>
    `copy .artifacts/door/shipped/ from the Linux bench where make guest-programs CHANNEL=${channel} ran, at this commit\n`;

afterAll(() => {
    rmSync(scratch, { force: true, recursive: true });
});

function ran(cwd: string, command: readonly string[], ref = ''): { exit: number; said: string } {
    const run = Bun.spawnSync([...command], {
        cwd,
        env: { GITHUB_REF: ref, HOME: scratch, PATH: '/usr/bin:/bin' },
    });
    return { exit: run.exitCode ?? -1, said: `${run.stdout.toString()}${run.stderr.toString()}` };
}

function committed(clone: string): string {
    ran(clone, ['git', 'add', '-A']);
    const words = ['-c', 'user.name=proof', '-c', 'user.email=proof@example.invalid'];
    ran(clone, ['git', ...words, 'commit', '-q', '--no-gpg-sign', '-m', 'proof']);
    return ran(clone, ['git', 'rev-parse', 'HEAD']).said.trim();
}

// value: a Linux clone and a Mac's of one commit, with a program built on Linux, and how each hands and takes it.
function clones(name: string) {
    const [linux, mac] = [join(scratch, name, 'linux'), join(scratch, name, 'mac')];
    const held = '.artifacts/door/shipped/guest/release';
    const program = '.artifacts/guest-programs/linux-arm64/spwn';
    mkdirSync(join(linux, 'apps/desktop'), { recursive: true });
    writeFileSync(join(linux, '.gitignore'), '.artifacts\n');
    writeFileSync(join(linux, 'spwn.ts'), 'the command line\n');
    writeFileSync(join(linux, 'apps/desktop/version'), '0\n');
    ran(linux, ['git', 'init', '-q']);
    const commit = committed(linux);
    cpSync(linux, mac, { recursive: true });
    mkdirSync(join(linux, '.artifacts/guest-programs/linux-arm64'), { recursive: true });
    for (const part of ['', '.json', '.trim']) {
        writeFileSync(join(linux, `${program}${part}`), `the program${part}`);
    }
    const act = (clone: string, word: string, channel: string, ref?: string) =>
        ran(clone, [process.execPath, hand, word, held, channel, program], ref);
    return {
        carried: () => {
            cpSync(join(linux, held), join(mac, held), { recursive: true });
        },
        commit,
        held,
        lay: (channel = 'release', ref?: string) => act(linux, 'lay', channel, ref),
        linux,
        mac,
        program,
        take: (channel = 'release', ref?: string) => act(mac, 'take', channel, ref),
    };
}

describe('handed', () => {
    test('a Mac takes the program Linux built at its commit with what its check reads, the version of the desktop aside', () => {
        // Given - a program handed over, and a Mac whose desktop alone was given its version
        const c = clones('taken');
        const laid = c.lay('release', 'refs/tags/v1.2.3');
        c.carried();
        writeFileSync(join(c.mac, 'apps/desktop/version'), '1.2.3\n');

        // Then - the Mac holds the program, its metafile and its report
        expect([laid, c.take('release', 'refs/tags/v1.2.3')]).toStrictEqual([
            { exit: 0, said: '' },
            { exit: 0, said: '' },
        ]);
        expect(
            ['', '.json', '.trim'].map((part) =>
                readFileSync(join(c.mac, `${c.program}${part}`), 'utf8'),
            ),
        ).toStrictEqual(['the program', 'the program.json', 'the program.trim']);
    });

    test('a Mac refuses a program that is missing, of another channel, tag or commit, or not committed', () => {
        // Given - nothing handed over, then a program of a commit the Mac leaves
        const c = clones('refused');
        const missing = c.take();
        c.lay();
        c.carried();
        const [channel, tag] = [c.take('next'), c.take('release', 'refs/tags/v1.2.3')];
        writeFileSync(join(c.mac, 'spwn.ts'), 'another command line\n');
        const dirty = c.take();
        const later = committed(c.mac);
        const commit = c.take();

        // Then - each is refused, with what it was built from and what the clone is at
        const from = (mine: string, word = 'release') => ({
            exit: 1,
            said: `refused: the guest's program in ${c.held} was built from ${c.commit} release dev, and this clone is at ${mine}: ${copy(word)}`,
        });
        expect(missing).toStrictEqual({
            exit: 1,
            said: `refused: ${c.held} holds no guest's program for Linux: ${copy('release')}`,
        });
        expect([channel, tag, dirty, commit]).toStrictEqual([
            from(`${c.commit} next dev`, 'next'),
            from(`${c.commit} release v1.2.3`),
            from('uncommitted release dev'),
            from(`${later} release dev`),
        ]);
    });

    test('a program built from changes no commit holds is taken by no Mac, those of the Mac itself included', () => {
        // Given - the same uncommitted change on both sides
        const c = clones('uncommitted');
        writeFileSync(join(c.linux, 'new.ts'), 'a file no commit holds\n');
        writeFileSync(join(c.mac, 'new.ts'), 'a file no commit holds\n');
        c.lay();
        c.carried();

        // Then - it is refused though both say the same
        expect(c.take()).toStrictEqual({
            exit: 1,
            said: `refused: the guest's program in ${c.held} was built from uncommitted release dev, and this clone is at uncommitted release dev: ${copy('release')}`,
        });
    });

    test.each(['', '.json', '.trim'])(
        'a Mac refuses a hand-over whose spwn%s is no longer what Linux left',
        (part) => {
            // Given - one file of the three changed on the way
            const c = clones(`changed${part}`);
            c.lay();
            c.carried();
            writeFileSync(join(c.mac, c.held, `spwn${part}`), 'something else');

            // Then - none of it is taken
            expect(c.take()).toStrictEqual({
                exit: 1,
                said: `refused: ${c.held} is not what the Linux bench left there: ${copy('release')}`,
            });
        },
    );
});
