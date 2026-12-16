import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import { written } from '../../../internal/infrastructure/own/record.ts';
import { rebuilding } from '../../__setup__/rebuilding.ts';
import { cleaned, fresh } from '../__setup__/copying.ts';
import { another } from '../__setup__/owned.ts';

afterAll(cleaned);

describe('safety', () => {
    test('a stopped machine boots with the same mount and ends stopped before the old disk is removed', async () => {
        // Given - a stopped machine with one shared folder
        const { host, context, rebuild, technology } = rebuilding();
        const [files, path] = await fresh();
        mkdirSync(join(path, 'work'));
        host.home = async () => await Promise.resolve({ files, path, account: '' });
        const [old] = await host.book.get(context, 'dev');
        if (!old) {
            throw new Error('missing record');
        }
        await host.book.put(context, 'dev', written({ ...old, mounts: ['work'] }));
        const result = await rebuild();
        const fleet = await host.machines(context);
        const journal = technology.asked();
        // Then - the mount was validated and used and the original survived until shutdown
        expect(result[0]).toBe(0);
        expect(fleet.map((one) => one.state)).toStrictEqual(['stopped']);
        expect(journal.filter((line) => /^(?:boot|stop|delete) /u.test(line))).toStrictEqual([
            `boot dev share ${path}/work work`,
            'stop dev',
            'delete rebuild-old',
        ]);
    });

    test('a machine named as an image is never cloned', async () => {
        // Given - the file names the original disk as its source
        const { answers, rebuild, technology } = rebuilding();
        answers.image = 'dev';
        const result = await rebuild();
        // Then - it was refused before any write
        expect([result[2], technology.asked()]).toStrictEqual(['machine.no-image: dev', []]);
    });

    test('an unchanged key refuses the switch with both disks present', async () => {
        // Given - the replacement prints the previous key
        const { technology, host, context, rebuild } = rebuilding(false, another);
        technology.answers('/bin/cat', { exit: 0, output: another });
        const result = await rebuild();
        const fleet = await host.machines(context);
        // Then - the original remains recoverable
        expect(result[2]).toContain('the replacement needs a new host key');
        expect(fleet.map((one) => one.id)).toStrictEqual(['dev', 'rebuild-old']);
    });

    test('a failed resize rolls back only the half-made disk', async () => {
        // Given - the replacement cannot be sized
        const { technology, host, context, rebuild } = rebuilding(true);
        technology.resize = async () => {
            await Promise.reject(new Error('resize failed'));
        };
        const result = await rebuild();
        const fleet = await host.machines(context);
        // Then - the running original was never stopped
        expect(result[2]).toContain('machine.host-failed');
        expect(fleet.map((one) => [one.id, one.state])).toStrictEqual([['dev', 'running']]);
        expect(technology.asked()).toStrictEqual(['create rebuild-new base', 'delete rebuild-new']);
    });
});
