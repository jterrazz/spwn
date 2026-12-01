import { describe, expect, test } from 'bun:test';

import { apart, dirTree, mapTree, read, same, unexercised, verify } from './__setup__/case.ts';
import { account, asRoot, enabled, inactive, keyed, machineUser } from './__setup__/program.ts';
import type { Answer, Model } from './__setup__/program.ts';
import { all, grounds, macOS, ubuntu } from './__setup__/systems.ts';
import type { Machine, System } from './__setup__/systems.ts';

const kit = dirTree(import.meta.dir);

function words(run: string): string[] {
    return run.split(/\s+/u).filter((word) => word !== '');
}

function refusal(act: () => unknown): string {
    try {
        act();
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
    return 'answered';
}

function unproven(argv: string, system: string): string {
    return `nobody has proven what \`${argv}\` answers on ${system}: add a case`;
}

function booted(system: System, ground: Readonly<Record<string, string>> = {}): Machine {
    return system.boot(ground);
}

function ground(name: string): Readonly<Record<string, string>> {
    const found = grounds()[name];
    if (found === undefined) {
        throw new Error(`no ground ${name}`);
    }
    return found;
}

const printed =
    '[\n  {\n    "Running" : false,\n    "Accessed" : "2026-11-30T00:12:28Z",\n    "Disk" : 0,\n    "State" : "stopped",\n    "Size" : 0,\n    "Source" : "local",\n    "Name" : "alpha"\n  },\n  {\n    "Size" : 0,\n    "Disk" : 0,\n    "State" : "running",\n    "Name" : "zeta",\n    "Running" : true,\n    "Source" : "local",\n    "Accessed" : "2026-11-30T00:12:28Z"\n  }\n]\n';

const setting =
    'description: set\nenv:\n    - HOME=$WORKDIR\nruns:\n    - command: config --global commit.gpgsign true\n      exit: 0\n';

function chime(): Model {
    return {
        claims: [
            {
                answer: (state, said) => {
                    const next = state.clone();
                    const at = `${state.home}/.chimed`;
                    next.files[at] = `${next.files[at] ?? ''}${said.word ?? ''}\n`;
                    return [
                        { exit: 0, stderr: '', stdout: next.files[at] ?? '', unproven: false },
                        next,
                    ];
                },
                shape: '<word>',
            },
        ],
        program: 'chime',
    };
}

function quiet(answer: Answer): Pick<Answer, 'exit' | 'stderr' | 'stdout'> {
    return { exit: answer.exit, stderr: answer.stderr, stdout: answer.stdout };
}

describe('systems', () => {
    test('TestEveryCaseIsAnsweredByItsModelOnEverySystem', () => {
        expect(verify(kit).findings).toEqual([]);
    });

    test('TestEveryClaimOfAModelIsRunByACase', () => {
        expect(unexercised(verify(kit).ran)).toEqual([]);
    });

    test('TestAModelImportsNoOtherModel', () => {
        expect(apart(kit)).toEqual([]);
    });

    test('TestARunNoClaimCoversIsAnErrorThatNamesIt', () => {
        const machine = booted(ubuntu());
        for (const argv of [
            'git frobnicate',
            'git config --list',
            'git config --global --list',
            'git config --global --get commit.gpgsign',
            'git config --global --unset-all user.email',
            'git config --global --add sectionless true',
            'apt-get install -y git',
            'getent passwd admin',
            'stat -c %U:%a /home/admin',
        ]) {
            expect(refusal(() => machine.run(words(argv)))).toBe(unproven(argv, 'ubuntu-24.04'));
        }
    });

    test('TestTartAnswersNothingThatNeedsARunningMachine', () => {
        const machine = booted(macOS(), ground('tart/one'));
        for (const argv of [
            'tart run --no-graphics zeta',
            'tart run --no-graphics --net-bridged=en0 zeta',
            'tart clone ghcr.io/cirruslabs/ubuntu:24.04 dev',
            'tart delete ghcr.io/cirruslabs/ubuntu:24.04',
            'tart clone zeta zeta',
            'tart rename nope zeta',
            'tart exec zeta uname -a',
        ]) {
            expect(refusal(() => machine.run(words(argv)))).toBe(unproven(argv, 'macos'));
        }
    });

    test('TestAHeldMachineAnswersNoBootNoUntimedStopAndIsHeldOnce', () => {
        const machine = booted(macOS(), ground('tart/one'));
        machine.serve('tart', 'held', { MACHINE: 'zeta' });
        for (const argv of ['tart run --no-graphics zeta', 'tart stop zeta']) {
            expect(refusal(() => machine.run(words(argv)))).toBe(unproven(argv, 'macos'));
        }
        for (const name of ['zeta', 'nope']) {
            expect(refusal(() => machine.serve('tart', 'held', { MACHINE: name }))).toBe(
                `nobody has proven what tart held map[MACHINE:${name}] leaves on macos: add a case`,
            );
        }
        expect(refusal(() => machine.serve('tart', 'booted', {}))).toBe(
            'no model of tart starts a process called booted',
        );
    });

    test('TestTheRealJSONListReadInOrderIsTheCaseAndAnotherOrderIsNot', () => {
        const said = read(kit)['programs/tart/cases/held-list.spec.yaml']?.runs[1]?.stdout ?? '';
        expect(same(said, keyed(printed))).toBe(true);
        expect(same(said, printed)).toBe(false);
        expect(keyed(keyed(printed))).toBe(keyed(printed));
        const { findings } = verify(
            mapTree({
                'programs/tart/cases/list.spec.yaml':
                    'description: list\nenv:\n    - HOME=$WORKDIR\n    - TART_HOME=$WORKDIR/.tart\nruns:\n    - command: list --format json\n      exit: 0\n      stdout: |\n          [\n            {\n              "Name" : "zeta",\n              "Accessed" : "{{iso8601}}"\n            }\n          ]\n',
            }),
        );
        expect(findings).toHaveLength(1);
        expect(findings[0]).toContain(
            'list.spec.yaml on macos, run 1 `list --format json`: prints',
        );
    });

    test('TestAMomentStandsForOneTimeToTheSecond', () => {
        for (const [shown, want] of [
            ['"at" : "2026-11-30T00:12:28Z"\n', true],
            ['"at" : "2026-11-30 00:12:28"\n', false],
            ['"at" : "2026-11-30T00:12:28Z"', false],
            ['"at" : "yesterday"\n', false],
        ] as const) {
            expect(same('"at" : "{{iso8601}}"\n', shown)).toBe(want);
        }
    });

    test('TestAMacThatLogsNoUserInIsUnproven', () => {
        const mac = macOS();
        mac.ground.loginUser = '';
        const argv = 'defaults read /Library/Preferences/com.apple.loginwindow autoLoginUser';
        expect(refusal(() => booted(mac).run(words(argv)))).toBe(unproven(argv, 'macos'));
    });

    test('TestTartIsAProgramOfTheMacAlone', () => {
        expect(refusal(() => booted(ubuntu()).run(words('tart --version')))).toBe(
            'ubuntu-24.04 has no tart: a step runs a program the system has',
        );
    });

    test('TestAFolderOfMachinesNoCaseLaidIsUnknown', () => {
        const machine = booted(macOS(), { '.tart/vms/zeta/disk.img': '' });
        expect(refusal(() => machine.run(words('tart list --quiet')))).toBe(
            unproven('tart list --quiet', 'macos'),
        );
    });

    test('TestACloneDrawsItsOwnAddressAndIdentifier', () => {
        const machine = booted(macOS(), ground('tart/two'));
        machine.run(words('tart clone alpha beta'));
        machine.run(words('tart clone alpha gamma'));
        const held = new Map<string, string>();
        const source = machine.state.files['/Users/admin/.tart/vms/alpha/config.json'] ?? '';
        for (const name of ['alpha', 'beta', 'gamma']) {
            const config = machine.state.files[`/Users/admin/.tart/vms/${name}/config.json`] ?? '';
            for (const key of ['"macAddress"', '"machineIdentifier"']) {
                const at = config.indexOf(key);
                expect(at).toBeGreaterThanOrEqual(0);
                const line = config.slice(at).split('\n')[0] ?? '';
                expect(held.get(line)).toBeUndefined();
                held.set(line, name);
            }
            expect(config.split('\n')).toHaveLength(source.split('\n').length);
        }
    });

    test('TestATartCaseRunsWithItsOwnHomeForMachines', () => {
        const { findings } = verify(
            mapTree({
                'programs/tart/cases/version.spec.yaml':
                    'description: version\nenv:\n    - HOME=$WORKDIR\nruns:\n    - command: --version\n      exit: 0\n      stdout: |\n          2.42.0\n',
            }),
        );
        expect(findings).toEqual([
            'programs/tart/cases/version.spec.yaml: env [HOME=$WORKDIR]: a case runs with its working directory as the home, `env: [HOME=$WORKDIR, TART_HOME=$WORKDIR/.tart]`, and nothing else',
        ]);
    });

    test('TestDuSizesAFolderFromWhereTheRunStartsAndSaysWhatItCouldNotRead', () => {
        const laid = { 'cache/a': 'x'.repeat(5000), 'cache/kept/b': 'y' };
        for (const c of [
            {
                cut: "du: cannot read directory 'cache/kept': Permission denied\n",
                gone: "du: cannot access 'none': No such file or directory\n",
                make: ubuntu,
                partial: '16\tcache\n',
                sized: '20\tcache\n',
            },
            {
                cut: 'du: cache/kept: Permission denied\n',
                gone: 'du: none: No such file or directory\n',
                make: macOS,
                partial: '8\tcache\n',
                sized: '12\tcache\n',
            },
        ]) {
            const machine = booted(c.make(), laid);
            expect(quiet(machine.run(words('du -skPx cache')))).toEqual({
                exit: 0,
                stderr: '',
                stdout: c.sized,
            });
            expect(quiet(machine.run(words('du -skPx none')))).toEqual({
                exit: 1,
                stderr: c.gone,
                stdout: '',
            });
            const elsewhere = c.make();
            elsewhere.ground.workdir = '/';
            expect(booted(elsewhere, laid).run(words('du -skPx cache')).exit).toBe(1);
            expect(
                booted(elsewhere, laid).run(words(`du -skPx ${elsewhere.ground.home}/cache`)).exit,
            ).toBe(0);
            const shut = c.make();
            shut.ground.modes = { [`${shut.ground.home}/cache/kept`]: 0 };
            expect(quiet(booted(shut, laid).run(words('du -skPx cache')))).toEqual({
                exit: 1,
                stderr: c.cut,
                stdout: c.partial,
            });
        }
    });

    test('TestAProgramTheSystemDoesNotHaveIsAnError', () => {
        const bare = ubuntu();
        bare.capabilities = [];
        expect(
            refusal(() => booted(bare).run(words('git config --global --get commit.gpgsign'))),
        ).toBe('ubuntu-24.04 has no git: a step runs a program the system has');
    });

    test('TestAPathNoOwnerIsNamedForIsTheMachineUsersAndANamedOneIsItsAccounts', () => {
        const { state } = booted(ubuntu(), { laid: '' });
        expect(state.owner('/home/admin/laid')).toEqual(machineUser);
        expect(machineUser.account()).toEqual(['', false]);
        expect(state.owner('/etc/passwd')).toEqual(account('root'));
        const argv = 'stat -c %U:%a laid';
        expect(refusal(() => booted(ubuntu(), { laid: '' }).run(words(argv)))).toBe(
            unproven(argv, 'ubuntu-24.04'),
        );
    });

    test('TestAServiceInAStateNoCaseHasSaidIsUnproven', () => {
        const system = ubuntu();
        system.ground.services = { cron: { activity: inactive, startup: enabled } };
        const argv = 'systemctl is-active cron';
        expect(refusal(() => booted(system).run(words(argv)))).toBe(unproven(argv, 'ubuntu-24.04'));
        expect(booted(system).observe().systemctl).toEqual(['cron inactive enabled']);
    });

    test('TestATailnetThatServesAPortIsUnprovenAndReadByItsPortAndTarget', () => {
        const mac = macOS();
        mac.ground.shares = { 443: { funnel: false, plain: false, port: 5173 } };
        const argv = 'tailscale serve status --json';
        expect(refusal(() => booted(mac).run(words(argv)))).toBe(unproven(argv, 'macos'));
        expect(booted(mac).observe().tailscale).toEqual(['443 http://127.0.0.1:5173']);
    });

    test('TestACheckNoCaseCanSayIsUnproven', () => {
        const system = ubuntu();
        system.ground.listening = [
            { address: '127.0.0.1', http: 200, port: 50_080 },
            { address: '0.0.0.0', http: 0, port: 50_432 },
            { address: '127.0.0.1', http: 0, port: 57_000 },
            { address: '::1', http: 0, port: 50_433 },
        ];
        for (const argv of [
            'curl -fsS -o /dev/null --max-time 5 -- http://127.0.0.1:50081/health',
            'curl -fsS -o /dev/null --max-time 5 -- http://127.0.0.1:50432/health',
            'curl -fsS -o /dev/null --max-time 5 -- https://127.0.0.1:50080/health',
            'curl -fsS -o /dev/null --max-time 5 -- http://web.example:50080/health',
            'nc -z -w 5 127.0.0.1 50081',
            'nc -z -w 5 127.0.0.1 50433',
            'nc -z -w 5 127.0.0.1 57000',
            'nc -z -w 5 web.example 50432',
        ]) {
            expect(refusal(() => booted(system).run(words(argv)))).toBe(
                unproven(argv, 'ubuntu-24.04'),
            );
        }
        expect(booted(system).run(words('nc -z -w 5 127.0.0.1 50432')).exit).toBe(0);
    });

    test('TestASignedInNodeServesAPortOnceAndTakesItBackByTheVerbItWasServedBy', () => {
        const machine = booted(ubuntu());
        machine.serve('tailscale', 'signed-in', { NAME: 'box.tail0.ts.net' });
        expect(
            machine.run(words('tailscale funnel --bg --https 443 http://127.0.0.1:8080')).exit,
        ).toBe(0);
        expect(machine.observe().tailscale).toEqual(['443 http://127.0.0.1:8080 funnel']);
        for (const argv of [
            'tailscale serve --bg --https 443 http://127.0.0.1:9090',
            'tailscale serve --https 443 off',
            'tailscale funnel --bg --https 3000 http://127.0.0.1:3000',
            'tailscale serve --bg --https 3000 http://10.0.0.2:3000',
        ]) {
            expect(refusal(() => machine.run(words(argv)))).toBe(unproven(argv, 'ubuntu-24.04'));
        }
        expect(
            refusal(() => machine.serve('tailscale', 'signed-in', { NAME: 'other.tail0.ts.net' })),
        ).not.toBe('answered');
    });

    test('TestARunAsRootIsAnsweredOnlyByAClaimAsRootAndNamedBehindSudo', () => {
        const machine = booted(ubuntu());
        expect(quiet(machine.run(words('sudo -n apt-get install -y -qq tailscale')))).toEqual({
            exit: 0,
            stderr: '',
            stdout: '',
        });
        expect(machine.ran).toEqual(['sudo -n apt-get install -y -qq <name>']);
        for (const argv of [
            'sudo -n apt-get install -y -qq git',
            'sudo -n apt-get install -y -qq hello',
            'sudo apt-get install -y -qq git',
            'sudo -n',
        ]) {
            expect(refusal(() => machine.run(words(argv)))).toBe(unproven(argv, 'ubuntu-24.04'));
        }
        expect(machine.run(words('apt-get install -y -qq git')).exit).toBe(100);
        expect(refusal(() => booted(macOS()).run(words('sudo -n brew list --cask')))).toBe(
            'macos has no sudo: a step runs a program the system has',
        );
        expect(asRoot).toBe(1);
    });

    test('TestAProgramAProofMakesUpIsAnsweredByItsModelFromTheStateItsRunsLeave', () => {
        for (const system of all()) {
            const machine = system.with(chime()).boot({});
            machine.run(words('chime ding'));
            expect(machine.run(words('chime dong')).stdout).toBe('ding\ndong\n');
            expect(machine.ran).toEqual(['chime <word>', 'chime <word>']);
            expect(refusal(() => booted(system).run(words('chime ding')))).not.toBe('answered');
        }
    });

    test('TestAProgramAProofMakesUpNeverStandsForOneModelledHere', () => {
        const git: Model = {
            claims: [
                {
                    answer: (state) => [
                        { exit: 0, stderr: '', stdout: 'made up\n', unproven: false },
                        state,
                    ],
                    shape: '<word>',
                },
            ],
            program: 'git',
        };
        expect(refusal(() => ubuntu().with(git).boot({}).run(words('git status')))).toBe(
            '`git` is modelled by specs/systems: a proof models only a program it makes up',
        );
    });

    test('TestACaseItsModelAnswersOtherwiseIsRefusedOnEachSystem', () => {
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
        expect(findings).toEqual([
            'programs/git/cases/absent.spec.yaml on macos, run 1 `config --global --get commit.gpgsign`: nobody has proven what `git config --global --get commit.gpgsign` answers on macos: add a case',
            'programs/git/cases/absent.spec.yaml on ubuntu-24.04, run 1 `config --global --get commit.gpgsign`: nobody has proven what `git config --global --get commit.gpgsign` answers on ubuntu-24.04: add a case',
            'programs/git/cases/refused.spec.yaml on macos, run 1 `config --global commit.gpgsign true`: exits 0, the case says 1',
            'programs/git/cases/refused.spec.yaml on ubuntu-24.04, run 1 `config --global commit.gpgsign true`: exits 0, the case says 1',
            'programs/git/cases/signed.spec.yaml on macos, run 1 `config --global --get commit.gpgsign`: prints "true\\n" on stdout, the case says "false\\n"',
            'programs/git/cases/signed.spec.yaml on ubuntu-24.04, run 1 `config --global --get commit.gpgsign`: prints "true\\n" on stdout, the case says "false\\n"',
        ]);
    });

    test('TestACaseNoSystemCanRunOrOutsideItsHomeIsRefused', () => {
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
        expect(findings).toEqual([
            'programs/git/cases/elsewhere.spec.yaml: fixture "../signed/": a ground is a folder under the `__fixtures__/` beside the case, written `./__fixtures__/<name>/`',
            'programs/git/cases/homeless.spec.yaml: env []: a case runs with its working directory as the home, `env: [HOME=$WORKDIR]`, and nothing else',
            'programs/winget/cases/list.spec.yaml: runs winget, which no system has: a case runs on a system that has its program and its kernel',
        ]);
    });

    test('TestAClaimNoCaseRunsIsSaid', () => {
        const { ran } = verify(mapTree({ 'programs/git/cases/set.spec.yaml': setting }));
        expect(unexercised(ran)).toEqual(
            [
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
                'dpkg-query --show --showformat=${Version}\\n <name>',
                'du -skPx <path>',
                'getent passwd <name>',
                'gh api user --jq .login',
                'git -c core.hooksPath=/dev/null -c protocol.allow=never -c protocol.https.allow=always -c protocol.ssh.allow=always -C <copy> fetch --quiet --no-tags -- <address> HEAD',
                'git -c core.hooksPath=/dev/null -c protocol.allow=never -c protocol.https.allow=always -c protocol.ssh.allow=always clone --quiet --no-checkout --no-tags -- <address> <into>',
                'git config --file <path> <key> <value>',
                'git config --global --add <key> <value>',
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
                'lsof -nP -iTCP -sTCP:LISTEN -Fn',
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
            ].map((claim) => `a claim nobody proved: \`${claim}\`: add a case that runs it`),
        );
    });

    test('TestAModelThatImportsAnotherIsRefused', () => {
        expect(
            apart(
                mapTree({
                    '__setup__/programs/git/model.ts': "import '../ssh/model.ts';\n",
                    '__setup__/programs/ssh/model.ts': "import '../../program.ts';\n",
                }),
            ),
        ).toEqual([
            '__setup__/programs/git/model.ts: imports specs/systems/programs/ssh: a model imports no other model; two programs meet in the state',
        ]);
    });
});
