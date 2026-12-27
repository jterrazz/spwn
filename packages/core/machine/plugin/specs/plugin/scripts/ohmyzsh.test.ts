import { settled } from '@spwn/test/double';
import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    realpathSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const file = join(
    import.meta.dir,
    '../../../../../../../store/machines/plugins/ohmyzsh/scripts/install.sh',
);
const address = 'https://github.com/ohmyzsh/ohmyzsh.git';
const homes: string[] = [];

// value: a home with the git configuration given, and a git whose clone is the lines given, all else the real one.
function fixture(config: string, clone: string, shortened = (body: string) => body) {
    const made = mkdtempSync(join(tmpdir(), 'ohmyzsh-'));
    const home = realpathSync(made);
    homes.push(home);
    mkdirSync(join(home, 'bin'));
    mkdirSync(join(home, 'tmp'));
    writeFileSync(join(home, '.gitconfig'), config);
    const git = Bun.which('git', { PATH: '/usr/bin:/bin' }) ?? 'git';
    writeFileSync(
        join(home, 'bin/git'),
        `#!/bin/sh\ncase " $* " in\n*" clone "*)\n${clone.replaceAll('GIT ', `${git} `)}\n;;\n*) exec ${git} "$@" ;;\nesac\n`,
        { mode: 0o755 },
    );
    // value: the folder of a run is under the one the proof names: a Mac would make it in the folder of its account.
    writeFileSync(
        join(home, 'bin/mktemp'),
        '#!/bin/sh\n[ "$*" = -d ] || exit 9\nexec /usr/bin/mktemp -d "$TMPDIR/tmp.XXXXXX"\n',
        { mode: 0o755 },
    );
    const words = () => ['/bin/sh', '-c', shortened(readFileSync(file, 'utf8'))];
    const at = {
        cwd: home,
        env: {
            // value: the git of a Mac signs in by the keychain, which the proof has no part in.
            GIT_CONFIG_NOSYSTEM: '1',
            HOME: home,
            PATH: `${home}/bin:/usr/bin:/bin`,
            TMPDIR: join(home, 'tmp'),
        },
    };
    const run = (env: Readonly<Record<string, string>> = {}) => {
        const done = Bun.spawnSync(words(), { ...at, env: { ...at.env, ...env } });
        return { exit: done.exitCode, says: `${done.stdout.toString()}${done.stderr.toString()}` };
    };
    return {
        begin: () => Bun.spawn(words(), { ...at, stderr: 'ignore', stdout: 'ignore' }),
        home,
        run,
        seen: () => readFileSync(join(home, 'seen'), 'utf8').split('\n'),
    };
}

// value: whether a program still runs.
function runs(pid: number): boolean {
    try {
        return process.kill(pid, 0);
    } catch {
        return false;
    }
}

// value: what git itself makes of its configuration for the address of the clone.
const asks = `{
    echo "$*"
    GIT -C / config --get-urlmatch http.proxy ${address} || echo none
    GIT -C / config --get-urlmatch http.sslCAInfo ${address} || echo none
    GIT -C / config --type=bool --get-urlmatch http.sslVerify ${address} || echo none
    GIT -C / config --get-urlmatch http.lowSpeedTime ${address} || echo none
    GIT -C / ls-remote --get-url ${address}
    GIT -C / config --name-only --list
} > "$HOME/seen"`;

// invariant: a git that never ends holds no install for ever, and nothing of the person's configuration runs a program or
// changes a file of the clone, but what brings git to the address still does, and is never shown.
describe('ohmyzsh', () => {
    afterEach(settled);

    afterAll(() => {
        for (const home of homes.splice(0)) {
            rmSync(home, { force: true, recursive: true });
        }
    });

    test.each<[string, string, string[], string]>([
        [
            'a proxy for every address',
            '[http]\n\tproxy = http://all.example:3128\n',
            ['http://all.example:3128', 'none', 'none'],
            address,
        ],
        [
            'a proxy, a certificate and limits for one address',
            '[http]\n\tproxy = http://all.example:3128\n[http "https://github.com"]\n\tproxy = "http://one.example:3128"\n\tsslCAInfo = /one.pem\n\tlowSpeedTime = 0\n',
            ['http://one.example:3128', '/one.pem', 'none'],
            address,
        ],
        [
            'no proxy for this address alone, and a key with no value',
            '[http]\n\tproxy = http://all.example:3128\n\tsslVerify\n[http "https://github.com/"]\n\tproxy = ""\n',
            ['', 'none', 'true'],
            address,
        ],
        [
            'two addresses read instead, the longer match first',
            '[url "https://short.example/"]\n\tinsteadOf = https://github.com/\n[url "https://long.example/"]\n\tinsteadOf = gh:\n\tinsteadOf = https://github.com/ohmyzsh/\n',
            ['none', 'none', 'none'],
            'https://long.example/ohmyzsh.git',
        ],
    ])('its clone keeps %s, as git applies it', (_what, config, kept, url) => {
        // Given - the configuration, beside keys that name programs
        const { home, run, seen } = fixture(
            `${config}[core]\n\thooksPath = /hooks\n\tfsmonitor = /program\n\tsshCommand = /program\n[init]\n\ttemplateDir = /hooks\n[filter "x"]\n\tsmudge = /program\n`,
            asks,
        );

        // When - it is installed
        const { exit, says } = run();

        // Then - git makes the same of the address, under the limits of the script, and no other key reaches it
        const [words, ...made] = seen();
        expect([exit, says]).toStrictEqual([0, '']);
        expect(words).toBe(
            `-c http.lowSpeedLimit=1000 -c http.lowSpeedTime=60 clone --depth 1 ${address} ${home}/.oh-my-zsh`,
        );
        expect(made.slice(0, 5)).toStrictEqual([...kept, 'none', url]);
        expect(
            made.slice(5).filter((key) => key !== '' && !/^(?:http|url)\./u.test(key)),
        ).toStrictEqual([]);
        expect(readdirSync(join(home, 'tmp'))).toStrictEqual([]);
    });

    test('its clone follows the address read instead, with the real git', () => {
        // Given - a repository of this computer read instead of the one of GitHub
        const { home, run } = fixture('', 'exec GIT "$@"');
        const mirror = join(home, 'mirror/ohmyzsh.git');
        const git = (...words: readonly string[]) =>
            Bun.spawnSync(
                ['git', '-c', 'user.name=proof', '-c', 'user.email=proof@spwn.invalid', ...words],
                {
                    cwd: mirror,
                    env: { HOME: join(home, 'tmp'), PATH: '/usr/bin:/bin' },
                },
            ).exitCode;
        mkdirSync(mirror, { recursive: true });
        writeFileSync(join(mirror, 'oh-my-zsh.sh'), 'true\n');
        const made = [git('init', '-q'), git('add', '.'), git('commit', '-q', '-m', 'one')];
        writeFileSync(
            join(home, '.gitconfig'),
            `[url "file://${home}/mirror/"]\n\tinsteadOf = https://github.com/ohmyzsh/\n`,
        );

        // When - it is installed
        const { exit, says } = run();

        // Then - the files of that repository are there
        expect([made, exit, says]).toStrictEqual([[0, 0, 0], 0, '']);
        expect(existsSync(join(home, '.oh-my-zsh/oh-my-zsh.sh'))).toBe(true);
    });

    // invariant: an address read instead may hold a token, and git gives that address to a program of its own as a word.
    test.each([
        ['a name and a password', 'me:hidden@', 'username=me\npassword=hidden'],
        ['a token alone', 'hidden@', 'username=hidden\npassword='],
    ])('%s of the address read instead is a word of no command', (_what, sign, signed) => {
        // Given - the address, a helper told to forget the ones before it, and a git that notes every word it is given
        const { home, run } = fixture(
            `[url "https://${sign}mirror.example/"]\n\tinsteadOf = https://github.com/\n[credential]\n\thelper = ""\n`,
            `{ GIT ls-remote --get-url ${address}; printf 'protocol=https\\nhost=mirror.example\\n\\n' | GIT credential fill; ls -l "$TMPDIR"/*/credentials | cut -c1-10; } > "$HOME/seen"`,
        );
        const git = readFileSync(join(home, 'bin/git'), 'utf8');
        writeFileSync(
            join(home, 'bin/git'),
            git.replace('#!/bin/sh\n', '#!/bin/sh\necho "$*" >> "$HOME/words"\n'),
        );

        // When - it is installed
        const { exit, says } = run();

        // Then - git signs in by a file only the person reads, and the address and the words hold no token
        expect([exit, says]).toStrictEqual([0, '']);
        expect(readFileSync(join(home, 'seen'), 'utf8')).toBe(
            `https://mirror.example/ohmyzsh/ohmyzsh.git\nprotocol=https\nhost=mirror.example\n${signed}\n-rw-------\n`,
        );
        expect(readFileSync(join(home, 'words'), 'utf8')).not.toContain('hidden');
    });

    test.each([
        [
            'the ssh of the person',
            '[core]\n\tsshCommand = ssh -i /key\n[ssh]\n\tvariant = plink\n',
            {},
            'ssh -i /key\nplink',
        ],
        ['an ssh that asks nothing', '', {}, 'ssh -o BatchMode=yes\nnone'],
        [
            'the ssh of the environment',
            '[core]\n\tsshCommand = x\n',
            { GIT_SSH_COMMAND: 'y' },
            'y\nnone',
        ],
    ])('an address read by SSH is reached with %s', (_what, config, env, ssh) => {
        // Given - an SSH address read instead
        const { home, run } = fixture(
            `${config}[url "git@github.com:"]\n\tinsteadOf = https://github.com/\n`,
            `{ GIT ls-remote --get-url ${address}; echo "$GIT_SSH_COMMAND"; GIT config --get ssh.variant || echo none; } > "$HOME/seen"`,
        );

        // When - it is installed
        const { exit } = run(env);

        // Then - both reach the clone
        expect(exit).toBe(0);
        expect(readFileSync(join(home, 'seen'), 'utf8')).toBe(
            `git@github.com:ohmyzsh/ohmyzsh.git\n${ssh}\n`,
        );
    });

    test('a value keeps its line breaks, its quotes and its backslashes', () => {
        // Given - a helper of two lines
        const helper = String.raw`"!f() {\n echo \"a\\b\"; }; f"`;
        const { home, run } = fixture(
            `[credential]\n\thelper = ${helper}\n`,
            'GIT -C / config --get credential.helper > "$HOME/seen"',
        );

        // When - it is installed
        run();

        // Then - git reads the same helper
        expect(readFileSync(join(home, 'seen'), 'utf8')).toBe('!f() {\n echo "a\\b"; }; f\n');
    });

    test('a clone that fails says what to check, and never the proxy nor the address read instead', () => {
        // Given - a proxy and an address with a password, and a git that says them as it fails
        const { run } = fixture(
            '[http "https://github.com"]\n\tproxy = http://me:hidden@proxy.example:3128\n[url "https://me:hidden@mirror.example/"]\n\tinsteadOf = https://github.com/\n',
            'echo "fatal: unable to access https://me:hidden@mirror.example/ by proxy.example" >&2; exit 128',
        );

        // When - it is installed
        const { exit, says } = run();

        // Then - one sentence, with nothing of theirs
        expect([exit, says]).toStrictEqual([
            128,
            `ohmyzsh: git could not clone it from github.com. Nothing was installed. Run \`git ls-remote ${address}\` to see why: the network, or the proxy, certificates, insteadOf address or ssh of your git configuration. Then plan again\n`,
        ]);
    });

    test('a clone that lasts is stopped, and says so', () => {
        // Given - a git that never ends, and a script whose limit is one second
        const { run } = fixture('', 'exec sleep 60', (body) => body.replace('left=600', 'left=1'));

        // When - it is installed
        const { exit, says } = run();

        // Then - it ends, and says that nothing was installed
        expect([exit, says]).toStrictEqual([
            1,
            'ohmyzsh: its clone from github.com took more than 10 minutes and was stopped. Nothing was installed. Plan again when the network is faster\n',
        ]);
    });

    // invariant: a shell just forked still holds the trap of the one that forked it, and loses a TERM that comes then.
    test('a clone that ends at once ends the script, though its watch heeds no TERM', () => {
        // Given - a git that ends at once, and a watch that loses the signal, whose limit of two seconds stops the install
        const { run } = fixture('', ':', (body) =>
            body.replace('left=600', "trap '' TERM\n    left=2"),
        );

        // When - it is installed
        const { exit, says } = run();

        // Then - it is installed, that limit never reached
        expect([exit, says]).toStrictEqual([0, '']);
    });

    test.each(['SIGHUP', 'SIGINT', 'SIGTERM'] as const)(
        'a script stopped by %s ends its clone, and leaves nothing of its own',
        async (signal) => {
            // Given - a clone that never ends, told by its number once it runs
            const { begin, home } = fixture(
                '',
                'echo $$ > "$HOME/pid"; mv "$HOME/pid" "$HOME/seen"; exec sleep 60',
            );
            const script = begin();
            while (!existsSync(join(home, 'seen'))) {
                await Bun.sleep(5);
            }
            const clone = Number(readFileSync(join(home, 'seen'), 'utf8'));

            // When - the script is stopped
            script.kill(signal);
            const exit = await script.exited;
            for (let tries = 0; runs(clone) && tries < 200; tries += 1) {
                await Bun.sleep(5);
            }

            // Then - its clone ended with it, and its folder is gone
            const left = runs(clone);
            if (left) {
                process.kill(clone, 'SIGKILL');
            }
            expect([exit, left, readdirSync(join(home, 'tmp'))]).toStrictEqual([1, false, []]);
        },
    );

    test('what a killed script left goes at the next one, and nothing else', () => {
        // Given - a private folder whose script is gone, one whose script runs, and one without the name Spwn gives
        const { home, run } = fixture('', ':');
        const { pid } = Bun.spawnSync(['/bin/sh', '-c', ':']);
        for (const [folder, by] of [
            ['dead', pid],
            ['living', process.pid],
            ['person', undefined],
        ] as const) {
            mkdirSync(join(home, 'tmp', folder));
            writeFileSync(join(home, 'tmp', folder, 'credentials'), 'token');
            if (by !== undefined) {
                writeFileSync(join(home, 'tmp', folder, '.spwn-ohmyzsh'), `${by}\n`);
            }
        }

        // When - it is installed
        const { exit, says } = run();

        // Then - only the dead one is gone
        expect([exit, says, readdirSync(join(home, 'tmp')).toSorted()]).toStrictEqual([
            0,
            '',
            ['living', 'person'],
        ]);
    });
});
