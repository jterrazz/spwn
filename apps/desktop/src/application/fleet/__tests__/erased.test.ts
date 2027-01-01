import { describe, expect, test } from 'vitest';

import { actOf } from '../acts.ts';
import type { Operation } from '../model.ts';
import { servedOf, UNSERVED } from '../read.ts';
import { gb } from '../said.ts';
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

    test.each([
        [{ size: 4.9 }, `goes too, ${gb(4.9)}. `],
        [{}, 'goes too, whose size is not known. '],
        [
            { size: 4.9, stays: 'dev may share its disk' },
            `stays, ${gb(4.9)}: dev may share its disk. `,
        ],
    ])('the delete of an image says what it does to its download, %o', (download, said) => {
        // Given - an image with a download, asked about plainly and with a doubt
        const row = { name: 'macos', size: UNSERVED, system: '', usedBy: UNSERVED };
        const view = { ...engine, images: [{ ...row, download, state: 'here' as const }] };
        const asked = call('images.delete', { image: 'macos' });
        const shown = { doubt: true as const, name: 'macos' };

        // Then - both questions name it with its size
        const bodies = [asked, { ...asked, shown }].map((one) => actOf(one, view, every).body);
        const going = `The copy downloaded for it ${said}`;
        expect(bodies.map((body) => body?.includes(going))).toStrictEqual([true, true]);
    });

    test.each([
        ['images.delete', 'deleting', 'Delete macos?'],
        ['images.update', 'updating', 'Update macos?'],
    ])(
        '%s says a doubt and what it would erase only when the engine has it',
        (name, act, title) => {
            // Given - an image with no doubt, and with one whose disk was read
            const asked = call(name, { image: 'macos' });
            const plainly = actOf(asked, engine, every);
            const shown = { disk: 50, doubt: true as const, name: 'macos' };
            const doubted = actOf({ ...asked, shown }, engine, every);

            // Then - the sentence, the name typed under it, and no input of another contract
            expect(plainly.body).not.toContain('cannot be sure');
            expect(doubted.body).toContain(
                `Spwn cannot be sure it made this image: ${act} it erases its ${gb(50)} disk and everything on it, for good.`,
            );
            expect(doubted).toMatchObject({ danger: true, title, typed: 'macos' });
            expect(JSON.stringify(doubted.command)).not.toContain('--unproved');
        },
    );

    test('an image that changed since its question says so first', () => {
        // Given - the same name, on another guest
        const shown = { changed: true as const, doubt: true as const, name: 'macos' };
        const act = actOf({ ...call('images.delete', { image: 'macos' }), shown }, engine, every);

        // Then - why it is asked again, then the doubt
        expect(act.body).toMatch(
            /^This image changed since you were asked\. Spwn cannot be sure it made this image/u,
        );
    });

    test.each([
        ['finish', 'Finish updating macos?', true],
        ['delete', 'Update macos?', false],
    ] as const)('an update after a copy whose way out is "%s" asks "%s"', (act, title, whole) => {
        // Given - what an interrupted update left beside the image
        const way = { act, image: act === 'delete' ? 'next-macos' : 'macos' };
        const left = { name: 'next-macos', size: UNSERVED, system: '', usedBy: UNSERVED, way };
        const images = [{ ...left, state: 'interrupted' as const }];
        const asked = actOf(
            call('images.update', { image: 'macos' }),
            { ...engine, images },
            every,
        );

        // Then - the copy is said to be there only when it is whole
        expect(asked.title).toBe(title);
        expect(asked.body.includes('already on this Mac; this puts it in place.')).toBe(whole);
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
        const stopping = call('machines.stop', { names: ['domekitchen-linux'] });

        // Then - what the stop does, and nothing more
        const act = actOf(stopping, view, every);
        expect(act.sentence).toBe(
            'Spwn checks that it is stopped, so that it can start again. Its disk stays.',
        );
        expect(act).not.toHaveProperty('diagram');
        expect(actOf(stopping, engine, every).body).toContain('It shuts down cleanly.');
    });

    test('the delete of a machine whose sign-in waits says that the sign-in ends with it', () => {
        // Given - a sign-in that waits at its page on the machine, and another act that runs on it
        const waits: Operation = {
            cancellable: true,
            id: 'o1',
            label: 'Sign in',
            shown: { address: 'https://example.test/device' },
            spawn: false,
            started: 0,
            step: 0,
            stepStarted: UNSERVED,
            steps: [],
            target: 'studio-web',
        };
        const { shown: _, ...runs } = { ...waits, label: 'Restart studio-web' };
        const [waiting, running] = [waits, runs].map((one) =>
            actOf(
                call('machines.delete', { name: 'studio-web' }),
                { ...engine, operations: [one] },
                every,
            ),
        );

        // Then - it is a plain delete that says so, and only what runs is stopped first
        expect(waiting?.title).toBe('Delete studio-web?');
        expect(waiting?.body).toContain('The sign-in under way ends with it.');
        expect(waiting?.body).not.toContain('is running');
        expect(running?.title).toBe('Stop and delete studio-web?');
    });

    test.each([
        [0, undefined],
        [1, 'The machine it made stays: “m0”'],
        [3, 'The machines it made stay: “m0”, “m1” and “m2”'],
        [6, 'The machines it made stay: “m0”, “m1”, “m2”, “m3”, “m4” and “m5”'],
        [7, 'The machines it made stay: “m0”, “m1”, “m2”, “m3”, “m4” and 2 more'],
    ])('the delete of a machine that made %d says which stay', (many, text) => {
        // Given - a machine, and those it made
        const [device] = engine.devices;
        const [maker] = servedOf(device?.machines ?? UNSERVED) ?? [];
        if (device === undefined || maker === undefined) {
            throw new Error('the engine has a machine');
        }
        const by = { creation: `${maker.id}@1`, id: maker.id, name: maker.name };
        const made = Array.from({ length: many }, (_, at) => ({
            ...maker,
            id: `m${String(at)}`,
            maker: by,
            name: `m${String(at)}`,
        }));
        const view = { ...engine, devices: [{ ...device, machines: [maker, ...made] }] };
        const asked = call('machines.delete', { name: maker.id });

        // Then - plainly or with a doubt, the sheet says it once
        const shown = { disk: 50, doubt: true as const, name: maker.name };
        const said = [asked, { ...asked, shown }].map((one) =>
            (actOf(one, view, every).consequences ?? [])
                .map((line) => line.text)
                .filter((line) => line.includes('it made')),
        );
        const lines = text === undefined ? [] : [text];
        expect(said).toStrictEqual([lines, lines]);
    });
});
