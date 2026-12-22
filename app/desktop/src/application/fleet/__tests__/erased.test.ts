import { describe, expect, test } from 'vitest';

import { actOf } from '../acts.ts';
import { servedOf } from '../read.ts';
import type { View } from '../viewed.ts';
import { call, engine } from './engine.ts';

const every = (): boolean => true;
const deleting = (image: string) => actOf(call('images.delete', { image }), engine, every);

describe('erased', () => {
    test('the delete of an image says that none is left if it cannot be fetched again', () => {
        // Given - an image built from the Library
        const act = deleting('dev');

        // Then - its name is typed, and the risk is said
        expect(act).toMatchObject({ danger: true, title: 'Delete dev?', typed: 'dev' });
        expect(act.body).toBe(
            'If it cannot be fetched or built again, no image is left. Machines already made keep their own disks.',
        );
    });

    test('under a name Spwn fetches, a guest made by hand is said to go too', () => {
        // Given - a name this build fetches
        const { body } = deleting('macos');

        // Then - both are said
        expect(body).toContain('A guest named macos that Spwn did not make');
    });

    test.each(['build-dev', 'next-macos'])(
        'the delete of %s asks for a look at what is in it',
        (name) => {
            // Given - what an interrupted build or update left
            const { body } = deleting(name);

            // Then - nothing is said of an image
            expect(body).toContain('Check that nothing of yours is in it.');
            expect(body).not.toContain('no image is left');
        },
    );

    test.each(['machines.start', 'machines.restart', 'machines.stop'])(
        '%s names the machine as its person does, never by its id',
        (name) => {
            // Given - a machine whose name is not its id
            const view: View = {
                ...engine,
                devices: engine.devices.map((one) => ({
                    ...one,
                    machines: (servedOf(one.machines) ?? []).map((each) => ({
                        ...each,
                        id: 'm1',
                        name: 'Lab',
                    })),
                })),
            };
            const inputs = name === 'machines.stop' ? { names: ['m1'] } : { name: 'm1' };

            // Then - the question says the name
            expect(actOf(call(name, inputs), view, every).title).toMatch(/ Lab\?$/u);
        },
    );

    test('a stop of a machine that is already off promises no memory back', () => {
        // Given - a machine whose start was interrupted, so nothing of it runs
        const view: View = {
            ...engine,
            devices: engine.devices.map((one) => ({
                ...one,
                machines: (servedOf(one.machines) ?? []).map((each) => ({
                    ...each,
                    power: 'stopped',
                })),
            })),
        };
        const stopping = call('machines.stop', { names: ['development-linux'] });

        // Then - what the stop does, and nothing more
        const act = actOf(stopping, view, every);
        expect(act.sentence).toBe(
            'Spwn checks that it is stopped, so that it can start again. Its disk stays.',
        );
        expect(act).not.toHaveProperty('diagram');
        expect(actOf(stopping, engine, every).body).toContain('It shuts down cleanly.');
    });
});
