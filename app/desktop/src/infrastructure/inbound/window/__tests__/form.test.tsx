import { component } from '@jterrazz/test';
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
            createElement(Quitting, { shell: shelled(['Fetching ubuntu', 'Making web']).shell }),
        );
        const none = await component.render(
            createElement(Quitting, { shell: shelled(undefined).shell }),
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
            'Making web is in progress. Quitting now cancels it; waiting lets it finish.',
            '2 operations are in progress: Fetching ubuntu, Making web. Quitting now cancels them; waiting lets them finish.',
        ]);
    });
});
