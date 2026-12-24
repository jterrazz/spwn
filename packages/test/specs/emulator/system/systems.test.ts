import { packageData } from '../../../case/own.ts';
import { mapTree, read } from '../../../double/src/case.ts';
import { grounds, macOS, ubuntu } from '../../../double/src/held-systems.ts';
import { keyed } from '../../../double/src/program.ts';
import type { Answer } from '../../../double/src/program.ts';
import { refusal, refused, words } from '../../../double/src/proof.ts';
import { settled } from '../../../double/src/settle.ts';
import { same, verify } from '../../../double/src/verify.ts';

const system = mapTree(packageData().files);

function ground(name: string): Readonly<Record<string, string>> {
    return grounds(packageData())[name] ?? {};
}

const printed =
    '[\n  {\n    "Running" : false,\n    "Accessed" : "2026-11-30T00:12:28Z",\n    "Disk" : 0,\n    "State" : "stopped",\n    "Size" : 0,\n    "Source" : "local",\n    "Name" : "alpha"\n  },\n  {\n    "Size" : 0,\n    "Disk" : 0,\n    "State" : "running",\n    "Name" : "zeta",\n    "Running" : true,\n    "Source" : "local",\n    "Accessed" : "2026-11-30T00:12:28Z"\n  }\n]\n';

function streams(answer: Answer): Pick<Answer, 'exit' | 'stderr' | 'stdout'> {
    return { exit: answer.exit, stderr: answer.stderr, stdout: answer.stdout };
}

describe('systems', () => {
    afterEach(settled);

    test('testARunNoClaimCoversIsAnErrorThatNamesIt', () => {
        // Given - a fresh Ubuntu and runs of programs it has, in shapes no scenario covers
        const machine = ubuntu(packageData()).boot({});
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
            runs.map((argv) => refused(argv, 'ubuntu-24.04')),
        );
    });

    test('testTartAnswersNothingThatNeedsARunningMachine', () => {
        // Given - a Mac holding one stopped machine
        const machine = macOS(packageData()).boot(ground('tart/one'));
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
            runs.map((argv) => refused(argv, 'macos')),
        );
    });

    test('a read of tart, its list or the address of a machine, changes no file of the Mac however often it is asked', () => {
        // Given - a Mac holding one running and one stopped machine, and what it holds before it is asked anything
        const machine = macOS(packageData()).boot(ground('tart/two'));
        const before = { ...machine.state.files };
        const reads = ['tart list --format json', 'tart list --quiet', 'tart ip zeta'];

        // When - each read is asked three times
        const told = reads.flatMap((argv) =>
            [1, 2, 3].map(() => streams(machine.run(words(argv))).exit),
        );

        // Then - each was answered, and the Mac holds what it held
        expect([told.length, { ...machine.state.files }]).toStrictEqual([9, before]);
    });

    test('testAHeldMachineAnswersNoBootNoUntimedStopAndIsHeldOnce', () => {
        // Given - a Mac whose one machine a process holds
        const machine = macOS(packageData()).boot(ground('tart/one'));
        machine.serve('tart', 'held', { MACHINE: 'zeta' });
        const runs = ['tart run --no-graphics zeta', 'tart stop zeta'];

        // Then - it is not booted, not stopped untimed, held once, and no other process starts
        expect(runs.map((argv) => refusal(() => machine.run(words(argv))))).toStrictEqual(
            runs.map((argv) => refused(argv, 'macos')),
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
        ).toBe('no double of tart starts a process called booted');
    });

    test('testTheRealJSONListReadInOrderIsTheCaseAndAnotherOrderIsNot', () => {
        // Given - what the real list printed, its members in the order that run drew
        const said = read(system)['programs/tart/cases/held-list.spec.yaml']?.runs[1]?.stdout ?? '';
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

    test('testAMomentStandsForOneTimeToTheSecond', () => {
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

    test('testAMacThatLogsNoUserInIsUnproven', () => {
        // Given - a Mac that logs no account in
        const mac = macOS(packageData());
        mac.ground.loginUser = '';
        const argv = 'defaults read /Library/Preferences/com.apple.loginwindow autoLoginUser';

        // Then - its read is refused
        expect(refusal(() => mac.boot({}).run(words(argv)))).toBe(refused(argv, 'macos'));
    });

    test('testTartIsAProgramOfTheMacAlone', () => {
        // Given - a fresh Ubuntu
        const machine = ubuntu(packageData()).boot({});

        // Then - it has no tart
        expect(refusal(() => machine.run(words('tart --version')))).toBe(
            'ubuntu-24.04 has no tart: a step runs a program the system has',
        );
    });

    test('testAFolderOfMachinesNoCaseLaidIsUnknown', () => {
        // Given - a folder of machines with no configuration
        const machine = macOS(packageData()).boot({ '.tart/vms/zeta/disk.img': '' });

        // Then - its list is unknown
        expect(refusal(() => machine.run(words('tart list --quiet')))).toBe(
            refused('tart list --quiet', 'macos'),
        );
    });

    test('testACloneDrawsItsOwnAddressAndIdentifier', () => {
        // Given - two clones of one machine
        const machine = macOS(packageData()).boot(ground('tart/two'));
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

    test('testAProgramOfTheSystemAnswersByItsPathAsByItsName: du by its path is du, and another folder or program is refused', () => {
        // Given - each system with a folder
        const machines = [ubuntu, macOS].map((make) =>
            make(packageData()).boot({ 'cache/a': 'x' }),
        );

        // When - du is run by its name, by its path, and by a path nobody keeps it at
        const ran = machines.map((machine) => [
            streams(machine.run(words('/usr/bin/du -skPx cache'))),
            streams(machine.run(words('du -skPx cache'))),
        ]);

        // Then - the two answers are one, and any other path is refused as a run nobody proved
        expect(ran.map(([path]) => path)).toStrictEqual(ran.map(([, named]) => named));
        const others = ['/opt/bin/du -skPx cache', '/usr/bin/brew --version'];
        const said = machines.map((machine) =>
            others.map((other) => refusal(() => machine.run(words(other)))),
        );
        expect(said).toStrictEqual(
            machines.map((machine) => others.map((other) => refused(other, machine.system.name))),
        );
    });

    test('testDuSizesAFolderFromWhereTheRunStartsAndSaysWhatItCouldNotRead', () => {
        // Given - a folder of a file and a folder, on each system, from the home, from the root, and shut
        const laid = { 'cache/a': 'x'.repeat(5000), 'cache/kept/b': 'y' };
        const sized = [ubuntu, macOS].map((make) => {
            const machine = make(packageData()).boot(laid);
            const elsewhere = make(packageData());
            elsewhere.ground.workdir = '/';
            const shut = make(packageData());
            shut.ground.modes = { [`${shut.ground.home}/cache/kept`]: 0 };
            return [
                streams(machine.run(words('du -skPx cache'))),
                streams(machine.run(words('du -skPx none'))),
                elsewhere.boot(laid).run(words('du -skPx cache')).exit,
                elsewhere.boot(laid).run(words(`du -skPx ${elsewhere.ground.home}/cache`)).exit,
                streams(shut.boot(laid).run(words('du -skPx cache'))),
                streams(shut.boot(laid).run(words('du -skPx cache/kept'))),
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
                {
                    exit: 1,
                    stderr: "du: cannot read directory 'cache/kept': Permission denied\n",
                    stdout: '4\tcache/kept\n',
                },
            ],
            [
                { exit: 0, stderr: '', stdout: '12\tcache\n' },
                { exit: 1, stderr: 'du: none: No such file or directory\n', stdout: '' },
                1,
                0,
                { exit: 1, stderr: 'du: cache/kept: Permission denied\n', stdout: '8\tcache\n' },
                { exit: 1, stderr: 'du: cache/kept: Permission denied\n', stdout: '' },
            ],
        ]);
    });
});
