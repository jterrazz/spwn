import { button, component } from '@jterrazz/test';
import { createElement } from 'react';
import { describe, expect, test } from 'vitest';

import type { Shell } from '../../../../application/gateway/shell.ts';
import { runningOf } from '../../../outbound/shell/quitting.ts';
import { Named } from '../engine-line.ts';
import { Quitting, QUITTING, quittingSaid } from '../form.tsx';

// value: the name each channel's app is built with, Tauri's product name, which the window's process hands it: the
// release's, then next's.
const apps = ['Spwn', 'Spwn Next'] as const;

// value: the window of the release's app, which every part of the window is drawn in.
const inWindow = component.wrap((ui) => createElement(Named.Provider, { value: 'Spwn' }, ui));

function shelled(running: readonly string[] | undefined): {
    readonly quits: () => number;
    readonly shell: Shell;
} {
    let quits = 0;
    return {
        quits: () => quits,
        shell: {
            app: 'Spwn',
            allow: () => undefined,
            drawn: () => undefined,
            keep: () => undefined,
            kept: () => undefined,
            quit: () => {
                quits += 1;
            },
            quitting: (heard) => {
                if (running !== undefined) {
                    heard(running);
                }
                return () => undefined;
            },
            system: 'macos',
        },
    };
}

describe('form', () => {
    // invariant: Quit Spwn while operations run asks first, naming them, with Wait and Cancel them and quit, and quits
    // invariant: nothing until the owner answers (plan amendment 162).
    test('a quit that waits on what runs asks Wait or Cancel them and quit, naming each operation', async () => {
        // Given - a shell that hears a quit while two operations run, and one that hears none
        const asked = await inWindow.render(
            createElement(Quitting, {
                running: 2,
                shell: shelled(['Fetching ubuntu', 'Making web']).shell,
            }),
        );
        const none = await inWindow.render(
            createElement(Quitting, { running: 0, shell: shelled(undefined).shell }),
        );

        // Then - the question with both names and both answers; nothing drawn while no quit waits
        expect(
            [QUITTING.title, QUITTING.wait, QUITTING.cancel, 'Fetching ubuntu, Making web'].filter(
                (one) => !asked.html.text.includes(one),
            ),
        ).toStrictEqual([]);
        expect(none.html.text).not.toContain(QUITTING.title);
    });

    // invariant: the question of a quit names the app the window is drawn in, by its channel's name: the release says
    // Spwn, next says Spwn Next (plan amendment 191).
    test.each(apps)(
        '%s: the question of a quit and its sentence name the channel’s app',
        async (app) => {
            // Given - the window of the channel's app, which hears a quit while one operation runs
            const { shell } = shelled(['Making web']);
            const quitting = createElement(Quitting, { running: 1, shell });
            const asked = await inWindow.render(
                createElement(Named.Provider, { value: app }, quitting),
            );

            // Then - its title and its sentence name that app, and the sentence is the one said for it
            expect([
                asked.html.text.includes(`Quit ${app}?`),
                asked.html.text.includes(`if you wait, ${app} quits by itself`),
                quittingSaid(['Making web'], app),
            ]).toStrictEqual([
                true,
                true,
                `Making web is in progress. Quitting now cancels it; if you wait, ${app} quits by itself once it finishes.`,
            ]);
        },
    );

    test('the question says one operation or many in words, and the process’s labels are read as they are', () => {
        // Given - one label, two, and three payloads of the process that are no list of labels
        const payloads: readonly unknown[] = [['Making web'], 'Making web', [1]];

        // Then - each sentence, the list read whole, and nothing of the others
        expect([
            ...payloads.map((one) => runningOf(one)),
            quittingSaid(['Making web'], 'Spwn'),
            quittingSaid(['Fetching ubuntu', 'Making web'], 'Spwn'),
        ]).toStrictEqual([
            ['Making web'],
            [],
            [],
            'Making web is in progress. Quitting now cancels it; if you wait, Spwn quits by itself once it finishes.',
            '2 operations are in progress: Fetching ubuntu, Making web. Quitting now cancels them; if you wait, Spwn quits by itself once they finish.',
        ]);
    });

    // invariant: LA-L4 finding 4, the coordinator's ruling: Wait keeps the quit asked, and Spwn quits by itself once
    // invariant: the last operation ends.
    test('a quit waited for quits nothing while an operation runs, and quits once the last one ended', async () => {
        // Given - a quit heard while one operation runs
        const quitting = shelled(['Making web']);
        const counts: number[] = [];

        // When - Wait is pressed, the operation still runs, then it ends
        await inWindow.render(
            createElement(Quitting, { running: 1, shell: quitting.shell }),
            async (visitor) => {
                await visitor.click(button(QUITTING.wait));
                await visitor.rerender(
                    createElement(Quitting, { running: 1, shell: quitting.shell }),
                );
                counts.push(quitting.quits());
                await visitor.rerender(
                    createElement(Quitting, { running: 0, shell: quitting.shell }),
                );
                counts.push(quitting.quits());
            },
        );

        // Then - nothing quit while it ran, one quit once it ended
        expect(counts).toStrictEqual([0, 1]);
    });

    // invariant: LA-L4 read finding 3: Wait pressed while the window holds nothing running quits nothing, since the
    // invariant: quit it would hand is confirmed and would cancel what the engine runs.
    test('a quit waited for while the window holds nothing running quits nothing', async () => {
        // Given - a quit heard while the engine names one operation the window does not hold
        const quitting = shelled(['Making web']);
        const counts: number[] = [];

        // When - Wait is pressed with a running count of 0, and the window is drawn again
        await inWindow.render(
            createElement(Quitting, { running: 0, shell: quitting.shell }),
            async (visitor) => {
                await visitor.click(button(QUITTING.wait));
                counts.push(quitting.quits());
                await visitor.rerender(
                    createElement(Quitting, { running: 0, shell: quitting.shell }),
                );
                counts.push(quitting.quits());
            },
        );

        // Then - nothing quit
        expect(counts).toStrictEqual([0, 0]);
    });

    test('a question left without an answer quits nothing once what runs ends', async () => {
        // Given - a quit heard while one operation runs
        const quitting = shelled(['Making web']);

        // When - the question is left with Escape, then the operation ends
        await inWindow.render(
            createElement(Quitting, { running: 1, shell: quitting.shell }),
            async (visitor) => {
                await visitor.press('Escape');
                await visitor.rerender(
                    createElement(Quitting, { running: 0, shell: quitting.shell }),
                );
            },
        );

        // Then - nothing quit
        expect(quitting.quits()).toBe(0);
    });
});
