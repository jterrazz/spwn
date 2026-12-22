import { describe, expect, test } from 'vitest';

import type { Call } from '../../../../../application/fleet/model.ts';
import { actsOf } from '../../watched.ts';
import { engineFleet } from '../fleet.ts';
import { clock, FLEET, heard, holding, last, line, valueOf } from './bench.ts';
import { told } from './told.ts';

const yes = { kind: 'yes' } as const;

async function refused(call: Call, failure: object) {
    const { engine, fleet } = told();
    const run = fleet.run(call, yes);
    engine.of(call.name)[0]?.tell(line({ failure }));
    return await run;
}

// value: the refusal of a guest nothing can tell, as the engine writes it.
const doubt = (command: string) => ({
    code: 'image.unproved',
    repair: `try \`${command}\` if nothing of yours is in it, or rename that guest with Tart first, to keep it`,
    subject:
        "macos: Spwn kept no identity of the guest it made there, so the guest macos may not be Spwn's. It would go for good with its disk of 50 GB",
    when: 'Spwn cannot tell whether it made that guest, so it deletes nothing until the name is typed for that',
});

const image = (name: string) => ({ name, state: 'here', system: 'darwin' });

// value: a window whose acts are wired, on an engine that listed its images once.
function listing(...names: string[]) {
    const engine = holding();
    const fleet = engineFleet({ acts: actsOf(), timer: clock(), transport: engine.transport });
    heard(fleet.devices);
    engine.of('machines.watch')[0]?.tell(line({ each: FLEET }));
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
            said: 'The skill review was not installed for claude on development-linux. Check that development-linux can reach the internet, then try again.',
        });
    });

    test('a start refused after an interrupted one offers the stop that frees it', async () => {
        // Given - a machine an engine left in the middle of its start
        const ran = await refused(
            { inputs: { name: 'm2' }, name: 'machines.start' },
            {
                code: 'machine.interrupted',
                repair: 'run `spwn machines stop <machine> --yes`',
                subject: 'tmp-bench4',
                when: 'Spwn ended in the middle of an earlier start',
            },
        );

        // Then - the engine's reason, no command to type, and the stop
        expect(ran).toStrictEqual({
            kind: 'refused',
            offer: { call: { inputs: { names: ['m2'] }, name: 'machines.stop' }, verb: 'Stop it…' },
            said: 'Spwn ended in the middle of an earlier start of tmp-bench4. Stop it, then start it again.',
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
        ['images.delete', 'images delete macos --confirm macos', 'images.delete'],
        ['images.update', 'images delete macos --confirm macos', 'images.delete'],
        ['images.update', 'images update macos', 'images.update'],
    ])('%s of a doubtful guest offers what `%s` does, once', async (name, command, offered) => {
        // Given - the engine's own refusal, then the same one of the act its offer asks
        const call = { inputs: { image: 'macos' }, name };
        const failure = doubt(`spwn ${command} --unproved macos`);
        const first = await refused(call, failure);
        const again = await refused({ ...call, unproved: true }, failure);

        // Then - an act on that image which says the doubt, and nothing new the second time
        expect(first).toMatchObject({
            offer: { call: { inputs: { image: 'macos' }, name: offered, unproved: true } },
            said: 'Nothing changed: Spwn cannot tell whether it made macos. Its disk is 50 GB.',
        });
        expect(again).toStrictEqual({
            kind: 'refused',
            said: 'Nothing changed: even with its name typed, Spwn cannot tell whether it made macos. Its disk is 50 GB. Rename or delete that guest with Tart, then try again.',
        });
    });

    test.each([
        ['another image', 'dev', 'spwn images delete macos --confirm macos'],
        ['a copy of it', 'macos', 'spwn images delete next-macos --confirm next-macos'],
        ['a build', 'macos', 'spwn images build machines/macos.yaml'],
    ])('a doubt that names %s says what to do, with no button', async (_what, asked, command) => {
        // Given - a refusal the act of the window does not answer
        const ran = await refused(
            { inputs: { image: asked }, name: 'images.update' },
            doubt(command),
        );

        // Then - the guest, its disk and the command, and no name to type nowhere
        expect(ran).not.toHaveProperty('offer');
        expect(ran.said).toMatch(
            /^Nothing changed: .* made (?:next-)?macos\. Its disk is 50 GB\./u,
        );
        expect(ran).toMatchObject({ command });
        expect(ran.said).toMatch(/run this in a terminal:$/u);
        expect(ran.said).not.toContain('typed');
    });

    test('a doubt with no way out of its own says what to do with its guest', async () => {
        // Given - a refusal that names neither a disk nor a command
        const ran = await refused(
            { inputs: { image: 'macos' }, name: 'images.update' },
            { code: 'image.unproved', when: 'until the name is typed for that' },
        );

        // Then - what is left to do
        expect(ran).toStrictEqual({
            kind: 'refused',
            said: 'Nothing changed: Spwn cannot tell whether it made macos. Rename or delete that guest with Tart, then try again.',
        });
    });

    test('any other refusal offers nothing', async () => {
        // Given - an image a machine is being made from
        const ran = await refused(
            { inputs: { image: 'macos' }, name: 'images.update' },
            { code: 'image.running', when: 'a machine is made from it now' },
        );

        // Then - the engine's reason alone
        expect(ran).toStrictEqual({ kind: 'refused', said: 'a machine is made from it now' });
    });

    test('an image deleted by its typed name leaves the list, and can be fetched again', async () => {
        // Given - two images, one deleted by its name
        const { engine, fleet, reads } = listing('macos', 'dev');
        const call = { inputs: { image: 'macos' }, name: 'images.delete' };
        const run = fleet.run(call, { kind: 'typed', name: 'macos' });
        const [asked] = engine.of('images.delete');
        asked?.tell(line({ answer: { name: 'macos' } }));
        const ran = await run;
        engine.of('images.list')[1]?.tell(line({ answer: { images: [image('dev')] } }));

        // Then - the engine is given the name typed, and the list is read again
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
