import { button, component, content } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Fleet } from '../../../../../../application/fleet/gateway.ts';
import type { Follow } from '../../../../../../application/fleet/read.ts';
import { module as accounts } from '../../accounts/tab.tsx';
import { module as network } from '../../network/tab.tsx';
import { module as servers } from '../../servers/tab.tsx';
import { module as storage } from '../../storage/tab.tsx';
import { module as usage } from '../../usage/tab.tsx';
import { fixture } from './demo.ts';
import { drawn, heard } from './drawn.tsx';

const PLACE = 'domekitchen-linux';
const FAILED = 'the call failed in a way its declaration does not list: fleet';

const failing: Follow<never> = (told) => {
    told({ kind: 'unread', said: FAILED });
    return () => undefined;
};

// value: a machine that uses a source whose clone moved, with every read of its tabs failing for it.
const fleet: Fleet = {
    ...fixture('unserved'),
    accounts: () => failing,
    built: () => true,
    network: () => failing,
    servers: () => failing,
    standing: () => (told) => {
        told({ at: 0, kept: false, kind: 'read', value: { moved: 'fleet', state: 'unread' } });
        return () => undefined;
    },
    storage: () => failing,
    usage: () => failing,
};

describe('moved', () => {
    test.each([
        ['accounts', accounts],
        ['network', network],
        ['servers', servers],
        ['storage', storage],
        ['usage', usage],
    ])('%s says once that its source moved, over the act that updates it', async (_, { Tab }) => {
        // Given - the tab of the machine
        const got = heard();

        // When - its one act is pressed
        const result = await component.render(
            drawn(<Tab machine={PLACE} />, fleet, got),
            async (visitor) => {
                await visitor.see(content('Could not be read'));
                await visitor.click(button('Update fleet…'));
            },
        );

        // Then - one plain sentence, no failure beside it, and the update of that source asked
        const { text } = result.content;
        expect(text.match(/whose clone has moved since Spwn read it/gu)).toHaveLength(1);
        expect(text).not.toContain('declaration does not list');
        expect(got.asked.map(({ call, title }) => [call.name, call.inputs, title])).toStrictEqual([
            ['sources.update', { name: 'fleet' }, 'Update the shared source fleet?'],
        ]);
    });
});
