import { callingAs } from '../../../../../kernel/call/caller.ts';
import { Program } from '../../../../../kernel/command/command.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { built, Guest, shippedOf } from '../../../__tests__/machine/guest.ts';
import { Guests } from '../../../__tests__/machine/guests.ts';
import { Host } from '../../../__tests__/machine/host.adapter.ts';
import { copyMarks } from '../../../__tests__/machine/marking.ts';
import { login, over } from '../../../composition.ts';
import type { Reaching } from '../../../composition.ts';
import { unreached } from '../../../contract/modes.ts';
import { kept } from '../../../internal/application/fleet.ts';
import { Machines } from '../../../internal/application/machines.ts';
import { exec, ssh } from '../../../internal/application/reach.ts';
import { unshared } from '../../../internal/domain/machine.ts';
import { programPath } from '../../../internal/domain/program.ts';

const context = background();

// value: a way into the machines of the proofs: every pin read, every spell of Spwn's own ssh files, by name.
function reaching(asked: string[]): Reaching {
    return {
        address: async () => await Promise.resolve('192.168.64.9'),
        config: '/state/ssh/config',
        hostKey: async (_context, name) => {
            asked.push(`host key ${name}`);
            return await Promise.resolve(`ssh-ed25519 ${name}`);
        },
        keyShared: async (_context, hostKey) => await Promise.resolve(hostKey.includes('twin')),
        pinned: async (_context, name) => {
            asked.push(`pinned ${name}`);
            return await Promise.resolve(`SHA256:${name}`);
        },
        spell: async () => {
            asked.push('spell');
            await Promise.resolve();
        },
    };
}

describe('reach', () => {
    test('testAFleetTheEngineDidNotMakeIsNeverDialed', async () => {
        // Given - a fleet composed with no way into its machines
        const { guests } = over(new Host({ name: 'dev', state: 'running' }), []);

        // When - a machine's pin is read and it is dialed
        const pinned = await guests.pinned(context, 'dev');
        let dialed = 'none';
        try {
            await guests.dial(context, 'dev', `SHA256:${'A'.repeat(43)}`);
        } catch (error) {
            dialed = error instanceof Error ? error.message : String(error);
        }

        // Then - none is pinned, and the dial is refused
        expect([pinned, dialed]).toStrictEqual([
            '',
            'this engine dials no machine it did not make',
        ]);
    });

    test('a start whose program cannot be kept stops the machine, and says so after its name', async () => {
        // Given - a machine whose keep fails unreached
        const host = new Host({ name: 'dev', state: 'stopped', system: 'linux' });
        const program = new Program({
            calls: kept(host, [], { clock: () => new Date(0), marks: copyMarks() }, async () => {
                await Promise.reject(unreached.of('dev'));
            }).calls,
            name: 'spwn',
        });

        // When - it is started
        const told = await program.told(context, ['machines', 'start', 'dev']);

        // Then - it is stopped again, never left running half kept
        expect([told, await host.machines()]).toStrictEqual([
            [1, '', 'machine.unreached: dev, so it was stopped'],
            [{ id: 'dev', name: 'dev', state: 'stopped', system: 'linux' }],
        ]);
    });

    test('what follows a start is asked once its program is kept, and what it answers is said by the start', async () => {
        // Given - a machine whose keep and what follows are written down in turn
        const turns: string[] = [];
        const program = new Program({
            calls: kept(
                new Host({ name: 'dev', state: 'stopped', system: 'linux' }),
                [],
                {
                    clock: () => new Date(0),
                    marks: copyMarks(),
                    started: async (_context, id) => {
                        turns.push(`followed ${id}`);
                        return await Promise.resolve('dev holds nothing yet');
                    },
                },
                async () => {
                    turns.push('kept');
                    await Promise.resolve();
                },
            ).calls,
            name: 'spwn',
        });

        // When - it is started
        const [exit, said] = await program.told(context, ['machines', 'start', 'dev']);

        // Then - the keep came first, and the person who started it is told
        expect([exit, turns]).toStrictEqual([0, ['kept', 'followed dev']]);
        expect(said).toContain('dev holds nothing yet');
    });

    test('a start keeps the program this build ships for the system of the machine, and no other', async () => {
        // Given - a Linux machine and a macOS one, each on an older program, a build that ships one for Linux alone
        const host = new Host(
            { name: 'dev', state: 'stopped', system: 'linux' },
            { name: 'mac', state: 'stopped', system: 'macos' },
        );
        const linux = new Guest('SHA256:dev').lay(programPath, built('0.1.0'));
        const mac = new Guest('SHA256:mac').lay(programPath, built('0.1.0'));
        const guests = new Guests(
            new Map([
                ['dev', 'SHA256:dev'],
                ['mac', 'SHA256:mac'],
            ]),
            new Map([
                ['dev', linux],
                ['mac', mac],
            ]),
        );
        const shipped = shippedOf('0.2.0');
        const program = new Program({
            calls: over(host, [], {
                guests: guests.port(),
                made: async () => await Promise.resolve(true),
                programs: new Map([['linux', shipped]]),
            }).calls,
            name: 'spwn',
        });

        // When - both are started
        const told = [
            await program.told(context, ['machines', 'start', 'dev']),
            await program.told(context, ['machines', 'start', 'mac']),
        ];

        // Then - each runs; the Linux machine holds this build's program, the macOS one is left as it is
        expect([
            told,
            linux.files()[programPath],
            mac.files()[programPath],
            mac.asked,
        ]).toStrictEqual([
            [
                [0, '{"id":"dev","name":"dev","state":"running"}\n', ''],
                [0, '{"id":"mac","name":"mac","state":"running"}\n', ''],
            ],
            'spwn-next 0.2.0\n',
            'spwn-next 0.1.0\n',
            [],
        ]);
    });

    test('a machine that reaches another is told its host key, and no ssh file of this Mac is written', async () => {
        // Given - a running machine of a fleet the engine reaches
        const asked: string[] = [];
        const { calls } = over(new Host({ name: 'box', state: 'running' }), [], {
            reaching: reaching(asked),
        });
        const reach = calls.find((one) => one.meta().name === 'machines.ssh');

        // When - the owner enters it, then a machine does
        const owner = await reach?.invoke(context, '{"machine":"box"}');
        const before = asked.splice(0);
        const machine = await reach?.invoke(
            callingAs(context, { creation: 'dev@1', id: 'dev' }),
            '{"machine":"box"}',
        );

        // Then - the owner's answer names his ssh configuration and no key, the machine's the key and no path
        expect([owner, before]).toStrictEqual([
            { address: '192.168.64.9', config: '/state/ssh/config', machine: 'box' },
            ['pinned box', 'spell'],
        ]);
        expect([machine, asked]).toStrictEqual([
            { address: '192.168.64.9', config: '', hostKey: 'ssh-ed25519 box', machine: 'box' },
            ['pinned box', 'host key box'],
        ]);
    });

    test("a delete writes Spwn's own ssh files again, so no block is left for a machine gone", async () => {
        // Given - a stopped machine of a fleet the engine reaches
        const asked: string[] = [];
        const program = new Program({
            calls: over(new Host({ name: 'dev', state: 'stopped' }), [], {
                reaching: reaching(asked),
            }).calls,
            name: 'spwn',
        });

        // When - it is deleted
        const told = await program.told(context, ['machines', 'delete', 'dev', '--confirm', 'dev']);

        // Then - it is gone, and the files were written again once
        expect([told, asked]).toStrictEqual([[0, '{"id":"dev","name":"dev"}\n', ''], ['spell']]);
    });

    test('a word ssh would read as an option names no machine, and is refused before any pin is read', async () => {
        // Given - a fleet the engine reaches, which holds a machine
        const asked: string[] = [];
        const { calls } = over(new Host({ name: 'box', state: 'running' }), [], {
            reaching: reaching(asked),
        });
        const program = new Program({ calls, name: 'spwn' });

        // When - ssh and exec are asked of names ssh would read as its options, and of commands no shell carries
        const told = [
            await program.told(context, ['machines', 'ssh', '--', '-oProxyCommand=touch']),
            await program.told(context, [
                'machines',
                'exec',
                '--',
                '-oProxyCommand=touch',
                'uname',
            ]),
            await program.told(context, ['machines', 'exec', 'box', '--', 'a\0b']),
        ];

        // Then - each is refused, and nothing of the machines was read
        expect([
            told.map(([exit, , refused]) => [exit, refused.split(':')[0]]),
            asked,
        ]).toStrictEqual([
            [
                [2, 'machine.no-machine'],
                [2, 'machine.no-machine'],
                [2, 'machine.bad-command'],
            ],
            [],
        ]);
    });

    test("ssh and exec write Spwn's own ssh files again before they answer, and an empty command reaches nothing", async () => {
        // Given - a running machine of a fleet the engine reaches
        const asked: string[] = [];
        const machines = new Machines({
            host: new Host({ name: 'box', state: 'running' }),
            pages: [],
            reaching: reaching(asked),
            unshared,
        });

        // When - ssh and exec are asked of it, then exec with no command
        const answers = [
            await ssh(machines, context, { machine: 'box' }),
            await exec(machines, context, { command: ['uname'], machine: 'box' }),
        ];
        let empty = 'none';
        try {
            await exec(machines, context, { command: [], machine: 'box' });
        } catch (error) {
            empty = held(error)?.mode.code ?? String(error);
        }

        // Then - each answered after a spell, at the address the host says; the empty command is refused unread
        expect([answers, asked, empty]).toStrictEqual([
            [
                { address: '192.168.64.9', config: '/state/ssh/config', machine: 'box' },
                { address: '192.168.64.9', config: '/state/ssh/config', machine: 'box' },
            ],
            ['pinned box', 'spell', 'pinned box', 'spell'],
            'machine.bad-command',
        ]);
    });

    test('a machine that asks enters no machine whose host key is another one too, and the owner enters it still', async () => {
        // Given - a machine made from an image that holds its host key, like another
        const machines = new Machines({
            host: new Host({ name: 'twin', state: 'running' }),
            pages: [],
            reaching: reaching([]),
            unshared,
        });
        const dev = callingAs(context, { creation: 'dev@1', id: 'dev' });

        // When - dev asks to enter it both ways, then the owner does
        const ways = [
            async () => await ssh(machines, dev, { machine: 'twin' }),
            async () => await exec(machines, dev, { command: ['uname'], machine: 'twin' }),
        ];
        const told: unknown[] = [];
        for (const way of ways) {
            try {
                told.push(await way());
            } catch (error) {
                told.push(held(error)?.mode.code);
            }
        }

        // Then - dev is refused, since a login signed for one would open the other; the owner has it
        expect(told).toStrictEqual(['machine.shared-host-key', 'machine.shared-host-key']);
        await expect(ssh(machines, context, { machine: 'twin' })).resolves.toMatchObject({
            machine: 'twin',
        });
    });

    test('ssh and exec take a machine by its name as by its id, and answer its id alone', async () => {
        // Given - a machine whose name is an option of ssh, and one whose name holds the slash of another Mac
        const machines = new Machines({
            host: new Host(
                { id: 'box', name: '-oProxyCommand=touch', state: 'running' },
                { id: 'lab', name: 'Web/Lab', state: 'running' },
            ),
            pages: [],
            reaching: reaching([]),
            unshared,
        });

        // When - each is called by its name, its case aside, and the first is dialed as the terminal dials it
        const box = await exec(machines, context, {
            command: ['uname'],
            machine: '-oproxycommand=TOUCH',
        });
        const lab = await ssh(machines, context, { machine: 'web/lab' });

        // Then - ssh is handed the id after its own end of options, and never the name
        expect([box.machine, lab.machine]).toStrictEqual(['box', 'lab']);
        expect(login(box, ['uname']).slice(0, -1)).toStrictEqual([
            '/usr/bin/ssh',
            '-F',
            '/state/ssh/config',
            '-T',
            '--',
            'box',
        ]);
    });
});
