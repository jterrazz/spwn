import { button, component } from '@jterrazz/test';
import { createElement } from 'react';
import { describe, expect, test } from 'vitest';

import type { Shell } from '../../../../application/gateway/shell.ts';
import { runningOf } from '../../../outbound/shell/quitting.ts';
import { Quitting, QUITTING, quittingSaid } from '../form.tsx';

function shelled(running: readonly string[] | undefined): {
    readonly quits: () => number;
    readonly shell: Shell;
} {
    let quits = 0;
    return {
        quits: () => quits,
        shell: {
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
        const asked = await component.render(
            createElement(Quitting, {
                running: 2,
                shell: shelled(['Fetching ubuntu', 'Making web']).shell,
            }),
        );
        const none = await component.render(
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

    test('the question says one operation or many in words, and the process’s labels are read as they are', () => {
        // Given - one label, two, and three payloads of the process that are no list of labels
        const payloads: readonly unknown[] = [['Making web'], 'Making web', [1]];

        // Then - each sentence, the list read whole, and nothing of the others
        expect([
            ...payloads.map((one) => runningOf(one)),
            quittingSaid(['Making web']),
            quittingSaid(['Fetching ubuntu', 'Making web']),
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
        await component.render(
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
        await component.render(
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
        await component.render(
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
