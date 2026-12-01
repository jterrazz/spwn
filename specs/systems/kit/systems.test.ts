import { describe, expect, test } from 'bun:test';

import { dirTree, mapTree, read } from '../__setup__/case.ts';
import { grounds, macOS, ubuntu } from '../__setup__/kit.ts';
import { account, keyed, machineUser } from '../__setup__/program.ts';
import type { Answer, Model } from '../__setup__/program.ts';
import { refusal, unproven, words } from '../__setup__/proof.ts';
import { kitFolder } from '../__setup__/systems.ts';
import { same, verify } from '../__setup__/verify.ts';

const kit = dirTree(kitFolder);

function ground(name: string): Readonly<Record<string, string>> {
    return grounds()[name] ?? {};
}

const printed =
    '[\n  {\n    "Running" : false,\n    "Accessed" : "2026-11-30T00:12:28Z",\n    "Disk" : 0,\n    "State" : "stopped",\n    "Size" : 0,\n    "Source" : "local",\n    "Name" : "alpha"\n  },\n  {\n    "Size" : 0,\n    "Disk" : 0,\n    "State" : "running",\n    "Name" : "zeta",\n    "Running" : true,\n    "Source" : "local",\n    "Accessed" : "2026-11-30T00:12:28Z"\n  }\n]\n';

function streams(answer: Answer): Pick<Answer, 'exit' | 'stderr' | 'stdout'> {
    return { exit: answer.exit, stderr: answer.stderr, stdout: answer.stdout };
}

const chime: Model = {
    claims: [
        {
            answer: (state, given) => {
                const next = state.clone();
                const at = `${state.home}/.chimed`;
                next.files[at] = `${next.files[at] ?? ''}${given.word ?? ''}\n`;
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

describe('systems', () => {
    test('TestARunNoClaimCoversIsAnErrorThatNamesIt', () => {
        // Given - a fresh Ubuntu and runs of programs it has, in shapes no claim covers
        const machine = ubuntu().boot({});
        const runs = [
            'git frobnicate',
            'git config --list',
            'git config --global --list',
            'git config --global --get commit.gpgsign',
            'git config --global --unset-all user.email',
            'git config --global --add sectionless true',
            'apt-get install -y git',
            'getent passwd admin',
            'stat -c %U:%a /home/admin',
        ];

        // Then - each is refused, in the words it was run with
        expect(runs.map((argv) => refusal(() => machine.run(words(argv))))).toStrictEqual(
            runs.map((argv) => unproven(argv, 'ubuntu-24.04')),
        );
    });

    test('TestTartAnswersNothingThatNeedsARunningMachine', () => {
        // Given - a Mac holding one stopped machine
        const machine = macOS().boot(ground('tart/one'));
        const runs = [
            'tart run --no-graphics zeta',
            'tart run --no-graphics --net-bridged=en0 zeta',
            'tart clone ghcr.io/cirruslabs/ubuntu:24.04 dev',
            'tart delete ghcr.io/cirruslabs/ubuntu:24.04',
            'tart clone zeta zeta',
            'tart rename nope zeta',
            'tart exec zeta uname -a',
        ];

        // Then - nothing that needs a booted machine or an image of a registry is answered
        expect(runs.map((argv) => refusal(() => machine.run(words(argv))))).toStrictEqual(
            runs.map((argv) => unproven(argv, 'macos')),
        );
    });

    test('TestAHeldMachineAnswersNoBootNoUntimedStopAndIsHeldOnce', () => {
        // Given - a Mac whose one machine a process holds
        const machine = macOS().boot(ground('tart/one'));
        machine.serve('tart', 'held', { MACHINE: 'zeta' });
        const runs = ['tart run --no-graphics zeta', 'tart stop zeta'];

        // Then - it is not booted, not stopped untimed, held once, and no other process starts
        expect(runs.map((argv) => refusal(() => machine.run(words(argv))))).toStrictEqual(
            runs.map((argv) => unproven(argv, 'macos')),
        );
        expect(
            ['zeta', 'nope'].map((name) =>
                refusal(() => {
                    machine.serve('tart', 'held', { MACHINE: name });
                }),
            ),
        ).toStrictEqual([
            'nobody has proven what tart held map[MACHINE:zeta] leaves on macos: add a case',
            'nobody has proven what tart held map[MACHINE:nope] leaves on macos: add a case',
        ]);
        expect(
            refusal(() => {
                machine.serve('tart', 'booted', {});
            }),
        ).toBe('no model of tart starts a process called booted');
    });

    test('TestTheRealJSONListReadInOrderIsTheCaseAndAnotherOrderIsNot', () => {
        // Given - what the real list printed, its members in the order that run drew
        const said = read(kit)['programs/tart/cases/held-list.spec.yaml']?.runs[1]?.stdout ?? '';
        const { findings } = verify(
            mapTree({
                'programs/tart/cases/list.spec.yaml':
                    'description: list\nenv:\n    - HOME=$WORKDIR\n    - TART_HOME=$WORKDIR/.tart\nruns:\n    - command: list --format json\n      exit: 0\n      stdout: |\n          [\n            {\n              "Name" : "zeta",\n              "Accessed" : "{{iso8601}}"\n            }\n          ]\n',
            }),
        );

        // Then - read in order it is the case, as printed it is not, reading it twice changes nothing, and a case whose members are out of order is refused
        expect([
            same(said, keyed(printed)),
            same(said, printed),
            keyed(keyed(printed)) === keyed(printed),
        ]).toStrictEqual([true, false, true]);
        expect(findings.map((finding) => finding.split(': prints')[0])).toStrictEqual([
            'programs/tart/cases/list.spec.yaml on macos, run 1 `list --format json`',
        ]);
    });

    test('TestAMomentStandsForOneTimeToTheSecond', () => {
        // Given - four printed moments
        const shown = [
            '"at" : "2026-11-30T00:12:28Z"\n',
            '"at" : "2026-11-30 00:12:28"\n',
            '"at" : "2026-11-30T00:12:28Z"',
            '"at" : "yesterday"\n',
        ];

        // Then - only a moment in UTC to the second, on its line, stands for the token
        expect(shown.map((each) => same('"at" : "{{iso8601}}"\n', each))).toStrictEqual([
            true,
            false,
            false,
            false,
        ]);
    });

    test('TestAMacThatLogsNoUserInIsUnproven', () => {
        // Given - a Mac that logs no account in
        const mac = macOS();
        mac.ground.loginUser = '';
        const argv = 'defaults read /Library/Preferences/com.apple.loginwindow autoLoginUser';

        // Then - its read is unproven
        expect(refusal(() => mac.boot({}).run(words(argv)))).toBe(unproven(argv, 'macos'));
    });

    test('TestTartIsAProgramOfTheMacAlone', () => {
        // Given - a fresh Ubuntu
        const machine = ubuntu().boot({});

        // Then - it has no tart
        expect(refusal(() => machine.run(words('tart --version')))).toBe(
            'ubuntu-24.04 has no tart: a step runs a program the system has',
        );
    });

    test('TestAFolderOfMachinesNoCaseLaidIsUnknown', () => {
        // Given - a folder of machines with no configuration
        const machine = macOS().boot({ '.tart/vms/zeta/disk.img': '' });

        // Then - its list is unknown
        expect(refusal(() => machine.run(words('tart list --quiet')))).toBe(
            unproven('tart list --quiet', 'macos'),
        );
    });

    test('TestACloneDrawsItsOwnAddressAndIdentifier', () => {
        // Given - two clones of one machine
        const machine = macOS().boot(ground('tart/two'));
        machine.run(words('tart clone alpha beta'));
        machine.run(words('tart clone alpha gamma'));
        const configs = ['alpha', 'beta', 'gamma'].map(
            (name) => machine.state.files[`/Users/admin/.tart/vms/${name}/config.json`] ?? '',
        );
        const drawn = configs.flatMap((config) =>
            ['"macAddress"', '"machineIdentifier"'].map(
                (key) => config.slice(config.indexOf(key)).split('\n')[0] ?? '',
            ),
        );

        // Then - no two share an address or an identifier, and each keeps its source's lines
        expect(new Set(drawn).size).toBe(6);
        expect(configs.map((config) => config.split('\n').length)).toStrictEqual(
            configs.map(() => (configs[0] ?? '').split('\n').length),
        );
    });

    test('TestDuSizesAFolderFromWhereTheRunStartsAndSaysWhatItCouldNotRead', () => {
        // Given - a folder of a file and a folder, on each system, from the home, from the root, and shut
        const laid = { 'cache/a': 'x'.repeat(5000), 'cache/kept/b': 'y' };
        const sized = [ubuntu, macOS].map((make) => {
            const machine = make().boot(laid);
            const elsewhere = make();
            elsewhere.ground.workdir = '/';
            const shut = make();
            shut.ground.modes = { [`${shut.ground.home}/cache/kept`]: 0 };
            return [
                streams(machine.run(words('du -skPx cache'))),
                streams(machine.run(words('du -skPx none'))),
                elsewhere.boot(laid).run(words('du -skPx cache')).exit,
                elsewhere.boot(laid).run(words(`du -skPx ${elsewhere.ground.home}/cache`)).exit,
                streams(shut.boot(laid).run(words('du -skPx cache'))),
            ];
        });

        // Then - each system sizes it and says what it could not read in its own words
        expect(sized).toStrictEqual([
            [
                { exit: 0, stderr: '', stdout: '20\tcache\n' },
                {
                    exit: 1,
                    stderr: "du: cannot access 'none': No such file or directory\n",
                    stdout: '',
                },
                1,
                0,
                {
                    exit: 1,
                    stderr: "du: cannot read directory 'cache/kept': Permission denied\n",
                    stdout: '16\tcache\n',
                },
            ],
            [
                { exit: 0, stderr: '', stdout: '12\tcache\n' },
                { exit: 1, stderr: 'du: none: No such file or directory\n', stdout: '' },
                1,
                0,
                { exit: 1, stderr: 'du: cache/kept: Permission denied\n', stdout: '8\tcache\n' },
            ],
        ]);
    });

    test('TestAProgramTheSystemDoesNotHaveIsAnError', () => {
        // Given - an Ubuntu with no program
        const bare = ubuntu();
        bare.capabilities = [];

        // Then - a run of git is refused for the program it lacks
        expect(
            refusal(() => bare.boot({}).run(words('git config --global --get commit.gpgsign'))),
        ).toBe('ubuntu-24.04 has no git: a step runs a program the system has');
    });

    test('TestAPathNoOwnerIsNamedForIsTheMachineUsersAndANamedOneIsItsAccounts', () => {
        // Given - a file laid by the machine's user, and the accounts file
        const { state } = ubuntu().boot({ laid: '' });
        const argv = 'stat -c %U:%a laid';

        // Then - the one is the user's, unnamed, the other root's, and the user's name is no case
        expect([
            state.owner('/home/admin/laid'),
            machineUser.account(),
            state.owner('/etc/passwd'),
        ]).toStrictEqual([machineUser, ['', false], account('root')]);
        expect(refusal(() => ubuntu().boot({ laid: '' }).run(words(argv)))).toBe(
            unproven(argv, 'ubuntu-24.04'),
        );
    });

    test('TestAServiceInAStateNoCaseHasSaidIsUnproven', () => {
        // Given - a service that is inactive and starts with the system
        const system = ubuntu();
        system.ground.services = { cron: { activity: 'inactive', startup: 'enabled' } };
        const argv = 'systemctl is-active cron';

        // Then - its activity is unproven, and it is read as it is
        expect(refusal(() => system.boot({}).run(words(argv)))).toBe(
            unproven(argv, 'ubuntu-24.04'),
        );
        expect(system.boot({}).observe().systemctl).toStrictEqual(['cron inactive enabled']);
    });

    test('TestATailnetThatServesAPortIsUnprovenAndReadByItsPortAndTarget', () => {
        // Given - a Mac signed in to no tailnet that serves a port
        const mac = macOS();
        mac.ground.shares = { 443: { funnel: false, plain: false, port: 5173 } };
        const argv = 'tailscale serve status --json';

        // Then - its status is unproven, and the share is read by its port and target
        expect(refusal(() => mac.boot({}).run(words(argv)))).toBe(unproven(argv, 'macos'));
        expect(mac.boot({}).observe().tailscale).toStrictEqual(['443 http://127.0.0.1:5173']);
    });

    test('TestACheckNoCaseCanSayIsUnproven', () => {
        // Given - listeners at loopbacks, every interface, a named port and IPv6
        const system = ubuntu();
        system.ground.listening = [
            { address: '127.0.0.1', http: 200, port: 50_080 },
            { address: '0.0.0.0', http: 0, port: 50_432 },
            { address: '127.0.0.1', http: 0, port: 57_000 },
            { address: '::1', http: 0, port: 50_433 },
        ];
        const runs = [
            'curl -fsS -o /dev/null --max-time 5 -- http://127.0.0.1:50081/health',
            'curl -fsS -o /dev/null --max-time 5 -- http://127.0.0.1:50432/health',
            'curl -fsS -o /dev/null --max-time 5 -- https://127.0.0.1:50080/health',
            'curl -fsS -o /dev/null --max-time 5 -- http://web.example:50080/health',
            'nc -z -w 5 127.0.0.1 50081',
            'nc -z -w 5 127.0.0.1 50433',
            'nc -z -w 5 127.0.0.1 57000',
            'nc -z -w 5 web.example 50432',
        ];

        // Then - each check no case can say is unproven, and every interface of IPv4 is reached at its loopback
        expect(runs.map((argv) => refusal(() => system.boot({}).run(words(argv))))).toStrictEqual(
            runs.map((argv) => unproven(argv, 'ubuntu-24.04')),
        );
        expect(system.boot({}).run(words('nc -z -w 5 127.0.0.1 50432')).exit).toBe(0);
    });

    test('TestASignedInNodeServesAPortOnceAndTakesItBackByTheVerbItWasServedBy', () => {
        // Given - a node signed in that funnels a port
        const machine = ubuntu().boot({});
        machine.serve('tailscale', 'signed-in', { NAME: 'box.tail0.ts.net' });
        const funneled = machine.run(
            words('tailscale funnel --bg --https 443 http://127.0.0.1:8080'),
        ).exit;
        const runs = [
            'tailscale serve --bg --https 443 http://127.0.0.1:9090',
            'tailscale serve --https 443 off',
            'tailscale funnel --bg --https 3000 http://127.0.0.1:3000',
            'tailscale serve --bg --https 3000 http://10.0.0.2:3000',
        ];

        // Then - it is read so, served once, taken back by its own verb alone, and signed in once
        expect([funneled, machine.observe().tailscale]).toStrictEqual([
            0,
            ['443 http://127.0.0.1:8080 funnel'],
        ]);
        expect(runs.map((argv) => refusal(() => machine.run(words(argv))))).toStrictEqual(
            runs.map((argv) => unproven(argv, 'ubuntu-24.04')),
        );
        expect(
            refusal(() => {
                machine.serve('tailscale', 'signed-in', { NAME: 'other.tail0.ts.net' });
            }),
        ).not.toBe('answered');
    });

    test('TestARunAsRootIsAnsweredOnlyByAClaimAsRootAndNamedBehindSudo', () => {
        // Given - an install as root of a package held at its archive's newest
        const machine = ubuntu().boot({});
        const installed = streams(machine.run(words('sudo -n apt-get install -y -qq tailscale')));
        const runs = [
            'sudo -n apt-get install -y -qq git',
            'sudo -n apt-get install -y -qq hello',
            'sudo apt-get install -y -qq git',
            'sudo -n',
        ];

        // Then - it is silent and named behind sudo; other runs as root are unproven, the user is refused the lock, and a Mac has no sudo
        expect([installed, machine.ran]).toStrictEqual([
            { exit: 0, stderr: '', stdout: '' },
            ['sudo -n apt-get install -y -qq <name>'],
        ]);
        expect(runs.map((argv) => refusal(() => machine.run(words(argv))))).toStrictEqual(
            runs.map((argv) => unproven(argv, 'ubuntu-24.04')),
        );
        expect(machine.run(words('apt-get install -y -qq git')).exit).toBe(100);
        expect(refusal(() => macOS().boot({}).run(words('sudo -n brew list --cask')))).toBe(
            'macos has no sudo: a step runs a program the system has',
        );
    });

    test('TestAProgramAProofMakesUpIsAnsweredByItsModelFromTheStateItsRunsLeave', () => {
        // Given - a program a proof made up, run twice on each system
        const answered = [ubuntu, macOS].map((make) => {
            const machine = make().with(chime).boot({});
            machine.run(words('chime ding'));
            return [
                machine.run(words('chime dong')).stdout,
                machine.ran,
                refusal(() => make().boot({}).run(words('chime ding'))) === 'answered',
            ];
        });

        // Then - its model answers from the state its runs left, and no system answers it unhanded
        expect(answered).toStrictEqual(
            [0, 1].map(() => ['ding\ndong\n', ['chime <word>', 'chime <word>'], false]),
        );
    });

    test('TestAProgramAProofMakesUpNeverStandsForOneModelledHere', () => {
        // Given - a made-up git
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

        // Then - it is refused for standing for the kit's own
        expect(refusal(() => ubuntu().with(git).boot({}).run(words('git status')))).toBe(
            '`git` is modelled by specs/systems: a proof models only a program it makes up',
        );
    });
});
