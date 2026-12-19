import { background } from '../../../../../kernel/confirmation/context.ts';
import { over } from '../../../composition.ts';
import { verifiedShell } from '../../../contract/hypervisor.ts';
import type { Verification } from '../../../contract/hypervisor.ts';
import { identity } from '../../../internal/infrastructure/tart/identity.ts';
import { code } from '../../__setup__/contract.ts';
import { Technology } from '../../__setup__/technology.adapter.ts';
import { disk } from '../__setup__/disk.adapter.ts';
import { Landing } from '../__setup__/landing.adapter.ts';
import { none, told } from '../__setup__/told.ts';

const context = background();

class Login {
    claimed = true;
    same = true;
    closed = false;
    readonly calls: string[] = [];
    readonly files = new Map<string, string>();
    readonly commands: string[][] = [];
    after?: () => void;

    agent(words: readonly string[]) {
        const path = words.at(-1) ?? '';
        this.commands.push([...words]);
        if (words[0] === '/bin/rm') {
            this.files.delete(path);
            return { exit: 0, output: '' };
        }
        const output = crypto.randomUUID().replaceAll('-', '').repeat(2);
        this.files.set(path, output);
        return { exit: 0, output };
    }

    asking(expected: string): Verification {
        return {
            name: 'dev',
            expected,
            claimed: async () => await Promise.resolve(this.claimed),
            dial: async () => {
                this.calls.push('dial');
                return await Promise.resolve({
                    close: async () => {
                        this.closed = true;
                        await Promise.resolve();
                    },
                    run: async (_, words, input) => {
                        const read = words[0] === '/bin/cat';
                        this.calls.push(read ? 'read' : (words[0] ?? ''));
                        this.commands.push([...words]);
                        const content = this.same ? this.files.get(words[1] ?? '') : '0'.repeat(64);
                        if (!read) {
                            this.after?.();
                        }
                        return await Promise.resolve({
                            errors: '',
                            exit: 0,
                            output: read
                                ? new TextEncoder().encode(content)
                                : (input ?? new Uint8Array()),
                        });
                    },
                });
            },
        };
    }
}

async function setup() {
    const place = await disk();
    const model = new Landing(place, 'dev', 'other');
    const login = new Login();
    const [tart] = told((command) => {
        const args = command.args ?? [];
        if (args[0] === 'exec') {
            return { errors: '', ...login.agent(args.slice(2)) };
        }
        const ran = model.answer(command);
        if (args[0] === 'list') {
            return {
                ...none(command),
                output: ran.output.replaceAll('"Running":false', '"Running":true'),
            };
        }
        return ran;
    });
    tart.reads(place.files);
    const expected = await identity(context, place.files, 'dev', true);
    return { model, login, opened: over(tart), expected };
}

describe('session', () => {
    test.each(['disk', 'claim'])('loss of the %s before the dial sends nothing', async (lost) => {
        // Given - the intended owner has lost the operation or the disk
        const { model, login, opened, expected } = await setup();
        if (lost === 'disk') {
            model.swap('dev');
        } else {
            login.claimed = false;
        }

        // When - a pinned dial is requested
        const failed = await code(verifiedShell(context, opened, login.asking(expected)));

        // Then - no SSH or guest command ran
        expect([failed !== '', login.calls, login.commands]).toStrictEqual([true, [], []]);
    });

    test('a different guest with the same host key cannot answer a fresh challenge', async () => {
        // Given - the SSH endpoint authenticates but cannot see the disk's private file
        const { login, opened, expected } = await setup();
        login.same = false;

        // When - the adapter asks for evidence through both channels
        const failed = await code(verifiedShell(context, opened, login.asking(expected)));

        // Then - no user command, no lingering challenge and no open connection
        expect([failed !== '', login.calls, login.files.size, login.closed]).toStrictEqual([
            true,
            ['dial', 'read'],
            0,
            true,
        ]);
    });

    test.each(['disk', 'claim'])(
        'loss of the %s inside a command permanently closes the shell',
        async (lost) => {
            // Given - verification succeeds, then the version query loses the claim or the disk
            const { model, login, opened, expected } = await setup();
            const shell = await verifiedShell(context, opened, login.asking(expected));
            login.after = () => {
                if (lost === 'disk') {
                    model.swap('dev');
                } else {
                    login.claimed = false;
                }
            };

            // When - the caller tries the next command and rollback even after restoring the claim
            const version = await code(shell.run(context, ['version']));
            login.claimed = true;
            const write = await code(shell.run(context, ['stage']));
            const undo = await code(shell.run(context, ['discard']));

            // Then - the version answer is refused and only the first command ran
            expect([
                version !== '',
                write !== '',
                undo !== '',
                login.calls,
                login.closed,
            ]).toStrictEqual([true, true, true, ['dial', 'read', 'version'], true]);
        },
    );

    test('a valid session checks each command, keeps input binary and never puts the answer in argv', async () => {
        // Given - two authenticated channels to the same fake guest
        const login = new Login();
        const held = new Technology({ name: 'dev', running: true, identity: 'ours' });
        let exposed = false;
        held.inside = async (_, words) => {
            const result = login.agent(words);
            if (result.output) {
                const proof = result.output;
                login.after = () => {
                    exposed ||= login.commands.some((args) => args.join(' ').includes(proof));
                };
            }
            return await Promise.resolve(result);
        };
        const shell = await verifiedShell(context, over(held), login.asking('ours'));

        // When - an install writes binary input and a claim is then lost
        const input = new Uint8Array([0, 255, 1]);
        const ran = await shell.run(context, ['write'], input);
        login.claimed = false;
        const failed = await code(shell.run(context, ['swap']));
        await shell.close();

        // Then - the shell fails closed before swap
        expect([ran.output, failed !== '', exposed, login.files.size, login.calls]).toStrictEqual([
            input,
            true,
            false,
            0,
            ['dial', 'read', 'write'],
        ]);
    });

    test.each(['malformed', 'remove', 'dial', 'agent', 'read'])(
        'verification fails closed at %s',
        async (step) => {
            // Given - a pinned connection with an error or a disappearing claim
            const held = new Technology({ name: 'dev', running: true, identity: 'ours' });
            const login = new Login();
            held.inside = async (_, words) => {
                const result = login.agent(words);
                if (words[0] === '/bin/rm') {
                    if (step === 'remove') {
                        result.exit = 1;
                    }
                } else if (step === 'malformed') {
                    result.output = 'short';
                    login.files.set(words.at(-1) ?? '', 'short');
                } else if (step === 'agent') {
                    login.claimed = false;
                }
                return await Promise.resolve(result);
            };
            const request = login.asking('ours');
            const dial: Verification['dial'] = async (at) => {
                const session = await request.dial(at);
                login.claimed = step !== 'dial';
                return {
                    ...session,
                    run: async (...args) => {
                        const result = await session.run(...args);
                        login.claimed = step !== 'read';
                        return result;
                    },
                };
            };

            // When - the operation tries to open an authenticated session
            const failed = await code(verifiedShell(context, over(held), { ...request, dial }));

            // Then - no command after a lost claim, including cleanup
            const read = step === 'read' || step === 'remove';
            expect([failed !== '', login.closed, login.calls, login.commands.length]).toStrictEqual(
                [
                    true,
                    true,
                    read ? ['dial', 'read'] : ['dial'],
                    step === 'dial' ? 0 : step === 'remove' ? 3 : read ? 2 : 1,
                ],
            );
        },
    );

    test.each(['before', 'during'])(
        'a claim lost %s inventory ends the dial immediately',
        async (when) => {
            // Given - the claim is missing at entry or disappears while the disk is sampled
            const held = new Technology({ name: 'dev', identity: 'ours', running: true });
            const login = new Login();
            login.claimed = when === 'during';
            const guests = held.guests.bind(held);
            let listed = false;
            held.guests = async () => {
                listed = true;
                login.claimed = false;
                return await guests();
            };

            // When - no SSH transport has yet been obtained
            const failed = await code(verifiedShell(context, over(held), login.asking('ours')));

            // Then - no access follows a lost claim
            expect([failed !== '', listed, login.calls]).toStrictEqual([
                true,
                when === 'during',
                [],
            ]);
        },
    );

    test('a legacy hypervisor cannot fall back to a plain SSH dial', async () => {
        // Given - a caller has an older hypervisor, with no verifier
        const login = new Login();

        // When - the request requires verification
        const failed = await code(verifiedShell(context, {}, login.asking('ours')));

        // Then - absence of the capability refuses before dialing
        expect([failed !== '', login.calls]).toStrictEqual([true, []]);
    });
});
