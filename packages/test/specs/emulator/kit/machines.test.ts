import { macOS, ubuntu } from '../../../double/src/kit.ts';
import { account, enabled, inactive, machineUser } from '../../../double/src/program.ts';
import type { Answer, Model } from '../../../double/src/program.ts';
import { refusal, unproven, words } from '../../../double/src/proof.ts';
import { settled } from '../../../double/src/settle.ts';
import { packageData } from '../../../systems/own.ts';

const okay: Model['claims'][number]['respond'] = (state) => [
    { exit: 0, stderr: '', stdout: 'ok\n', unproven: false },
    state,
];

function streams(answer: Answer): Pick<Answer, 'exit' | 'stderr' | 'stdout'> {
    return { exit: answer.exit, stderr: answer.stderr, stdout: answer.stdout };
}

const chime: Model = {
    claims: [
        {
            respond: (state, given) => {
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

describe('machines', () => {
    afterEach(settled);

    test('testAProgramTheSystemDoesNotHaveIsAnError', () => {
        // Given - an Ubuntu with no program
        const bare = ubuntu(packageData());
        bare.capabilities = [];

        // Then - a run of git is refused for the program it lacks
        expect(
            refusal(() => bare.boot({}).run(words('git config --global --get commit.gpgsign'))),
        ).toBe('ubuntu-24.04 has no git: a step runs a program the system has');
    });

    test('testAPathNoOwnerIsNamedForIsTheMachineUsersAndANamedOneIsItsAccounts', () => {
        // Given - a file laid by the machine's user, and the accounts file
        const { state } = ubuntu(packageData()).boot({ laid: '' });
        const argv = 'stat -c %U:%a laid';

        // Then - the one is the user's, unnamed, the other root's, and the user's name is no case
        expect([
            state.owner('/home/admin/laid'),
            machineUser.account(),
            state.owner('/etc/passwd'),
        ]).toStrictEqual([machineUser, ['', false], account('root')]);
        expect(refusal(() => ubuntu(packageData()).boot({ laid: '' }).run(words(argv)))).toBe(
            unproven(argv, 'ubuntu-24.04'),
        );
    });

    test('testAServiceInAStateNoCaseHasSaidIsUnproven', () => {
        // Given - a service that is inactive and starts with the system
        const system = ubuntu(packageData());
        system.ground.services = { cron: { activity: inactive, startup: enabled } };
        const argv = 'systemctl is-active cron';

        // Then - its activity is unproven, and it is read as it is
        expect(refusal(() => system.boot({}).run(words(argv)))).toBe(
            unproven(argv, 'ubuntu-24.04'),
        );
        expect(system.boot({}).observe().systemctl).toStrictEqual(['cron inactive enabled']);
    });

    test('testATailnetThatServesAPortIsUnprovenAndReadByItsPortAndTarget', () => {
        // Given - a Mac signed in to no tailnet that serves a port
        const mac = macOS(packageData());
        mac.ground.shares = { 443: { funnel: false, plain: false, port: 5173 } };
        const argv = 'tailscale serve status --json';

        // Then - its status is unproven, and the share is read by its port and target
        expect(refusal(() => mac.boot({}).run(words(argv)))).toBe(unproven(argv, 'macos'));
        expect(mac.boot({}).observe().tailscale).toStrictEqual(['443 http://127.0.0.1:5173']);
    });

    test('testACheckNoCaseCanSayIsUnproven', () => {
        // Given - listeners at loopbacks, every interface, a named port and IPv6
        const system = ubuntu(packageData());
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

    test('testASignedInNodeServesAPortOnceAndTakesItBackByTheVerbItWasServedBy', () => {
        // Given - a node signed in that funnels a port
        const machine = ubuntu(packageData()).boot({});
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

    test('testARunAsRootIsAnsweredOnlyByAClaimAsRootAndNamedBehindSudo', () => {
        // Given - an install as root of a package held at its archive's newest
        const machine = ubuntu(packageData()).boot({});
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
        expect(
            refusal(() => macOS(packageData()).boot({}).run(words('sudo -n brew list --cask'))),
        ).toBe('macos has no sudo: a step runs a program the system has');
    });

    test('testAProgramAProofMakesUpIsAnsweredByItsModelFromTheStateItsRunsLeave', () => {
        // Given - a program a proof made up, run twice on each system
        const answered = [ubuntu, macOS].map((make) => {
            const machine = make(packageData()).with(chime).boot({});
            machine.run(words('chime ding'));
            return [
                machine.run(words('chime dong')).stdout,
                machine.ran,
                refusal(() => make(packageData()).boot({}).run(words('chime ding'))) === 'answered',
            ];
        });

        // Then - its model answers from the state its runs left, and no system answers it unhanded
        expect(answered).toStrictEqual(
            [0, 1].map(() => ['ding\ndong\n', ['chime <word>', 'chime <word>'], false]),
        );
    });

    test('testAProgramAProofMakesUpNeverStandsForOneModelledHere', () => {
        // Given - a made-up git
        const git: Model = {
            claims: [
                {
                    respond: (state) => [
                        { exit: 0, stderr: '', stdout: 'made up\n', unproven: false },
                        state,
                    ],
                    shape: '<word>',
                },
            ],
            program: 'git',
        };

        // Then - it is refused for standing for the kit's own
        expect(
            refusal(() => ubuntu(packageData()).with(git).boot({}).run(words('git status'))),
        ).toBe(
            '`git` is modelled by packages/test/systems: a proof models only a program it makes up',
        );
    });

    test('a stand-in never takes the name of a program the host keeps, and is a line of declared.txt', () => {
        // Given - a made-up sh, which every host keeps, and a made-up gong, which no line lists
        const sh: Model = { claims: [{ respond: okay, shape: '<word>' }], program: 'sh' };
        const gong: Model = { claims: [{ respond: okay, shape: '<word>' }], program: 'gong' };

        // Then - both are refused before any run
        expect([
            refusal(() => ubuntu(packageData()).with(sh)),
            refusal(() => ubuntu(packageData()).with(gong)),
        ]).toStrictEqual([
            '`sh` is a program this host keeps: a proof declares only a program no system has',
            '`gong` is no line of packages/test/systems/declared.txt: a stand-in a proof declares is listed there',
        ]);
    });

    test('a name with a control character is quoted as Go quotes it', () => {
        // Given - a Mac asked to delete machines named with a NUL, a tab and an escape
        const machine = macOS(packageData()).boot({ '.tart/vms/zeta/config.json': '{}\n' });
        const said = ['a\u0000b', 'a\tb', 'a\u001Bb'].map(
            (name) => machine.run(['tart', 'delete', name]).stderr,
        );

        // Then - each is written as Go's %q writes it
        expect(said).toStrictEqual([
            `${String.raw`the specified VM "a\x00b" does not exist`}\n`,
            `${String.raw`the specified VM "a\tb" does not exist`}\n`,
            `${String.raw`the specified VM "a\x1bb" does not exist`}\n`,
        ]);
    });
});
