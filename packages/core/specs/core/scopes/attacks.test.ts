import { settled } from '@spwn/test/double';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { thisMac } from '../../../extension/machine.ts';
import { strict } from '../../../extension/strict.ts';
import { leaf } from '../../../kernel/configuration/place.ts';
import { given, withheld } from '../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../kernel/confirmation/context.ts';
import { plan } from '../../../machine/machinefile/contract/documents.ts';
import type { Fleet } from '../__setup__/machines.ts';
import { released } from '../__setup__/machines.ts';
import { pairedMac } from '../__setup__/paired.ts';
import {
    applied,
    file,
    gift,
    guards,
    kept,
    lay,
    manages,
    notes,
    planned,
    says,
    scoped,
    seen,
} from './__setup__/scoped.ts';

const encoder = new TextEncoder();
const dev = 'dev@20261130T000000Z';
const base = { name: 'base', recorded: false, running: false, whole: true };
const makes = { guests: { registry: 'base', resizes: true } };
const owner = 'only the owner, on this computer, changes what dev may do to machines';

function folder(on: Fleet, name: string): string {
    return join(on.home, leaf, 'vms/vms', name);
}

// value: a row as an earlier apply left it, for a creation and a disk.
function row(key: string, disk: string) {
    const document = {
        kind: 'machine-scopes',
        creation: key,
        disk,
        scopes: ['machines:manage'],
        protected: true,
        file,
        plan: '0123456789abcdef',
        at: '2026-11-30T00:00:00Z',
    };
    return { document: encoder.encode(JSON.stringify(document)), key, store: 'machine.scopes' };
}

afterEach(settled);

describe('attacks', () => {
    afterEach(released);

    test('a paired Mac that applies a file with both keys applies the rest and gives neither', async () => {
        // Given - a paired Mac, whose calls stand behind a yes
        const on = await scoped(`${manages}${guards}poem: hello\n`);
        await on.run('machinefile', 'follow', '--on', 'dev', file);
        const far = await pairedMac(on, given);

        // When - it plans the file and applies it
        const read = strict(await far('machinefile.plan', { machine: 'dev' }), plan);
        const done = await far('machinefile.apply', { machine: 'dev', seen: read.digest });

        // Then - the poem ran, both keys were left, and the plan said so
        expect(says(read)).toStrictEqual(['say hello']);
        expect(notes(read)).toContain(owner);
        expect(done).toContain('say hello');
        await expect(kept(on)).resolves.toStrictEqual([]);
    });

    test('a paired Mac cannot withdraw a scope either, by an apply or by an unfollow', async () => {
        // Given - dev holds both, and the lines left its file
        const on = await scoped(manages + guards);
        await applied(on);
        await on.run('machinefile', 'follow', '--on', 'dev', file);
        const before = await kept(on);
        lay(on, 'poem: hello\n');
        const far = await pairedMac(on, given);

        // When - a paired Mac applies the file, then asks dev to follow none
        const read = strict(await far('machinefile.plan', { machine: 'dev' }), plan);
        await far('machinefile.apply', { machine: 'dev', seen: read.digest });
        const unfollowed = await far('machinefile.unfollow', { machine: 'dev' });

        // Then - the apply left them, and the unfollow was refused
        expect(says(read)).toStrictEqual(['say hello']);
        expect(unfollowed).toContain(owner);
        await expect(kept(on)).resolves.toStrictEqual(before);
    });

    test('a run nobody watches gives nothing', async () => {
        // Given - a file with both keys, applied by a job, as `needs.fix` and the rules apply one
        const on = await scoped(`${manages}${guards}poem: hello\n`);
        const context = withheld(given(background()));
        const asks = async (name: string, input: object) =>
            await on.calls
                .find((one) => one.meta().name === name)
                ?.invoke(context, JSON.stringify({ machine: 'dev', machinefile: file, ...input }));

        // When - it plans and applies
        const read = strict(JSON.stringify(await asks('machinefile.plan', {})), plan);
        const applies = asks('machinefile.apply', { seen: read.digest });

        // Then - the plan says neither is given, and the apply itself waits for a person
        await expect(applies).rejects.toThrow('confirmation.needed');
        expect(notes(read)).toContain(owner);
        await expect(kept(on)).resolves.toStrictEqual([]);
    });

    test('a rename keeps the row of the same machine', async () => {
        // Given - dev holds both
        const on = await scoped(manages + guards, [{ name: 'dev', running: false }]);
        await applied(on);

        // When - it is renamed
        const [exit] = await on.run('machines', 'edit', 'dev', '--name', 'studio', '--yes');

        // Then - the row stays under the same creation
        expect([exit, await kept(on)]).toStrictEqual([0, [[dev, ['machines:manage'], true]]]);
    });

    test('a machine deleted and made again under its name, from the same file, holds nothing', async () => {
        // Given - dev holds both
        const on = await scoped(
            manages + guards,
            [{ name: 'dev', running: false, whole: true }, base],
            makes,
        );
        await applied(on);

        // When - it is deleted, then made again from that file
        const [gone] = await on.run('machines', 'delete', 'dev', '--confirm', 'dev');
        const after = await kept(on);
        const [made, , said] = await on.run(
            'machines',
            'create',
            'dev',
            '--image',
            'base',
            '--from',
            file,
        );
        const read = await planned(on);

        // Then - the row went with it, and the new dev could only look
        expect([gone, after, made, said, await kept(on)]).toStrictEqual([0, [], 0, '', []]);
        expect(says(read)[0]).toContain(gift);
    });

    test('a plan read of a machine gives nothing to the one made again under its name', async () => {
        // Given - the plan of dev, which is then deleted and made again from the same file
        const on = await scoped(
            manages + guards,
            [{ name: 'dev', running: false, whole: true }, base],
            makes,
        );
        const { digest } = await planned(on);
        await on.run('machines', 'delete', 'dev', '--confirm', 'dev');
        await on.run('machines', 'create', 'dev', '--image', 'base', '--from', file);

        // When - the file is applied under the first plan
        const [exit, , said] = await seen(on, digest);

        // Then - it is refused, and the new dev has neither
        expect([exit === 0, await kept(on)]).toStrictEqual([false, []]);
        expect(said).toContain('machinefile.plan-changed');
    });

    test('a row another creation left under the same name matches nothing', async () => {
        // Given - the row of an earlier dev, which a delete could not forget
        const planted = [row('dev@20250101T000000Z', '1/2/3/4/5')];
        const on = await scoped(manages, undefined, { planted });

        // When - the file is planned
        const read = await planned(on);

        // Then - dev could only look
        expect(says(read)[0]).toContain(gift);
    });

    test('a row of the same second over another disk gives nothing', async () => {
        // Given - a row with the creation of dev, and the disk of another
        const on = await scoped(manages, undefined, { planted: [row(dev, '1/2/3/4/5')] });

        // When - the file is planned
        const read = await planned(on);

        // Then - dev could only look
        expect(says(read)[0]).toContain(gift);
    });

    test('a disk that is not the one Spwn made is given nothing', async () => {
        // Given - the disk of dev was replaced by hand
        const on = await scoped(manages);
        const disk = join(folder(on, 'dev'), 'disk.img');
        writeFileSync(`${disk}.other`, readFileSync(disk));
        rmSync(disk);
        writeFileSync(disk, '');

        // When - the file is planned and applied
        const read = await planned(on);
        const [exit] = await applied(on);

        // Then - no line gives a scope, and the plan says why
        expect([says(read), exit, await kept(on)]).toStrictEqual([[], 0, []]);
        expect(notes(read)).toContain(
            'no scope is given to dev: Spwn cannot tell that its disk is',
        );
    });

    test('a scope is withdrawn from a machine whose disk cannot be told', async () => {
        // Given - dev holds both, then its mark is gone
        const on = await scoped(manages + guards);
        await applied(on);
        rmSync(join(folder(on, 'dev'), '.spwn-guest'));
        lay(on, guards);

        // When - the scope leaves the file
        const [exit] = await applied(on);

        // Then - it is gone, and the protection stands
        expect([exit, await kept(on)]).toStrictEqual([0, [[dev, [], true]]]);
    });

    test('a clone made by hand is no machine of Spwn', async () => {
        // Given - a guest beside dev that no record names
        const on = await scoped(manages, [
            { name: 'dev', running: true },
            { name: 'copy', recorded: false, running: true },
        ]);

        // When - the file is planned on it
        const [exit] = await on.run('machinefile', 'plan', '--on', 'copy', file);

        // Then - it is refused, and nothing is kept
        expect([exit === 0, await kept(on)]).toStrictEqual([false, []]);
    });

    test('a row that cannot be read gives nothing and still protects', async () => {
        // Given - a damaged row of dev
        const document = encoder.encode('{"kind":"machine-scopes"');
        const planted = [{ document, key: dev, store: 'machine.scopes' }];
        const on = await scoped('poem: hello\n', undefined, { planted });

        // When - a file with neither key is planned, applied, and planned again
        const read = await planned(on);
        const [exit] = await applied(on);

        // Then - both are said, and the damaged row is gone
        expect(says(read)[0]).toContain('dev may only look at machines');
        expect(says(read)[1]).toContain('dev is no longer protected');
        const rows = await on.rows();
        expect([exit, rows.filter((one) => one.store === 'machine.scopes')]).toStrictEqual([0, []]);
    });

    test('a reset keeps the rows, and a fresh start says it empties them', async () => {
        // Given - dev holds both
        const on = await scoped(manages + guards);
        await applied(on);

        // When - what Spwn fills again is emptied, and a fresh start is asked
        const [exit] = await on.run('memory', 'reset', '--confirm', 'reset');
        const { 2: fresh } = await on.run('memory', 'reset', '--fresh');

        // Then - the row stands, and the question names both
        expect([exit, await kept(on)]).toStrictEqual([0, [[dev, ['machines:manage'], true]]]);
        expect(fresh).toContain('scopes and protections');
    });

    test('the computer itself is given nothing by a file', async () => {
        // Given - a file with both keys
        const on = await scoped(manages + guards, undefined, { mac: true });

        // When - it is planned on This Mac
        const [exit, out] = await on.run('machinefile', 'plan', '--on', thisMac, file);

        // Then - nothing is planned for it, and both are said
        const read = strict(out, plan);
        expect([exit, says(read)]).toStrictEqual([0, []]);
        expect(notes(read)).toContain('This Mac is given no scope by a file');
        expect(notes(read)).toContain('This Mac is not protected by a file');
    });
});
