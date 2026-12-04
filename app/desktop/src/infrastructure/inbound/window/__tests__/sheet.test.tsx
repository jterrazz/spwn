import { component } from '@jterrazz/test';
import type { CallLine } from '@spwn/core/extension/display';
import { createElement } from 'react';
import { describe, expect, test } from 'vitest';

import type { Call, Chooses, Engine, Planned } from '../../../../application/gateway/engine.ts';
import type { Shell } from '../../../../application/gateway/shell.ts';
import { working } from '../../../../application/gateway/work.ts';
import { opened } from '../../../../application/navigation/state.ts';
import { desk } from '../desk.ts';
import type { Desk } from '../desk.ts';
import { Desktop } from '../desktop.tsx';
import { endOf } from '../ended.tsx';
import { Command } from '../sheet.tsx';
import { confirmedOf, fieldsOf } from '../typed.ts';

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
        plan: async () =>
            await Promise.resolve({ state: 'refused' as const, why: 'no plan is read here' }),
        read: (_page, _asked, heard) => {
            heard({ state: 'absent' });
            return () => undefined;
        },
    };
}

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

// value: a quiet engine that answers each plan asked with the one given, and holds each plan asked.
function planning(calls: Call[], plans: CallLine[], planned: Planned): Engine {
    return {
        ...quiet(calls),
        plan: async (call) => {
            plans.push(call);
            return await Promise.resolve(planned);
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
                'placeholder="The line Spwn Next.app/Contents/Resources/bin/spwn-next devices key prints on that Mac, ecdsa-sha2-nistp256 or ssh-ed25519 then its base64"',
            ].filter((hint) => !asked.includes(hint)),
        ).toStrictEqual([]);
        expect(calls.map((call) => call.arguments)).toStrictEqual([
            { key: 'ssh-ed25519 AAAA', name: 'mini' },
        ]);
    });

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
        // Then - under its input, the name typed again is the word the engine holds against it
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
            ['plugins.install', { machine: 'dev', plugin: '@spwn/git' }, '@spwn/gti'],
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
        ).toStrictEqual([[{ machine: 'dev', plugin: '@spwn/git' }, '@spwn/zed']]);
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
        const held = desk(quiet(calls), shell, work);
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

    test('a refused Add a Mac keeps its sheet open, both fields as typed, the refusal drawn under the field it names', async () => {
        // Given - an engine that refuses the key of every pairing
        const calls: Call[] = [];
        const engine: Engine = {
            ...quiet(calls),
            act: async (call) => {
                calls.push(call);
                return await Promise.resolve({
                    field: 'key',
                    state: 'refused' as const,
                    why: 'what the key holds is not a public key line Spwn pairs by, ecdsa-sha2-nistp256 or ssh-ed25519 then its base64: qa-mac',
                });
            },
        };
        const held = desk(engine, shell, work);
        const pair = {
            asks: { input: 'name', kind: 'name' as const },
            call: 'devices.pair',
            kind: 'call' as const,
            label: 'Add a Mac',
            weight: 'plain' as const,
        };

        // When - Add a Mac is answered with a name and a key that is no key, and the engine refuses it
        held.make(pair);
        held.answer({ also: { key: 'not-a-key' }, kind: 'name', name: 'qa-mac' });
        await work.settled();
        const again = await drawn(held);

        // Then - still asking, both as typed, no toast; under the key a sentence, never ending on the name
        expect([calls.length, held.held().asking?.call, held.held().told.state]).toStrictEqual([
            1,
            'devices.pair',
            'none',
        ]);
        expect(again).toContain('value="qa-mac"');
        expect(again).toContain('value="not-a-key"');
        expect(again).toMatch(
            /<span>Its device key<\/span><input [^>]*aria-invalid="true"[^>]*value="not-a-key"><span class="ui-refused" role="alert">What the key holds is not a public key line Spwn pairs by, ecdsa-sha2-nistp256 or ssh-ed25519 then its base64<\/span>/u,
        );
    });

    test('a refusal that names no field keeps the sheet open too, and is drawn under its fields', async () => {
        // Given - an engine that cannot read this Mac's login keychain
        const engine: Engine = {
            ...quiet([]),
            act: async () =>
                await Promise.resolve({
                    state: 'refused' as const,
                    why: 'the login keychain could not be read, so the list of trusted devices is not checked and nothing is written to it: qa-mac',
                }),
        };
        const held = desk(engine, shell, work);

        // When - Add a Mac is answered, and refused
        held.make({
            asks: { input: 'name', kind: 'name' },
            call: 'devices.pair',
            kind: 'call',
            label: 'Add a Mac',
            weight: 'plain',
        });
        held.answer({ also: { key: 'ssh-ed25519 AAAA' }, kind: 'name', name: 'qa-mac' });
        await work.settled();
        const again = await drawn(held);

        // Then - the sheet still asks, its fields kept, the refusal once, after the last field
        expect(held.held().asking?.call).toBe('devices.pair');
        expect(again).toContain('value="ssh-ed25519 AAAA"');
        expect(
            again.split(
                'The login keychain could not be read, so the list of trusted devices is not checked and nothing is written to it<',
            ),
        ).toHaveLength(2);
        expect(again).toMatch(
            /value="ssh-ed25519 AAAA"><\/label><span class="ui-refused" role="alert">/u,
        );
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

    const create = {
        asks: { input: 'name', kind: 'name' as const },
        call: 'machines.create',
        kind: 'call' as const,
        label: 'New machine',
        weight: 'primary' as const,
    };

    test('new machine asks a name and an image chosen of those the engine lists, and the call carries both (R1)', async () => {
        // Given - an engine that lists two images for New machine, one this Mac does not hold
        const calls: Call[] = [];
        const asked: string[] = [];
        const engine: Chooses & Engine = {
            ...quiet(calls),
            choices: (call, input, heard) => {
                asked.push(`${call} ${input}`);
                heard([
                    { label: 'ubuntu-24.04 · linux', value: 'ubuntu-24.04' },
                    { label: 'macos · darwin · fetched first', value: 'macos' },
                ]);
                return () => undefined;
            },
        };
        const held = desk(engine, shell, work);

        // When - New machine is pressed, its sheet drawn, then answered with a name and an image
        held.make(create);
        const sheet = await drawn(held);
        held.answer({ also: { image: 'ubuntu-24.04' }, kind: 'name', name: 'dev' });
        await work.settled();

        // Then - a name typed and an image picked of the two listed, asked once; the call carries both
        expect(
            [
                "<span>The new machine's name</span>",
                '<span>Its image</span><select aria-label="Its image" class="ui-field">',
                '<option value="ubuntu-24.04">ubuntu-24.04 · linux</option>',
                '<option value="macos">macos · darwin · fetched first</option>',
            ].filter((one) => !sheet.includes(one)),
        ).toStrictEqual([]);
        expect(asked).toStrictEqual(['machines.create image']);
        expect(calls.map((call) => [call.call, call.arguments])).toStrictEqual([
            ['machines.create', { image: 'ubuntu-24.04', name: 'dev' }],
        ]);
    });

    test('new machine whose images the engine cannot list says so, and cannot be made (R1)', async () => {
        // Given - an engine whose images could not be read, and one that lists none for any field
        const unread: Chooses & Engine = {
            ...quiet([]),
            choices: (_call, _input, heard) => {
                heard(undefined);
                return () => undefined;
            },
        };
        const held = desk(unread, shell, work);

        // When - New machine is pressed
        held.make(create);
        const sheet = await drawn(held);

        // Then - the image field is closed and says it was not read; the button that makes it is closed too
        expect(sheet).toMatch(/<select aria-label="Its image" class="ui-field" disabled="">/u);
        expect(sheet).toContain('Not read: the engine did not list them.');
        expect(sheet).toMatch(/<button[^>]*disabled=""[^>]*>New machine<\/button>/u);
    });

    test('a machine deleted takes the window back to the Overview of Machine, never to a page of nothing (R12)', async () => {
        // Given - the window on the page of the machine lab, which the engine deletes when asked
        const held = desk(quiet([]), shell, work);
        held.act((state) => opened(state, 'machine/lab'));
        const before = held.held().state.page;

        // When - Delete is answered with the name typed, and the engine says done
        held.make({
            asks: { input: 'machine', kind: 'name' },
            call: 'machines.delete',
            kind: 'call',
            label: 'Delete',
            target: 'lab',
            weight: 'danger',
        });
        held.answer({ kind: 'name', name: 'lab' });
        await work.settled();

        // Then - the window is on the Overview of Machine
        expect([before, held.held().state.page]).toStrictEqual(['machine/lab', 'machine/overview']);
    });

    test('the sheet of a command says its machine, what the command wrote and how it ended', async () => {
        // Given - a command run on dev that wrote a line and ended with 3
        const ran = {
            cut: false,
            ended: false,
            exit: 3,
            output: 'Linux aarch64\n',
            said: 'warned\n',
            state: 'ran',
        } as const;

        // When - the sheet is drawn
        const result = await component.render(
            createElement(Command, {
                command: { machine: 'dev', ran, running: false, typed: 'uname -sm' },
                run: () => undefined,
            }),
        );

        // Then - it says the machine, what was written, the exit, and Run is offered with the command kept
        expect(result.html.text).toContain('On dev, as its user.');
        expect(result.html.text).toContain('Linux aarch64\nwarned\n');
        expect(result.html.text).toContain('Exited with 3.');
        expect(result.html.text).toContain('value="uname -sm"');
    });

    test('a command ended past its time, or refused before it ran, says so in the sheet', () => {
        // Given - a command ended after two minutes, one cut, and one refused

        // When - how each ended is said
        const said = [
            endOf({ cut: false, ended: true, output: '', said: '', state: 'ran' }),
            endOf({ cut: true, ended: false, exit: 0, output: '', said: '', state: 'ran' }),
            endOf({ state: 'refused', why: 'dev is not running' }),
        ];

        // Then - each in the window's words
        expect(said).toStrictEqual([
            'Ended after two minutes, still running.',
            'Exited with 0. Its output is cut at one mebibyte.',
            'dev is not running',
        ]);
    });
});
