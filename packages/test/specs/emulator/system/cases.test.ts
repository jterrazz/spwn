import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { packageData } from '../../../case/own.ts';
import { mapTree, read } from '../../../double/src/case.ts';
import { settled } from '../../../double/src/settle.ts';
import { apart, unexercised, verify } from '../../../double/src/verify.ts';

const system = mapTree(packageData().files);

const setting =
    'description: set\nenv:\n    - HOME=$WORKDIR\nruns:\n    - command: config --global commit.gpgsign true\n      exit: 0\n';

const dpkg = ['dpkg-query --show --showformat=$', String.raw`{Version}\n <name>`].join('');

const scenarios = [
    'apt-get install -y -qq <name>',
    'brew list --cask',
    'caffeinate -i -t <seconds>',
    'caffeinate -i -w <process> -t <seconds>',
    'cat /proc/diskstats',
    'cat /proc/loadavg',
    'cat /proc/meminfo',
    'cat /proc/net/dev',
    'curl -fsS -o /dev/null --max-time 5 -- <url>',
    'date +%z',
    'date -u +%Y-%m-%dT%H:%M:%SZ',
    'defaults read /Library/Preferences/com.apple.loginwindow autoLoginUser',
    'df -Pk /System/Volumes/Data',
    'df -Pk /',
    dpkg,
    'du -skPx <path>',
    'getent passwd <name>',
    'gh api user --jq .login',
    'git -c core.hooksPath=/dev/null -c protocol.allow=never -c protocol.https.allow=always -c protocol.ssh.allow=always -C <copy> fetch --quiet --no-tags -- <address> HEAD',
    'git -c core.hooksPath=/dev/null -c protocol.allow=never -c protocol.https.allow=always -c protocol.ssh.allow=always clone --quiet --no-checkout --no-tags -- <address> <into>',
    'git config --file <path> <key> <value>',
    'git config --global --add <key> <value>',
    'git config --global --fixed-value --replace-all <key> <value> <pattern>',
    'git config --global --fixed-value --unset-all <key> <value>',
    'git config --global --get <key>',
    'git config --global --includes --list',
    'git config --global --list',
    'git config --global --unset-all <key>',
    'git init --quiet <folder>',
    'id -u',
    'ioreg -r -c IOBlockStorageDriver -k Statistics',
    'launchctl bootout <target>',
    'launchctl list',
    'lsof -nP -iTCP -sTCP:LISTEN <fields:-Fn|-Fnc>',
    'mkdir -p <path>',
    'nc -z -w 5 <host> <port>',
    'netstat -ib',
    'npm config get cache',
    'npm whoami --logs-max=0',
    'nproc',
    'pmset -g batt',
    'printenv HOME',
    'rm -f <path>',
    'ss -Hltn',
    'stat -c %U:%a <path>',
    'stat -c %a <path>',
    'sudo -n apt-get install -y -qq <name>',
    'sysctl -n hw.memsize hw.pagesize vm.page_free_count vm.page_speculative_count vm.page_pageable_external_count vm.page_purgeable_count',
    'sysctl -n hw.ncpu',
    'sysctl -n vm.loadavg',
    'systemctl is-active <unit>',
    'systemctl is-enabled <unit>',
    'tailscale funnel --bg --https <port> <target>',
    'tailscale funnel --https <port> off',
    'tailscale funnel status --json',
    'tailscale serve --bg --http <port> <target>',
    'tailscale serve --bg --https <port> <target>',
    'tailscale serve --http <port> off',
    'tailscale serve --https <port> off',
    'tailscale serve status --json',
    'tailscale status',
    'tart --version',
    'tart clone <from> <to>',
    'tart delete <name>',
    'tart exec <name> <command>',
    'tart ip <name> --resolver arp',
    'tart ip <name> --wait <seconds> --resolver arp',
    'tart ip <name> --wait <seconds>',
    'tart ip <name>',
    'tart list --format json',
    'tart list --quiet',
    'tart rename <from> <to>',
    'tart run --no-graphics --net-bridged <interface> <name>',
    'tart run --no-graphics <name>',
    'tart set <name> --random-mac',
    'tart stop --timeout <seconds> <name>',
    'tart stop <name>',
    'true',
    'uname -s',
];

describe('cases', () => {
    afterEach(settled);

    test('testEveryCaseIsAnsweredByItsModelOnEverySystem', () => {
        // Given - every case of the system
        const { findings } = verify(system);

        // Then - each double answers each of its cases exactly
        expect(findings).toStrictEqual([]);
    });

    test('testEveryClaimOfAModelIsRunByACase', () => {
        // Given - the scenarios the cases ran
        const { ran } = verify(system);

        // Then - none is left unproved
        expect(unexercised(ran)).toStrictEqual([]);
    });

    test('testAModelImportsNoOtherModel', () => {
        // Given - the system's doubles, in the package's source
        const at = join(import.meta.dir, '..', '..', '..', 'double', 'src');
        const written = Object.fromEntries(
            [...new Bun.Glob('**').scanSync({ cwd: at })].map((file) => [
                file,
                readFileSync(join(at, file), 'utf8'),
            ]),
        );
        const source = mapTree(written);
        const doubles = source.files.filter((path) => /^programs\/[^/]+\/program\.ts$/u.test(path));

        // Then - none imports another, and all 33 were read
        expect([apart(source), doubles.length]).toStrictEqual([[], 33]);
    });

    test('testATartCaseRunsWithItsOwnHomeForMachines', () => {
        // Given - a case of tart that does not point TART_HOME under its home
        const { findings } = verify(
            mapTree({
                'programs/tart/cases/version.spec.yaml':
                    'description: version\nenv:\n    - HOME=$WORKDIR\nruns:\n    - command: --version\n      exit: 0\n      stdout: |\n          2.42.0\n',
            }),
        );

        // Then - it is refused
        expect(findings).toStrictEqual([
            'programs/tart/cases/version.spec.yaml: env [HOME=$WORKDIR]: a case runs with its working directory as the home, `env: [HOME=$WORKDIR, TART_HOME=$WORKDIR/.tart]`, and nothing else',
        ]);
    });

    test('testACaseItsModelAnswersOtherwiseIsRefusedOnEachSystem', () => {
        // Given - cases git answers otherwise, or not at all
        const { findings } = verify(
            mapTree({
                'programs/git/cases/__fixtures__/signed/.gitconfig': '[commit]\n\tgpgsign = true\n',
                'programs/git/cases/absent.spec.yaml': setting.replace(
                    'commit.gpgsign true',
                    '--get commit.gpgsign',
                ),
                'programs/git/cases/refused.spec.yaml': setting.replace('exit: 0\n', 'exit: 1\n'),
                'programs/git/cases/signed.spec.yaml':
                    'description: signed\nfixture: ./__fixtures__/signed/\nenv:\n    - HOME=$WORKDIR\nruns:\n    - command: config --global --get commit.gpgsign\n      exit: 0\n      stdout: |\n          false\n',
            }),
        );

        // Then - each is refused on each system, in its words
        expect(findings).toStrictEqual([
            'programs/git/cases/absent.spec.yaml on macos, run 1 `config --global --get commit.gpgsign`: nobody has proven what `git config --global --get commit.gpgsign` answers on macos: add a case',
            'programs/git/cases/absent.spec.yaml on ubuntu-24.04, run 1 `config --global --get commit.gpgsign`: nobody has proven what `git config --global --get commit.gpgsign` answers on ubuntu-24.04: add a case',
            'programs/git/cases/refused.spec.yaml on macos, run 1 `config --global commit.gpgsign true`: exits 0, the case says 1',
            'programs/git/cases/refused.spec.yaml on ubuntu-24.04, run 1 `config --global commit.gpgsign true`: exits 0, the case says 1',
            'programs/git/cases/signed.spec.yaml on macos, run 1 `config --global --get commit.gpgsign`: prints "true\\n" on stdout, the case says "false\\n"',
            'programs/git/cases/signed.spec.yaml on ubuntu-24.04, run 1 `config --global --get commit.gpgsign`: prints "true\\n" on stdout, the case says "false\\n"',
        ]);
    });

    test('testACaseNoSystemCanRunOrOutsideItsHomeIsRefused', () => {
        // Given - a case of a program no system has, one with no home, and one whose ground is elsewhere
        const { findings } = verify(
            mapTree({
                'programs/git/cases/elsewhere.spec.yaml': setting.replace(
                    'env:\n',
                    'fixture: ../signed/\nenv:\n',
                ),
                'programs/git/cases/homeless.spec.yaml': setting.replace(
                    'env:\n    - HOME=$WORKDIR\n',
                    '',
                ),
                'programs/winget/cases/list.spec.yaml':
                    'description: winget\nenv:\n    - HOME=$WORKDIR\nruns:\n    - command: list\n      exit: 0\n',
            }),
        );

        // Then - each is refused
        expect(findings).toStrictEqual([
            'programs/git/cases/elsewhere.spec.yaml: fixture "../signed/": a ground is a folder under the `__fixtures__/` beside the case, written `./__fixtures__/<name>/`',
            'programs/git/cases/homeless.spec.yaml: env []: a case runs with its working directory as the home, `env: [HOME=$WORKDIR]`, and nothing else',
            'programs/winget/cases/list.spec.yaml: runs winget, which no system has: a case runs on a system that has its program and its kernel',
        ]);
    });

    test('testAClaimNoCaseRunsIsSaid', () => {
        // Given - one case of git alone
        const { ran } = verify(mapTree({ 'programs/git/cases/set.spec.yaml': setting }));

        // Then - every other scenario is said unproved
        expect(unexercised(ran)).toStrictEqual(
            scenarios.map(
                (scenario) => `a scenario nobody proved: \`${scenario}\`: add a case that runs it`,
            ),
        );
    });

    test('testAModelThatImportsAnotherIsRefused', () => {
        // Given - a double of git that imports the double of ssh
        const tree = mapTree({
            'programs/git/double.ts': "import '../ssh/double.ts';\n",
            'programs/ssh/double.ts': "import '../../program.ts';\n",
        });

        // Then - it is refused
        expect(apart(tree)).toStrictEqual([
            'programs/git/double.ts: imports packages/test/systems/programs/ssh: a double imports no other double; two programs meet in the state',
        ]);
    });

    test('a stream YAML reads as a number, a boolean or null is refused, with the quoting it asks for', () => {
        // Given - cases of true whose stdout is written 1.0, true, and ~
        const head =
            'description: plain\nenv:\n    - HOME=$WORKDIR\nruns:\n    - command: ""\n      exit: 0\n      stdout: ';
        const found = ['1.0', 'true', '~'].map(
            (written) =>
                verify(mapTree({ 'programs/true/cases/plain.spec.yaml': `${head}${written}\n` }))
                    .findings,
        );

        // Then - each is refused, never read otherwise than Go reads it
        expect(found).toStrictEqual([
            ["programs/true/cases/plain.spec.yaml: a stream reads as number: quote it, as '1'"],
            ["programs/true/cases/plain.spec.yaml: a stream reads as boolean: quote it, as 'true'"],
            ["programs/true/cases/plain.spec.yaml: a stream reads as null: quote it, as 'null'"],
        ]);
    });

    test('a block scalar holding a field name, and a comment after a stream, are read as Go reads them', () => {
        // Given - a stderr block whose line says stdout:, and a stdout followed by a comment
        const head =
            'description: plain\nenv:\n    - HOME=$WORKDIR\nruns:\n    - command: ""\n      exit: 0\n';
        const block = read(
            mapTree({
                'programs/true/cases/block.spec.yaml': `${head}      stderr: |\n          stdout: plain inside a block\n`,
            }),
        );
        const noted = read(
            mapTree({
                'programs/true/cases/noted.spec.yaml': `${head}      stdout: said # note\n`,
            }),
        );

        // Then - the block keeps its line, and the comment is dropped
        expect([
            block['programs/true/cases/block.spec.yaml']?.runs[0],
            noted['programs/true/cases/noted.spec.yaml']?.runs[0]?.stdout,
        ]).toStrictEqual([
            {
                command: '',
                exit: 0,
                stderr: 'stdout: plain inside a block\n',
                stdin: '',
                stdout: '',
            },
            'said',
        ]);
    });

    test('a case whose exit is no whole number, or whose stream is no scalar, is refused as Go refuses it', () => {
        // Given - a case exiting 1.5, and one whose stdout is a list
        const halved = verify(
            mapTree({
                'programs/true/cases/half.spec.yaml':
                    'description: half\nenv:\n    - HOME=$WORKDIR\nruns:\n    - command: ""\n      exit: 1.5\n',
            }),
        );
        const listed = verify(
            mapTree({
                'programs/true/cases/list.spec.yaml':
                    'description: list\nenv:\n    - HOME=$WORKDIR\nruns:\n    - command: ""\n      exit: 0\n      stdout: [a]\n',
            }),
        );

        // Then - neither is read
        expect([halved.findings, listed.findings]).toStrictEqual([
            ['programs/true/cases/half.spec.yaml: exit 1.5 is no whole number'],
            ['programs/true/cases/list.spec.yaml: a stream is a scalar, never a list or a mapping'],
        ]);
    });

    test('a case in emulated/ is the emulator`s alone and is read beside the shared ones', () => {
        // Given - a case of `true` in each folder, the one in emulated/ saying what a Mac of uid 502 answers of `id -u`
        const seeded =
            'description: seeded\nenv:\n    - HOME=$WORKDIR\nserve:\n    - given: { accounts: \'{"home":"/Users/x","uid":502,"users":[]}\' }\nruns:\n    - command: -u\n      exit: 0\n      stdout: |\n          502\n';
        const found = read(
            mapTree({
                'programs/id/cases/user.spec.yaml': setting,
                'programs/id/emulated/seeded.spec.yaml': seeded,
            }),
        );
        const run = verify(mapTree({ 'programs/id/emulated/seeded.spec.yaml': seeded }));

        // Then - both are cases, and the one in emulated/ passes where the shared folder's glob never reaches
        expect([Object.keys(found), run.findings]).toStrictEqual([
            ['programs/id/cases/user.spec.yaml', 'programs/id/emulated/seeded.spec.yaml'],
            [],
        ]);
    });

    test('a line that cites no amendment drops nothing, and a case with no run is refused', () => {
        // Given - a case named by a line that cites "the vision", and a case whose runs list is empty
        const old =
            'description: old\nenv:\n    - HOME=$WORKDIR\nruns:\n    - command: -u\n      exit: 0\n      stdout: |\n          999\n';
        const loose = mapTree({
            'dropped.txt': 'programs/id/cases/user.spec.yaml: dropped by the vision\n',
            'programs/id/cases/user.spec.yaml': old,
        });
        const bare = verify(
            mapTree({
                'programs/true/cases/none.spec.yaml':
                    'description: none\nenv:\n    - HOME=$WORKDIR\nruns: []\n',
            }),
        );

        // Then - the case is still read, and the empty one is a finding
        expect([Object.keys(read(loose)), bare.findings]).toStrictEqual([
            ['programs/id/cases/user.spec.yaml'],
            ['programs/true/cases/none.spec.yaml: a case has no run: it says nothing'],
        ]);
    });

    test('a case a line of dropped.txt names is no case of the emulator, and its rows no longer pend', () => {
        // Given - a case of the shared folder that a Mac contradicts, and the line that drops it by an amendment
        const old =
            'description: old\nenv:\n    - HOME=$WORKDIR\nruns:\n    - command: -u\n      exit: 0\n      stdout: |\n          999\n';
        const tree = mapTree({
            'dropped.txt': 'programs/id/cases/user.spec.yaml: dropped by amendment 42\n',
            'programs/id/cases/user.spec.yaml': old,
        });
        const kept = mapTree({ 'programs/id/cases/user.spec.yaml': old });

        // Then - the loader skips it, and without the line it is a case that the double contradicts
        expect([
            verify(tree).findings,
            verify(kept).findings.length > 0,
            Object.keys(read(tree)),
        ]).toStrictEqual([[], true, []]);
    });
});
