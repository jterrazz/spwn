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

const file = join(import.meta.dir, '../../../../../../store/plugins/ohmyzsh/scripts/install.sh');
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
        `#!/bin/sh\ncase " $* " in\n*" clone "*)\n${clone.replaceAll('GIT', git)}\n;;\n*) exec ${git} "$@" ;;\nesac\n`,
        { mode: 0o755 },
    );
    const run = (env: Readonly<Record<string, string>> = {}) => {
        const body = shortened(readFileSync(file, 'utf8'));
        const done = Bun.spawnSync(['/bin/sh', '-c', body], {
            cwd: home,
            env: {
                HOME: home,
                PATH: `${home}/bin:/usr/bin:/bin`,
                TMPDIR: join(home, 'tmp'),
                ...env,
            },
        });
        return { exit: done.exitCode, says: `${done.stdout.toString()}${done.stderr.toString()}` };
    };
    return { home, run, seen: () => readFileSync(join(home, 'seen'), 'utf8').split('\n') };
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
            `ohmyzsh: git could not clone it from github.com. Nothing was installed. Run \`git ls-remote ${address}\` to see why: the network, or the proxy, certificates or insteadOf address of your git configuration. Then plan again\n`,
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
});
