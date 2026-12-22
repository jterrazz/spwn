import { describe, expect, test } from 'vitest';

import { actOf } from '../acts.ts';
import { servedOf, UNSERVED } from '../read.ts';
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

    test.each(['images.delete', 'images.update'])(
        '%s says a doubt of who made the guest only when the engine has it',
        (name) => {
            // Given - a name this build fetches, with no doubt and with one
            const plainly = actOf(call(name, { image: 'macos' }), engine, every);
            const doubted = actOf(
                { ...call(name, { image: 'macos' }), unproved: true },
                engine,
                every,
            );

            // Then - the sentence, and the name typed under it
            expect(plainly.body).not.toContain('cannot tell');
            expect(doubted.body).toContain('Spwn cannot tell whether it made this one');
            expect(doubted.typed).toBe('macos');
            expect(JSON.stringify(doubted.command)).toContain(' --unproved macos"');
        },
    );

    test.each([
        ['Run `spwn images update macos`, which finishes it.', 'Finish updating macos?', true],
        ['Run `spwn images delete next-macos --confirm next-macos`.', 'Update macos?', false],
    ])('an update after a copy whose way out is "%s" asks "%s"', (repair, title, whole) => {
        // Given - what an interrupted update left beside the image
        const left = { name: 'next-macos', repair, size: UNSERVED, system: '', usedBy: UNSERVED };
        const images = [{ ...left, state: 'interrupted' as const }];
        const act = actOf(call('images.update', { image: 'macos' }), { ...engine, images }, every);

        // Then - the copy is said to be there only when it is whole
        expect(act.title).toBe(title);
        expect(act.body.includes('already on this Mac; this puts it in place.')).toBe(whole);
    });

    test('an interrupted image is named as it is, with no article', () => {
        // Given - an image whose own update was interrupted, and what a build left
        const images = ['macos-xcode', 'build-dev'].map((name) => ({
            name,
            size: UNSERVED,
            state: 'interrupted' as const,
            system: '',
            usedBy: UNSERVED,
        }));
        const titles = images.map(
            ({ name }) =>
                actOf(call('images.delete', { image: name }), { ...engine, images }, every).title,
        );

        // Then - only what was left has one
        expect(titles).toStrictEqual([
            'Delete macos-xcode?',
            'Delete the unfinished build of dev?',
        ]);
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
