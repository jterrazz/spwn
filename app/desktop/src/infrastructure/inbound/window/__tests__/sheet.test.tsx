import { component } from '@jterrazz/test';
import { createElement } from 'react';
import { describe, expect, test } from 'vitest';

import type { Call, Engine } from '../../../../application/gateway/engine.ts';
import type { Shell } from '../../../../application/gateway/shell.ts';
import { working } from '../../../../application/gateway/work.ts';
import { desk } from '../desk.ts';
import type { Desk } from '../desk.ts';
import { Desktop } from '../desktop.tsx';

// value: the work the proofs begin in: a work that fails fails the proof that began it.
const work = working((error) => {
    throw error;
});

// value: an engine that lists nothing, reads every page as absent, and holds each call made, answered done.
function quiet(calls: Call[]): Engine {
    return {
        act: async (call) => {
            calls.push(call);
            return await Promise.resolve({ says: `made ${call.call}`, state: 'done' as const });
        },
        follow: () => () => undefined,
        list: (heard) => {
            heard([]);
            return () => undefined;
        },
        navigate: () => () => undefined,
        read: (_page, _asked, heard) => {
            heard({ state: 'absent' });
            return () => undefined;
        },
    };
}

const shell: Shell = {
    allow: () => undefined,
    drawn: () => undefined,
    keep: () => undefined,
    kept: () => undefined,
    system: 'macos',
};

async function drawn(held: Desk): Promise<string> {
    const result = await component.render(
        createElement(Desktop, { held, question: () => undefined, shell }),
    );
    return result.html.text;
}

describe('sheet', () => {
    test("pairing a Mac asks the other Mac's name and its device key, each labelled, and the call carries both", async () => {
        // Given - a desk whose Overview declares Add a Mac, asking the name of its input `name`
        const calls: Call[] = [];
        const held = desk(quiet(calls), shell, work);

        // When - it is pressed, its sheet drawn, then answered with a name and a key
        held.make({
            asks: { input: 'name', kind: 'name' },
            call: 'devices.pair',
            kind: 'call',
            label: 'Add a Mac',
            weight: 'plain',
        });
        const asked = await drawn(held);
        held.answer({ also: { key: 'ssh-ed25519 AAAA' }, kind: 'name', name: 'mini' });

        // Then - two fields, each under its label and with a hint, and the call carries both values
        expect(asked.match(/class="ui-field"/gu)).toHaveLength(2);
        expect(asked).toContain("<span>The other Mac's name</span>");
        expect(asked).toContain('<span>Its device key</span>');
        expect(
            [
                'placeholder="Small letters, digits and dashes, a letter first"',
                'placeholder="The line spwn devices key prints on that Mac, ecdsa-sha2-nistp256 then its base64"',
            ].filter((hint) => !asked.includes(hint)),
        ).toStrictEqual([]);
        expect(calls.map((call) => call.arguments)).toStrictEqual([
            { key: 'ssh-ed25519 AAAA', name: 'mini' },
        ]);
    });

    test('a sheet open veils the whole window: the bar takes no press until it is answered or left', async () => {
        // Given - a desk whose New machine asks a name
        const held = desk(quiet([]), shell, work);
        held.make({
            asks: { input: 'name', kind: 'name' },
            call: 'machines.create',
            kind: 'call',
            label: 'New machine',
            weight: 'primary',
        });

        // When - the desktop is drawn with its sheet open
        const asked = await drawn(held);

        // Then - the bar and the page are out of reach, and the veil is drawn over the whole window, not the page alone
        expect(asked).toMatch(/<aside class="nav" aria-hidden="true" inert=""/u);
        expect(asked).toMatch(/<section class="main" aria-hidden="true" inert=""/u);
        expect(asked).toMatch(/<\/section><div class="ui-veil"/u);
    });
});
