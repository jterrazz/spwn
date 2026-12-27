import { settled } from '@spwn/test/double';
import { join } from 'node:path';

import { lay } from '../__setup__/laid.ts';
import { released } from '../__setup__/machines.ts';
import { covered, create, file, pressing, preview, written } from './__setup__/pressing.ts';
import type { Covered, Pressing } from './__setup__/pressing.ts';

afterEach(settled);

// value: what apt prints of an install that brings `tool` and a newer copy of a package of the image.
const replaces =
    'The following NEW packages will be installed:\n   tool (1.0)\nThe following packages will be upgraded:\n   libtool (0.9 => 1.0)\n';
const named =
    'apt can also replace libtool 0.9 with 1.0: what this install brings needs it, and Spwn did not install it';
const doubt =
    'apt did not say what else this install would replace: it may replace copies Spwn did not install';

// value: what apt prints when it would have to remove packages and is told never to, in the words of a real one.
const removes =
    'The following additional packages will be installed:\n   libtool (1.0)\nThe following packages will be REMOVED:\n   old-tool (1.0)\n   other-tool* (1.0)\nThe following NEW packages will be installed:\n   tool (1.0)\n0 upgraded, 2 newly installed, 2 to remove and 0 not upgraded.\n';

// value: the plan of a machine just made from a preview, held to it, whose apt ends its dry run so.
async function pressed(exit: number, output: string): Promise<Pressing & { said: Covered }> {
    const world = await pressing();
    lay(join(world.on.project, file), "image: '@studio/ubuntu-24.04'\nplugins: [tool]\n");
    world.guest.dry = { errors: '', exit, output };
    const { digest } = await preview(world.on);
    await create(world.on, digest);
    return { ...world, said: await covered(world.on, digest) };
}

// invariant: a machine this press made holds no copy of a person, so what an install replaces there is its image's: the
// plan names it and stays covered. A package that would have to go, or a machine of another press, is not.
describe('replaced', () => {
    afterEach(released);

    test('a preview says nothing of what an install would replace, and can be covered', async () => {
        // Given - the composed core with no machine

        // When - a file that installs with apt is previewed
        const { on } = await pressing();
        const said = await preview(on);

        // Then - it can be covered, and holds no notice
        expect([said.coverable, 'notices' in said]).toStrictEqual([true, false]);
    });

    test('a new machine whose image holds a package the install replaces is covered, and the plan and the apply name it', async () => {
        // Given - a machine just made with a preview, whose apt would replace a package of its image
        const { on, said } = await pressed(0, replaces);

        // When - the plan is applied by its own digest
        const apply = ['machinefile', 'apply', '--on', 'dev', '--seen', said.plan.digest, '--yes'];
        const [exit, out, told] = await on.run(...apply);

        // Then - it was covered with no difference, and both answers name the package
        expect(said).toMatchObject({ changes: [], covered: true, differences: [] });
        expect(said.plan.notices).toStrictEqual([{ key: 'plugins', says: named }]);
        expect([exit, told, out.includes(named)]).toStrictEqual([0, '', true]);
    });

    test('a new machine whose apt would have to remove a package is not covered, and each one is named', async () => {
        // Given - a machine just made with a preview, whose apt refuses an install that removes two packages

        // When - its plan is held to the preview
        const { said } = await pressed(100, removes);

        // Then - it is outside the preview, for that reason alone
        expect([said.covered, said.changes.map((one) => one.kind)]).toStrictEqual([
            false,
            ['notice'],
        ]);
        expect(said.differences[0]).toContain('apt would have to remove old-tool, other-tool for');
    });

    test.each([
        ['fails', 100],
        ['ends with no word', 0],
    ])(
        'a dry run that %s leaves the plan covered, its steps as they were and its doubt said',
        async (_how, exit) => {
            // Given - the steps of the same press when apt answers
            const { said: whole } = await pressed(0, replaces);

            // When - the dry run says nothing that can be read
            const { said } = await pressed(exit, '');

            // Then - it is covered by the same steps, and the doubt is said
            expect([said.covered, said.differences]).toStrictEqual([true, []]);
            expect(said.plan.steps).toStrictEqual(whole.plan.steps);
            expect(said.plan.notices).toStrictEqual([{ key: 'plugins', says: doubt }]);
        },
    );

    // invariant: a person who reads the refusal alone learns what the steps that ran may have replaced: `setup`, whose
    // script the guest refuses, comes after `tool`.
    test.each([
        ['names the package it may have replaced', replaces, named],
        ['says the doubt of its dry run', '', doubt],
    ])('an apply that fails after an install %s', async (_what, output, says) => {
        // Given - a machine whose apt installs a tool, and whose next step is refused
        const { guest, on } = await pressing();
        guest.dry = { errors: '', exit: 0, output };
        lay(join(on.project, file), written);
        await create(on, '');
        const [, planned] = await on.run('machinefile', 'plan', '--on', 'dev');

        // When - the whole file is applied
        const seen = /"digest":"(?<digest>[0-9a-f]+)"/u.exec(planned)?.groups?.digest ?? '';
        const [exit, , told] = await on.run(
            'machinefile',
            'apply',
            '--on',
            'dev',
            '--seen',
            seen,
            '--yes',
        );

        // Then - it is refused, and its refusal holds the sentence once
        expect([exit, told.split(':')[0]]).toStrictEqual([1, 'machinefile.step-failed']);
        expect(told.split(says)).toHaveLength(2);
    });

    test.each([
        ['install was stopped says what it may have replaced', 'apt-get install', 2],
        ['refresh of the lists was refused says nothing of it', 'apt-get update', 1],
    ])('an apply whose %s', async (_what, fails, parts) => {
        // Given - a machine whose apt would replace a package of its image, and refuses that command
        const { guest, on, said } = await pressed(0, replaces);
        guest.fails = fails;

        // When - the plan is applied by its own digest
        const apply = ['machinefile', 'apply', '--on', 'dev', '--seen', said.plan.digest, '--yes'];
        const [exit, , told] = await on.run(...apply);

        // Then - it is refused, and names the package only when the install had started
        expect([exit, told.split(':')[0]]).toStrictEqual([1, 'machinefile.step-failed']);
        expect(told.split(named)).toHaveLength(parts);
    });

    test('on a machine no preview made, the replaced package is said and is a difference', async () => {
        // Given - a machine made with no preview, whose apt would replace a package it holds
        const { guest, on } = await pressing();
        guest.dry = { errors: '', exit: 0, output: replaces };
        const { digest } = await preview(on);
        await create(on, '');

        // When - its plan is held to the preview all the same
        const said = await covered(on, digest);

        // Then - the plan names it, and it is one of the differences
        expect(said.plan.notices).toStrictEqual([{ key: 'plugins', says: named }]);
        expect(said.changes.map((one) => one.kind)).toStrictEqual(['press', 'notice']);
        expect(said.covered).toBe(false);
    });
});
