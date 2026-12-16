import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { Program } from '../../../../../kernel/command/command.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { over } from '../../../composition.ts';
import { written } from '../../../internal/infrastructure/own/record.ts';
import { rebuilding } from '../../__setup__/rebuilding.ts';
import { cleaned, fresh } from '../__setup__/copying.ts';
import { another, code, owned, pinned, sudoer } from '../__setup__/owned.ts';

afterAll(cleaned);

async function clone(power: string) {
    const bridged = power === 'bridged';
    const setup = rebuilding(power !== 'stopped', another, 256);
    const { host, context, technology, answers } = setup;
    answers.free = 300_000_000_000;
    const [old] = await host.book.get(context, 'dev');
    if (!old) {
        throw new Error('missing original');
    }
    await host.book.put(
        context,
        'dev',
        written({
            ...old,
            image: 'base',
            system: bridged ? 'macos' : 'linux',
            network: bridged ? 'bridged' : 'nat',
        }),
    );
    const [state, path] = await fresh();
    host.ssh = {
        hosts: '',
        lead: (text) => text,
        unlead: (text) => text,
        path,
        program: '/app/spwn',
        state: async () => await Promise.resolve(state),
    };
    await host.spell(context);
    const calls: string[] = [];
    host.locks = async () => await Promise.resolve(bridged);
    host.root = sudoer;
    host.keys = {
        install: async () => await Promise.resolve([]),
        prove: async () => {
            calls.push('login');
            await Promise.resolve();
        },
    };
    if (bridged) {
        technology
            .mac('base')
            .leases('rebuild-new', 'behind', '192.168.64.5')
            .leases('rebuild-new', 'bridged', '10.0.0.5');
    }
    const key = { current: another, rotate: false, failed: false };
    technology.inside = async (_guest, words) => {
        let output = '';
        if (
            words.includes('/bin/sh') &&
            words.some((word) => word.includes('/usr/bin/ssh-keygen'))
        ) {
            calls.push('rotate');
            if (key.failed) {
                return { exit: 1, output: '' };
            }
            if (key.rotate) {
                key.current = pinned;
            }
        }
        if (words.includes('/usr/bin/systemctl')) {
            calls.push(words.slice(-2).join(' '));
        }
        if (words.includes('/bin/cat')) {
            calls.push('read');
            output = key.current;
        }
        return await Promise.resolve({ exit: 0, output });
    };
    return { ...setup, key, calls, path };
}

function reopen({ shelf, technology, host }: Awaited<ReturnType<typeof clone>>) {
    const again = owned(technology, shelf);
    again.keys = host.keys;
    again.locks = host.locks;
    again.ssh = host.ssh;
    const { calls } = over(again, []);
    const program = new Program({ calls, name: 'spwn' });
    const context = background();
    const start = async (id: string) => await program.told(context, ['machines', 'start', id]);
    return { again, context, start };
}

describe('identity', () => {
    test('an unverified clone cannot publish a pin or dial after reopen', async () => {
        // Given - the clone still holds its refused host key
        const setup = await clone('bridged');
        await setup.rebuild();
        const { again, context } = reopen(setup);
        const reached: string[] = [];
        again.address = async () => await Promise.resolve('10.0.0.5');
        again.reach = async () => {
            reached.push('login');
            return await Promise.reject(new Error('unexpected dial'));
        };
        const pinnedRead = await code(again.pinned(context, 'dev'));
        const dial = await code(again.dial(context, 'dev', 'print'));
        const publish = await code(
            again.pin(context, 'dev', { exit: 0, errors: '', output: another }),
        );
        await again.spell(context);
        // Then - every access refuses without reaching a guest or changing trust
        expect([pinnedRead, dial, publish]).toStrictEqual([
            'machine.unpinned',
            'machine.unpinned',
            'machine.unpinned',
        ]);
        expect(reached).toStrictEqual([]);
        expect(readFileSync(join(setup.path, 'ssh/known_hosts'), 'utf8')).toBe(
            `rebuild-old ${another}\n`,
        );
    });

    test.each(['running', 'stopped', 'bridged', 'moved', 'proof'])(
        'a %s failure stays unverified after reopen',
        async (step) => {
            // Given - the clone reuses a key, the second rename loses its reply, or proof fails after a fresh print
            const setup = await clone(step === 'moved' || step === 'proof' ? 'bridged' : step);
            const { technology, host, key, calls, path } = setup;
            if (step === 'moved') {
                const rename = technology.rename.bind(technology);
                technology.rename = async (context, from, to) => {
                    await rename(context, from, to);
                    if (to === 'dev') {
                        throw new Error('interrupted switch');
                    }
                };
            }
            if (step === 'proof') {
                key.rotate = true;
                host.keys = {
                    install: async () => await Promise.resolve([]),
                    prove: async () => {
                        await Promise.reject(new Error('proof failed'));
                    },
                };
            }
            const failed = await setup.rebuild();
            const { again, context, start } = reopen(setup);
            const before = technology.asked();
            const result = await start('dev');
            await again.spell(context);
            const [record] = await again.book.get(context, 'dev');
            const fleet = await again.machines(context);
            // Then - ordinary start cannot adopt either candidate, log in or bridge, and both disks remain recoverable
            expect(failed[2]).toContain(
                step === 'moved'
                    ? 'interrupted switch'
                    : step === 'proof'
                      ? 'proof failed'
                      : 'the replacement needs a new host key',
            );
            expect(result).toStrictEqual([2, '', 'machine.unpinned: dev: unverified replacement']);
            expect([
                technology.asked(),
                calls.includes('login'),
                technology.where('dev'),
            ]).toStrictEqual([before, false, '']);
            expect([
                record?.host_key,
                readFileSync(join(path, 'ssh/known_hosts'), 'utf8'),
            ]).toStrictEqual([undefined, `rebuild-old ${another}\n`]);
            expect(fleet.map((one) => [one.id, one.state, one.ephemeral])).toStrictEqual([
                ['dev', 'stopped', false],
                ['rebuild-old', 'stopped', false],
            ]);
        },
    );

    test('a verified replacement starts normally after reopen', async () => {
        // Given - the stopped replacement finished verification
        const setup = await clone('stopped');
        setup.key.rotate = true;
        const result = await setup.rebuild();
        const { start } = reopen(setup);
        const restarted = await start('dev');
        // Then - the mark was cleared and the key is read without a second rotation
        expect([result[2], restarted[2]]).toStrictEqual(['', '']);
        expect(setup.calls).toStrictEqual(['rotate', 'try-restart ssh.service', 'read', 'read']);
    });

    test.each(['running', 'bridged'])(
        'a failed renewal on a %s guest stops before pinning',
        async (power) => {
            // Given - the clone cannot generate a key
            const { rebuild, host, context, calls, key, technology } = await clone(power);
            key.failed = true;
            const result = await rebuild();
            const [record] = await host.book.get(context, 'dev');
            // Then - failure leaves both disks and never reaches a login
            expect(result[2]).toContain(
                'give the replacement its own SSH host key answered exit 1',
            );
            expect(calls).toStrictEqual(['rotate']);
            expect(record?.host_key).toBeUndefined();
            expect(technology.where('dev')).toBe('');
            expect(technology.asked().some((line) => line.startsWith('delete '))).toBe(false);
        },
    );

    test.each(['running', 'stopped', 'bridged'])(
        'a %s original alone keeps its pin when the clone still prints it',
        async (power) => {
            // Given - the same image leaves its inherited key even after renewal
            const { rebuild, host, context, technology, calls, path } = await clone(power);
            const result = await rebuild();
            const [replacement] = await host.book.get(context, 'dev');
            const [original] = await host.book.get(context, 'rebuild-old');
            const fleet = await host.machines(context);
            // Then - first read refuses before login or bridge and the two stopped disks are kept
            expect(result[2]).toContain('the replacement needs a new host key');
            expect([replacement?.host_key, original?.host_key]).toStrictEqual([undefined, another]);
            expect(fleet.map((one) => [one.id, one.state, one.ephemeral])).toStrictEqual([
                ['dev', 'stopped', false],
                ['rebuild-old', 'stopped', false],
            ]);
            expect([
                calls,
                technology.asked().filter((line) => line.startsWith('onto ')),
            ]).toStrictEqual([
                power === 'bridged'
                    ? ['rotate', 'read']
                    : ['rotate', 'try-restart ssh.service', 'read'],
                [],
            ]);
            expect([
                readFileSync(join(path, 'ssh/known_hosts'), 'utf8'),
                readFileSync(join(path, 'ssh/config'), 'utf8').includes('Host dev\n'),
            ]).toStrictEqual([`rebuild-old ${another}\n`, false]);
        },
    );

    test('a locked private clone keeps the first key through the second read', async () => {
        // Given - the locked guest is asked to remain behind the Mac
        const { rebuild, host, context, calls, key, technology } = await clone('bridged');
        const [record] = await host.book.get(context, 'dev');
        if (!record) {
            throw new Error('missing original');
        }
        await host.book.put(context, 'dev', written({ ...record, network: 'nat' }));
        key.rotate = true;
        const result = await rebuild();
        // Then - it proves the first pin and reads it back without rotating again
        expect(result[2]).toBe('');
        expect(calls).toStrictEqual(['rotate', 'read', 'login', 'read']);
        expect(technology.where('dev')).toBe('behind');
    });

    test.each(['running', 'bridged'])(
        'a %s same-image replacement renews its inherited key before the first read',
        async (power) => {
            // Given - the guest root command changes the inherited key
            const { rebuild, host, context, calls, path, key, technology } = await clone(power);
            key.rotate = true;
            const result = await rebuild();
            const [record] = await host.book.get(context, 'dev');
            // Then - only the fresh pin reaches the host and a bridge follows proof of login
            expect(result[2]).toBe('');
            expect(calls).toStrictEqual(
                power === 'bridged'
                    ? ['rotate', 'read', 'login']
                    : ['rotate', 'try-restart ssh.service', 'read'],
            );
            expect(record?.host_key).toBe(pinned);
            expect(technology.where('dev')).toBe(power === 'bridged' ? 'en0' : 'behind');
            expect(readFileSync(join(path, 'ssh/known_hosts'), 'utf8')).toBe(`dev ${pinned}\n`);
        },
    );
});
