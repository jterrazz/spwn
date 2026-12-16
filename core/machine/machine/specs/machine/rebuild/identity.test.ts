import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { written } from '../../../internal/infrastructure/own/record.ts';
import { rebuilding } from '../../__setup__/rebuilding.ts';
import { cleaned, fresh } from '../__setup__/copying.ts';
import { another, pinned, sudoer } from '../__setup__/owned.ts';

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
    const key = { current: another, rotate: false };
    technology.inside = async (_guest, words) => {
        let output = '';
        if (
            words.includes('/bin/sh') &&
            words.some((word) => word.includes('/usr/bin/ssh-keygen'))
        ) {
            calls.push('rotate');
            if (key.rotate) {
                key.current = pinned;
            }
        }
        if (words.includes('/bin/cat')) {
            calls.push('read');
            output = key.current;
        }
        return await Promise.resolve({ exit: 0, output });
    };
    return { ...setup, key, calls, path };
}

describe('identity', () => {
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
            ]).toStrictEqual([['rotate', 'read'], []]);
            expect([
                readFileSync(join(path, 'ssh/known_hosts'), 'utf8'),
                readFileSync(join(path, 'ssh/config'), 'utf8').includes('Host dev\n'),
            ]).toStrictEqual([`rebuild-old ${another}\n`, false]);
        },
    );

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
                power === 'bridged' ? ['rotate', 'read', 'login'] : ['rotate', 'read'],
            );
            expect(record?.host_key).toBe(pinned);
            expect(technology.where('dev')).toBe(power === 'bridged' ? 'en0' : 'behind');
            expect(readFileSync(join(path, 'ssh/known_hosts'), 'utf8')).toBe(`dev ${pinned}\n`);
        },
    );
});
