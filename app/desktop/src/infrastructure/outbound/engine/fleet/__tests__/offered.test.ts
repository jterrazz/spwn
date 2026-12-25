import { describe, expect, test } from 'vitest';

import type { Call } from '../../../../../application/fleet/model.ts';
import { actsOf } from '../../watched.ts';
import { engineFleet } from '../fleet.ts';
import { changed, clock, FLEET, heard, holding, last, line, valueOf } from './bench.ts';
import { passed, told } from './told.ts';

const yes = { kind: 'yes' } as const;

async function refused(call: Call, failure: object) {
    const { engine, fleet } = told();
    const run = fleet.run(call, yes);
    engine.of(call.name)[0]?.tell(line({ failure }));
    return await run;
}

const image = (name: string) => ({ name, state: 'here', system: 'darwin' });

// value: a window whose acts are wired, on an engine that listed its images once.
function listing(...names: string[]) {
    const engine = holding();
    const fleet = engineFleet({ acts: actsOf(), timer: clock(), transport: engine.transport });
    heard(fleet.devices);
    engine.of('machines.list')[0]?.tell(line({ answer: FLEET }));
    const reads = heard(fleet.images);
    engine.of('images.list')[0]?.tell(line({ answer: { images: names.map(image) } }));
    return { engine, fleet, reads };
}

describe('offered', () => {
    test('a skill that was not placed is named with its agent and its machine, and is tried again on that machine', async () => {
        // Given - an apply whose skill could not be cloned
        const ran = await refused(
            { inputs: { machines: ['m1'], seen: ['6f5f'] }, name: 'machinefile.apply' },
            {
                code: 'machinefile.step-failed',
                subject:
                    '@spwn/office-skills: place the skill review for claude in ~/.claude/skills/review, from example/skills at main (exit 128); plugins: 2 step(s) after it not run',
                when: 'a step failed',
            },
        );

        // Then - what failed, what to check, and a retry that reads its plan again
        expect(ran).toStrictEqual({
            kind: 'refused',
            offer: {
                call: { inputs: { machines: ['m1'] }, name: 'machinefile.apply' },
                verb: 'Try again…',
            },
            said: 'The skill review was not installed for claude on domekitchen-linux. Check that domekitchen-linux can reach the internet, then try again.',
        });
    });

    test('a start refused after an interrupted one offers the stop that frees it', async () => {
        // Given - a machine an engine left in the middle of its start
        const ran = await refused(
            { inputs: { name: 'm2' }, name: 'machines.start' },
            {
                code: 'machine.interrupted',
                repair: 'run `spwn machines stop <machine> --yes`',
                subject: 'tmp-bench9',
                when: 'Spwn ended in the middle of an earlier start',
            },
        );

        // Then - the engine's reason, no command to type, and the stop
        expect(ran).toStrictEqual({
            kind: 'refused',
            offer: { call: { inputs: { names: ['m2'] }, name: 'machines.stop' }, verb: 'Stop it…' },
            said: 'Spwn ended in the middle of an earlier start of tmp-bench9. Stop it, then start it again.',
        });
    });

    test('an update with no room says both sizes and offers to delete the image first', async () => {
        // Given - a Mac with no room for the new copy beside the old one
        const subject =
            'macos: the new copy may take up to 60 GB beside the old one, and 41 GB are free. A smaller one might have fitted';
        const ran = await refused(
            { inputs: { image: 'macos' }, name: 'images.update' },
            { code: 'image.no-room', repair: 'free disk space', subject, when: 'no room' },
        );

        // Then - one line of fact, and the choice
        expect(ran).toStrictEqual({
            kind: 'refused',
            offer: {
                call: { inputs: { image: 'macos' }, name: 'images.delete' },
                verb: 'Delete the image first…',
            },
            said: 'Not updated: the new copy of macos needs up to 60 GB, and 41 GB are free.',
        });
    });

    test.each([
        ['build-dev', 'the unfinished build of dev'],
        ['next-macos', 'the new copy of macos'],
    ])('an update held by %s offers to look at it, then to delete it', async (left, said) => {
        // Given - what an earlier act left, which Spwn cannot prove it made
        const ran = await refused(
            { inputs: { image: 'macos' }, name: 'images.update' },
            {
                code: 'image.build-left',
                repair: `run \`spwn images delete ${left} --confirm ${left}\` at a terminal`,
                when: 'an earlier one is in the way',
            },
        );

        // Then - the deletion of that guest alone, with no answer to its doubt yet
        expect(ran).toStrictEqual({
            kind: 'refused',
            offer: {
                call: { inputs: { image: left }, name: 'images.delete' },
                verb: 'Delete it…',
            },
            said: `Nothing changed: ${said} is in the way, and Spwn cannot be sure it made it.`,
        });
    });

    test('a guest in the way that is not Spwn’s is left to its owner, with no button', async () => {
        // Given - a refusal whose way out is by hand
        const ran = await refused(
            { inputs: { image: 'macos' }, name: 'images.update' },
            {
                code: 'image.build-left',
                repair: 'renaming that guest, or deleting it yourself, with Tart',
                subject: 'the guest next-macos is there, and no record says Spwn made it',
                when: 'an earlier one is in the way',
            },
        );

        // Then - what is there, and what its owner can do
        expect(ran).toStrictEqual({
            kind: 'refused',
            said: 'Nothing changed: the guest next-macos is there, and no record says Spwn made it. Rename or delete that guest with Tart, then try again.',
        });
    });

    test('a guest in the way that is not Spwn’s is freed by the command the engine says', async () => {
        // Given - a refusal that gives the whole command
        const command = 'TART_HOME=~/.local/share/spwn/vms tart delete next-macos';
        const ran = await refused(
            { inputs: { image: 'macos' }, name: 'images.update' },
            {
                code: 'image.build-left',
                repair: `renaming that guest with Tart, or deleting it for good with \`${command}\``,
                subject: 'the guest next-macos is there, and no record says Spwn made it',
                when: 'an earlier one is in the way',
            },
        );

        // Then - it is said as it is
        expect(ran).toStrictEqual({
            kind: 'refused',
            said: `Nothing changed: the guest next-macos is there, and no record says Spwn made it. You can free its name by renaming that guest with Tart, or deleting it for good with \`${command}\`, then try again.`,
        });
    });

    test.each(['images.delete', 'images.update'])(
        '%s refused with nothing to type keeps the way out the engine names',
        async (name) => {
            // Given - a doubt with no mark, and the command that works
            const repair = 'run `spwn images delete macos --confirm macos` at a terminal';
            const ran = await refused(
                { inputs: { image: 'macos' }, name },
                { code: 'image.unproved', repair, when: 'Spwn cannot tell' },
            );

            // Then - that command, and no other advice
            expect(ran.said).toContain('spwn images delete macos --confirm macos');
            expect(ran.said).not.toContain('Tart');
        },
    );

    test('a plan that changed is read again', async () => {
        // Given - an apply whose plan changed since it was read
        const { engine, fleet } = told();
        const run = fleet.run(
            { inputs: { machines: ['m1'], seen: ['6f5f'] }, name: 'machinefile.apply' },
            yes,
        );
        engine.of('machinefile.apply')[0]?.tell(
            line({
                failure: {
                    code: 'machinefile.plan-changed',
                    repair: 'read it with `spwn machinefile plan`',
                    subject: '6f5f',
                    when: 'the plan changed since it was read',
                },
            }),
        );

        // Then - no digest, and one press reads it again
        await expect(run).resolves.toStrictEqual({
            kind: 'refused',
            offer: {
                call: { inputs: { machines: ['m1'] }, name: 'machinefile.apply' },
                verb: 'Plan again',
            },
            said: 'The plan for domekitchen-linux changed since you read it. Nothing ran.',
        });
    });

    test('a plan that changed after a machine was done is read again for the machines left alone', async () => {
        // Given - an apply on two machines, the first of them done, and the plan of the second changed
        const { engine, fleet } = told();
        const run = fleet.run(
            {
                inputs: { machines: ['m1', 'm2'], seen: ['6f5f', '0a1b'] },
                name: 'machinefile.apply',
            },
            yes,
        );
        engine.of('machinefile.apply')[0]?.tell(line({ answer: {} }));
        await passed();
        engine.of('machinefile.apply')[1]?.tell(
            line({
                failure: {
                    code: 'machinefile.plan-changed',
                    subject: '0a1b',
                    when: 'the plan changed since it was read',
                },
            }),
        );

        // Then - the one done is not asked again
        await expect(run).resolves.toMatchObject({
            completed: 1,
            offer: {
                call: { inputs: { machines: ['m2'] }, name: 'machinefile.apply' },
                verb: 'Plan again',
            },
        });
    });

    test('any other refusal offers nothing', async () => {
        // Given - an image a machine is being made from
        const ran = await refused(
            { inputs: { image: 'macos' }, name: 'images.update' },
            { code: 'image.running', when: 'a machine is made from it now' },
        );

        // Then - the engine's reason alone
        expect(ran).toStrictEqual({ kind: 'refused', said: 'A machine is made from it now.' });
    });

    test('an image deleted by its typed name leaves the list, and can be fetched again', async () => {
        // Given - two images, one deleted by its name
        const { engine, fleet, reads } = listing('macos', 'dev');
        const call = { inputs: { image: 'macos' }, name: 'images.delete' };
        const run = fleet.run(call, { kind: 'typed', name: 'macos' });
        const [asked] = engine.of('images.delete');
        asked?.tell(line({ answer: { name: 'macos' } }));
        const ran = await run;
        await changed(engine, 'images.list', { answer: { images: [image('dev')] } });

        // Then - the engine is given the name typed, and the list it tells is drawn
        expect(asked).toMatchObject({ word: { target: 'macos', typed: 'macos' } });
        expect(valueOf(last(reads)).map((one) => one.name)).toStrictEqual(['dev']);
        expect(ran).toStrictEqual({
            kind: 'done',
            offer: {
                call: { inputs: { image: 'macos' }, name: 'images.update' },
                verb: 'Fetch it again…',
            },
            said: 'Deleted macos',
        });
    });

    test('a guest an interrupted build left is deleted for good', async () => {
        // Given - the leftover of a build
        const { engine, fleet } = listing('dev');
        const call = { inputs: { image: 'build-dev' }, name: 'images.delete' };
        const run = fleet.run(call, { kind: 'typed', name: 'build-dev' });
        engine.of('images.delete')[0]?.tell(line({ answer: { name: 'build-dev' } }));

        // Then - there is nothing to fetch again
        await expect(run).resolves.toStrictEqual({ kind: 'done', said: 'Deleted build-dev' });
    });
});
