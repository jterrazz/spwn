import { example } from '@spwn/extensions/example';
import { existsSync } from 'node:fs';

import type { Extension } from '../../../../extension/extension.ts';
import {
    homeFiles,
    hostFiles,
    keepRunning,
    runAsRoot,
    runOnMachine,
} from '../../../../extension/extension.ts';
import type { AdminPlan, Machine } from '../../../../extension/machine.ts';
import { writes } from '../../../../extension/vocabulary.ts';
import { background } from '../../../../kernel/confirmation/context.ts';
import { known } from '../../../../kernel/secret/value.ts';
import { newMachine } from '../../../__tests__/extensiontest/machine.adapter.ts';
import { keeps, notGranted, scoped, refused as unheld } from '../../../host/host.ts';

async function said(promise: Promise<unknown>): Promise<string> {
    try {
        await promise;
        return 'answered';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

function plain(name: string): string {
    return `extension.not-granted: example: the name ${JSON.stringify(name)}, which is no plain name`;
}

const warm: AdminPlan = { does: [writes('warm up', ['up']).asRoot()], name: 'warm' };

function declaring(more: Partial<Extension> = {}): Extension {
    return { ...example(), grants: [], ...more };
}

describe('scoped', () => {
    test('a reach to the machine is answered only for the grant the extension declares', async () => {
        // Given - the specimen with and without the grant to run on the machine
        const granted = declaring({ grants: [runOnMachine] });
        const ungranted = declaring();
        const machine = newMachine('dev', granted).answer('hi\n', 0, 'motd');

        // When - each asks the machine to run a command
        const ran = await scoped(granted, machine).run(background(), 'motd');
        const refused = await said(scoped(ungranted, machine).run(background(), 'motd'));

        // Then - the first is answered, the second is not granted, and the machine ran the first alone
        expect(ran).toStrictEqual({ exit: 0, output: 'hi\n' });
        expect(refused).toBe('extension.not-granted: example: run-on-machine');
        expect(machine.ran).toStrictEqual(['motd']);
    });

    test('a machine is asked to be kept running only with the grant `keep-running`, and without it nothing is said of it', async () => {
        // Given - the specimen with and without the grant, over one machine that runs
        const granted = declaring({ grants: [keepRunning] });
        const ungranted = declaring({ grants: [runOnMachine] });
        const machine = newMachine('dev', granted);

        // When - the one without the grant asks first, then the one with it
        const refused = await said(scoped(ungranted, machine).upheld(background(), true));
        const before = await scoped(granted, machine).upheld(background());
        const asked = await scoped(granted, machine).upheld(background(), true);

        // Then - the first is not granted and said nothing of the machine, the second has it kept
        expect([refused, before.word, asked.word]).toStrictEqual([
            'extension.not-granted: example: keep-running',
            '',
            'running',
        ]);
    });

    test('a command handed an input is run only with the grant to run on the machine', async () => {
        // Given - the specimen with and without the grant
        const granted = declaring({ grants: [runOnMachine] });
        const machine = newMachine('dev', granted).answer('hi\n', 0, 'motd');
        const input = known(new TextEncoder().encode('orchid'));

        // When - the one without it asks
        const refused = await said(
            scoped(declaring(), machine).runGiven(background(), input, 'motd'),
        );
        const untouched = [...machine.ran];
        await said(scoped(granted, machine).runGiven(background(), input, 'motd'));

        // Then - it is not granted, and the machine ran the other's alone
        expect(refused).toBe('extension.not-granted: example: run-on-machine');
        expect([untouched, machine.ran.length]).toStrictEqual([[], 1]);
    });

    test('the address of a machine is reached only with the grant to run on the machine, and without it the machine is never asked', async () => {
        // Given - the specimen with and without the grant, over a machine that writes down whose address it is asked
        const granted = declaring({ grants: [runOnMachine] });
        const ungranted = declaring();
        const asked: string[] = [];
        const address: Machine['address'] = async (_context, name) => {
            asked.push(name);
            return await Promise.resolve('192.168.64.7');
        };
        const machine = Object.assign(newMachine('dev', granted), { address });

        // When - each asks where dev runs
        const answered = await scoped(granted, machine).address(background(), 'dev');
        const refused = await said(scoped(ungranted, machine).address(background(), 'dev'));

        // Then - the first is answered, the second is not granted, and the machine was asked once
        expect([answered, refused, asked]).toStrictEqual([
            '192.168.64.7',
            'extension.not-granted: example: run-on-machine',
            ['dev'],
        ]);
    });

    test('the entries and histories an extension reaches are the kinds and histories it declares', async () => {
        // Given - the specimen, which declares the kind greeting and the history greetings
        const e = declaring();
        const handle = scoped(e, newMachine('dev', e));

        // When - it reaches those it declares, and others
        const shelf = await handle.entries(background(), 'greeting');
        const other = await said(handle.entries(background(), 'other'));
        await handle.remember(background(), 'greetings', '{"at":"now"}');
        const kept = await handle.history(background(), 'greetings');
        const unkept = await said(handle.history(background(), 'other'));
        const forgotten = await said(handle.remember(background(), 'other', '{}'));

        // Then - what it declares is answered, and each other is not granted
        expect(shelf.map((one) => one.name)).toStrictEqual(['hello']);
        expect([keeps(e, 'greetings'), kept]).toStrictEqual([2, ['{"at":"now"}']]);
        expect(other).toBe('extension.not-granted: example: the kind other');
        expect(unkept).toBe('extension.not-granted: example: the history other');
        expect(forgotten).toBe('extension.not-granted: example: the history other');
    });

    test('the home of the machine is reached only with the grant `host-files`', async () => {
        // Given - the specimen with and without the grant
        const granted = declaring({ grants: [hostFiles] });
        const ungranted = declaring();

        // When - each asks the machine for its home
        const reached = await said(scoped(granted, newMachine('dev', granted)).home(background()));
        const refused = await said(
            scoped(ungranted, newMachine('dev', ungranted)).home(background()),
        );

        // Then - the first reaches the machine, which has none, and the second is not granted
        expect(reached).toBe('extension.no-home: dev');
        expect(refused).toBe('extension.not-granted: example: host-files');
    });

    test('a file of the home is reached only with the grant `home-files`, in a folder the extension names, by one plain name', async () => {
        // Given - the specimen with the grant and a folder `cache`, and the same with no grant
        const granted = declaring({ grants: [homeFiles], home: ['cache'] });
        const handle = scoped(granted, newMachine('dev', granted));
        const ungranted = declaring();
        const without = scoped(ungranted, newMachine('dev', ungranted));

        // When - it reads and removes in that folder, in another, and by names that are no plain name
        const read = await said(handle.read(background(), 'cache', 'a.txt'));
        const removed = await said(handle.remove(background(), 'cache', 'a.txt'));
        const elsewhere = await said(handle.read(background(), 'other', 'a.txt'));
        const path = await said(handle.read(background(), 'cache', 'a/b'));
        const empty = await said(handle.remove(background(), 'cache', ''));
        const up = await said(handle.read(background(), 'cache', '..'));
        const here = await said(handle.read(background(), 'cache', '.'));
        const slashed = await said(handle.read(background(), 'cache', String.raw`a\b`));
        const nul = await said(handle.remove(background(), 'cache', 'a\0b'));
        const installed = await said(handle.installed(background(), '/usr/bin/tool'));
        const refused = await said(without.read(background(), 'cache', 'a.txt'));
        const unseen = await said(without.installed(background(), '/usr/bin/tool'));

        // Then - a reach it may make arrives at the machine, which holds no door, and every other is not granted
        const held = 'system.no-door: dev';
        const grant = 'extension.not-granted: example: home-files';
        expect([read, removed, installed]).toStrictEqual([held, held, held]);
        expect(elsewhere).toBe('extension.not-granted: example: the folder of the home other');
        expect([path, empty, up, here, slashed, nul]).toStrictEqual(
            ['a/b', '', '..', '.', String.raw`a\b`, 'a\0b'].map(plain),
        );
        expect([refused, unseen]).toStrictEqual([grant, grant]);
    });

    test('a plan is run as root only with the grant `run-as-root` and for a plan the extension declares', async () => {
        // Given - the specimen with the grant and one plan, and the same with no grant
        const granted = declaring({ admin: [warm], grants: [runAsRoot] });
        const handle = scoped(granted, newMachine('dev', granted));
        const ungranted = declaring({ admin: [warm] });
        const without = scoped(ungranted, newMachine('dev', ungranted));

        // When - it asks for the plan, for another, and the one without the grant asks for the plan
        const asked = await said(handle.root(background(), 'warm'));
        const other = await said(handle.root(background(), 'cool'));
        const refused = await said(without.root(background(), 'warm'));

        // Then - the plan it declares arrives at the machine's port, which refuses it, and the others are not granted
        expect(asked).toContain('system.root-refused');
        expect(other).toBe('extension.not-granted: example: the admin plan cool');
        expect(refused).toBe('extension.not-granted: example: run-as-root');
    });

    test('the repair of an extension refused names the file it is declared in, which is there', () => {
        // Given - the two refusals of an extension, and the specimen
        const declared = 'packages/extensions/<domain>/<name>/extension.ts';
        const file = declared.replace('<domain>', 'machines').replace('<name>', example().name);

        // Then - each names that file, and the specimen has one
        expect(unheld.repair).toContain(`\`${declared}\``);
        expect(notGranted.repair).toContain(`\`${declared}\``);
        expect(existsSync(new URL(`../../../../../../${file}`, import.meta.url))).toBe(true);
    });
});
