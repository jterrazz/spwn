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
