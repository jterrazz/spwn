import { component } from '@jterrazz/test';
import type { CallLine } from '@spwn/core/extension/display';
import { createElement } from 'react';
import { describe, expect, test } from 'vitest';

import type { Call, Engine, Planned } from '../../../../application/gateway/engine.ts';
import type { Shell } from '../../../../application/gateway/shell.ts';
import { working } from '../../../../application/gateway/work.ts';
import { desk } from '../desk.ts';
import type { Desk } from '../desk.ts';
import { Desktop } from '../desktop.tsx';
import { confirmedOf, fieldsOf } from '../typed.ts';

// value: the work the proofs begin in: a work that fails fails the proof that began it.
const work = working((error) => {
    throw error;
});

// value: Install a plugin as the Plugins page of dev declares it, asking the name of its input `plugin`.
const INSTALL = {
    arguments: { machine: 'dev' },
    asks: { input: 'plugin', kind: 'name' as const },
    call: 'plugins.install',
    kind: 'call' as const,
    label: 'Install a plugin',
    weight: 'primary' as const,
};

// value: the plan of git's install on dev, as the engine reads it: the refresh of apt's lists, then git, as root.
const PLANNED: Planned = {
    digest: '0123456789abcdef',
    state: 'planned',
    steps: [
        {
            does: 'refresh the lists of apt: each version shown below was read from them as they stood',
            root: true,
            writes: ['/var/lib/apt/lists'],
        },
        { does: 'install git (2.43.0) with apt for @spwn/git', root: true, writes: ['/usr'] },
    ],
};

// value: an engine that lists nothing, reads every page as absent, holds each call made, answered done, and answers
// value: each plan asked with the one given, holding each plan asked.
function planning(calls: Call[], plans: CallLine[], planned: Planned): Engine {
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
        plan: async (call) => {
            plans.push(call);
            return await Promise.resolve(planned);
        },
        read: (_page, _asked, heard) => {
            heard({ state: 'absent' });
            return () => undefined;
        },
    };
}

const shell: Shell = {
    app: 'Spwn',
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

describe('plan', () => {
    test('installing a plugin asks its name, shows the plan the engine reads for it, then asks the name typed again, the word', async () => {
        // Given - a desk whose Plugins page declares Install a plugin on dev, and an engine that plans git's install
        const calls: Call[] = [];
        const plans: CallLine[] = [];
        const held = desk(planning(calls, plans, PLANNED), shell, work);

        // When - it is pressed, the plugin typed and its plan asked, then answered as the sheet answers the name again
        held.make(INSTALL);
        const named = await drawn(held);
        held.plan('@spwn/git');
        await work.settled();
        const shown = await drawn(held);
        held.answer(confirmedOf(fieldsOf(INSTALL), { '': '@spwn/gti', plugin: '@spwn/git' }));
        await work.settled();

        // Then - first the plugin alone, then its plan, every step said, and the name asked again; the plugin goes
        // Then - under its input, the digest of the plan shown under `seen`, and the name typed again is the word the
        // Then - engine holds against it
        expect([
            named.match(/class="ui-field"/gu)?.length,
            named.includes('Show the plan'),
            named.includes('typed again to confirm'),
            shown.match(/class="ui-field"/gu)?.length,
        ]).toStrictEqual([1, true, false, 1]);
        expect(plans).toStrictEqual([
            { arguments: { machine: 'dev', plugin: '@spwn/git' }, call: 'plugins.plan' },
        ]);
        expect(
            [
                'refresh the lists of apt: each version shown below was read from them as they stood',
                'install git (2.43.0) with apt for @spwn/git',
                'As root',
                '<span>The plugin, typed again to confirm</span>',
            ].filter((said) => !shown.includes(said)),
        ).toStrictEqual([]);
        expect(
            calls.map((call) => [
                call.call,
                call.arguments,
                call.confirmed.kind === 'name' && call.confirmed.name,
            ]),
        ).toStrictEqual([
            [
                'plugins.install',
                { machine: 'dev', plugin: '@spwn/git', seen: '0123456789abcdef' },
                '@spwn/gti',
            ],
        ]);
    });

    test('an install answered before its plan was shown is never made', async () => {
        // Given - Install a plugin pressed, its plan never asked
        const calls: Call[] = [];
        const plans: CallLine[] = [];
        const held = desk(planning(calls, plans, PLANNED), shell, work);
        held.make(INSTALL);

        // When - its sheet is answered with the plugin and its name typed again
        held.answer(confirmedOf(fieldsOf(INSTALL), { '': '@spwn/git', plugin: '@spwn/git' }));
        await work.settled();

        // Then - nothing is made: the sheet still asks for the plan
        expect([calls, plans, held.held().asking?.call]).toStrictEqual([[], [], 'plugins.install']);
    });

    test('an install is made on the plugin whose plan was shown, never on one typed after', async () => {
        // Given - the plan of git shown
        const calls: Call[] = [];
        const held = desk(planning(calls, [], PLANNED), shell, work);
        held.make(INSTALL);
        held.plan('@spwn/git');
        await work.settled();

        // When - the sheet is answered with another plugin under the first field
        held.answer(confirmedOf(fieldsOf(INSTALL), { '': '@spwn/zed', plugin: '@spwn/zed' }));
        await work.settled();

        // Then - the install carries the plugin of the plan, and the name typed again is the word the engine judges
        expect(
            calls.map((call) => [
                call.arguments,
                call.confirmed.kind === 'name' && call.confirmed.name,
            ]),
        ).toStrictEqual([
            [{ machine: 'dev', plugin: '@spwn/git', seen: '0123456789abcdef' }, '@spwn/zed'],
        ]);
    });

    test('a plan the engine refuses is said in the sheet, and the name is never asked again', async () => {
        // Given - an engine that refuses the plan of a plugin no source holds
        const calls: Call[] = [];
        const held = desk(
            planning(calls, [], {
                state: 'refused',
                why: 'no source of the Library holds this plugin: nowhere',
            }),
            shell,
            work,
        );

        // When - its plan is asked, then the sheet answered anyway
        held.make(INSTALL);
        held.plan('nowhere');
        await work.settled();
        const refused = await drawn(held);
        held.answer({ also: { plugin: 'nowhere' }, kind: 'name', name: 'nowhere' });
        await work.settled();

        // Then - the refusal is drawn under the plugin, as a sentence; no second field, nothing made
        expect(refused).toContain('No source of the Library holds this plugin');
        expect(refused).not.toContain('typed again to confirm');
        expect(calls).toStrictEqual([]);
    });

    test('removing a plugin from its row asks its name typed again, and the call names it as its target', async () => {
        // Given - the Remove of git's row on dev's Plugins page
        const calls: Call[] = [];
        const held = desk(planning(calls, [], PLANNED), shell, work);
        const remove = {
            ...INSTALL,
            call: 'plugins.remove',
            label: 'Remove',
            target: '@spwn/git',
            weight: 'danger' as const,
        };

        // When - it is pressed and its sheet drawn, then answered with the name typed again
        held.make(remove);
        const asked = await drawn(held);
        held.answer(confirmedOf(fieldsOf(remove), { '': '@spwn/git' }));
        await work.settled();

        // Then - one field, the name typed to confirm; the plugin is the call's target, the machine apart
        expect([
            asked.match(/class="ui-field"/gu)?.length,
            asked.includes('typed to confirm'),
        ]).toStrictEqual([1, true]);
        expect(calls.map((call) => [call.target, call.arguments, call.confirmed])).toStrictEqual([
            ['@spwn/git', { machine: 'dev' }, { kind: 'name', name: '@spwn/git' }],
        ]);
    });
});
