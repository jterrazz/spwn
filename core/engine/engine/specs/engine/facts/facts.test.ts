import { chainOf } from '../../../../../extension/adapter.ts';
import { thisMac } from '../../../../../extension/machine.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { asked, factsOf, Known } from '../../../internal/application/facts.ts';

// value: what real machines answer the one command (plan amendment 159, `design/EXTENSION-ADAPTERS.md` section 7.2).
const ubuntu = [
    'Linux',
    'aarch64',
    'PRETTY_NAME="Ubuntu 24.04.1 LTS"',
    'NAME="Ubuntu"',
    'VERSION_ID="24.04"',
    'ID=ubuntu',
    'ID_LIKE=debian',
    '',
].join('\n');
const debian = [
    'Linux',
    'aarch64',
    'PRETTY_NAME="Debian GNU/Linux 12 (bookworm)"',
    'VERSION_ID="12"',
    'ID=debian',
    '',
].join('\n');
const fedora = ['Linux', 'x86_64', 'NAME="Fedora Linux"', 'VERSION_ID=41', 'ID=fedora', ''].join(
    '\n',
);
const rocky = [
    'Linux',
    'aarch64',
    'ID="rocky"',
    'ID_LIKE="rhel centos fedora"',
    'VERSION_ID="9.4"',
    '',
].join('\n');
const bare = ['Linux', 'aarch64', ''].join('\n');
const mac = [
    'Darwin',
    'arm64',
    'ProductName:\t\tmacOS',
    'ProductVersion:\t\t26.1',
    'BuildVersion:\t\t25B78',
    '',
].join('\n');

describe('facts', () => {
    test('a machine says what it is in the one answer, and its chain follows from it alone', () => {
        // Given - the answers of Ubuntu 24.04, Debian 12, Fedora, Rocky, a Linux with no distribution, and macOS 26

        // When - each is read, as a guest, and This Mac as the host
        const read = [ubuntu, debian, fedora, rocky, bare].map((answer) =>
            factsOf('guest', answer, ''),
        );
        const host = factsOf('host', mac, '');

        // Then - each says its system, distribution, likeness, version and architecture, and its chain
        expect([...read, host].map((facts) => [facts, chainOf(facts)])).toStrictEqual([
            [
                {
                    arch: 'aarch64',
                    distro: 'ubuntu',
                    like: ['debian'],
                    role: 'guest',
                    system: 'linux',
                    version: '24.04',
                },
                ['ubuntu', 'debian', 'linux', 'unix', 'any'],
            ],
            [
                {
                    arch: 'aarch64',
                    distro: 'debian',
                    like: [],
                    role: 'guest',
                    system: 'linux',
                    version: '12',
                },
                ['debian', 'linux', 'unix', 'any'],
            ],
            [
                {
                    arch: 'x86_64',
                    distro: 'fedora',
                    like: [],
                    role: 'guest',
                    system: 'linux',
                    version: '41',
                },
                ['fedora', 'linux', 'unix', 'any'],
            ],
            [
                {
                    arch: 'aarch64',
                    distro: 'rocky',
                    like: ['rhel', 'centos', 'fedora'],
                    role: 'guest',
                    system: 'linux',
                    version: '9.4',
                },
                ['rocky', 'rhel', 'centos', 'fedora', 'linux', 'unix', 'any'],
            ],
            [
                {
                    arch: 'aarch64',
                    distro: '',
                    like: [],
                    role: 'guest',
                    system: 'linux',
                    version: '',
                },
                ['linux', 'unix', 'any'],
            ],
            [
                {
                    arch: 'arm64',
                    distro: 'macos',
                    like: [],
                    role: 'host',
                    system: 'macos',
                    version: '26.1',
                },
                ['macos', 'unix', 'any'],
            ],
        ]);
    });

    test('a machine is asked once per start, keeps what it said while it cannot answer, and says its record when never read', async () => {
        // Given - a Debian guest that answers until it stops, and a guest that never answers, recorded as Linux
        const ran: string[] = [];
        let answering = true;
        const known = new Known({
            recorded: async (_context, machine) =>
                await Promise.resolve(machine === 'lab' ? 'linux' : ''),
            run: async (_context, machine, command) => {
                ran.push(`${machine}: ${command.join(' ')}`);
                if (!answering || machine === 'lab') {
                    throw new Error('the machine does not answer');
                }
                return await Promise.resolve({ exit: 0, output: debian });
            },
            shelf: inProcess,
        });
        const shelf = inProcess();
        const kept = new Known({
            recorded: async () => await Promise.resolve(''),
            run: async () => {
                if (!answering) {
                    throw new Error('the machine does not answer');
                }
                return await Promise.resolve({ exit: 0, output: debian });
            },
            shelf: () => shelf,
        });

        // When - dev is asked twice, stopped, asked again while it does not answer; lab is asked; This Mac is held
        const first = await known.of(background(), 'dev');
        await known.of(background(), 'dev');
        await kept.of(background(), 'dev');
        known.stopped('dev');
        kept.stopped('dev');
        answering = false;
        const afterStop = await kept.of(background(), 'dev');
        const never = await known.of(background(), 'lab');

        // Then - dev ran the one command once while it ran; it keeps its row stopped; lab says its record's system
        expect(ran.filter((line) => line.startsWith('dev:'))).toStrictEqual([
            `dev: ${asked.join(' ')}`,
        ]);
        expect([first.distro, afterStop.distro, afterStop.role]).toStrictEqual([
            'debian',
            'debian',
            'guest',
        ]);
        expect([never.system, never.distro, known.held(thisMac).role]).toStrictEqual([
            'linux',
            '',
            'host',
        ]);
    });
});
