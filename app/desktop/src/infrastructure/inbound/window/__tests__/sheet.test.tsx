import { component } from '@jterrazz/test';
import { createElement } from 'react';
import { describe, expect, test } from 'vitest';

import type { Call, Chooses, Engine } from '../../../../application/gateway/engine.ts';
import type { Shell } from '../../../../application/gateway/shell.ts';
import { working } from '../../../../application/gateway/work.ts';
import { opened } from '../../../../application/navigation/state.ts';
import { desk } from '../desk.ts';
import type { Desk } from '../desk.ts';
import { Desktop } from '../desktop.tsx';
import { endOf } from '../ended.tsx';
import { Command } from '../sheet.tsx';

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
        expect(asked).toMatch(
            /<\/section><div class="beside" aria-hidden="true" inert=""><\/div><div class="ui-veil"/u,
        );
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

    test('the sheet of a command that runs says so, and offers no Run until it ended (F4)', async () => {
        // Given - a command running on dev while dev starts

        // When - the sheet is drawn
        const result = await component.render(
            createElement(Command, {
                command: {
                    machine: 'dev',
                    ran: undefined,
                    running: true,
                    says: 'dev is starting: the command runs once it is up.',
                    typed: 'uname -a',
                },
                run: () => undefined,
            }),
        );

        // Then - what it waits on is said as a status, and Run is closed
        expect(result.html.text).toContain(
            '<p class="ran-said" role="status">dev is starting: the command runs once it is up.</p>',
        );
        expect(result.html.text).toMatch(/<button[^>]*disabled=""[^>]*>Run<\/button>/u);
    });

    // invariant: a sheet asked from a page drawn over the window, the Guide, is drawn over that page, which takes no press
    // invariant: and no key until the sheet is answered or left (QA-FINAL-B's F1).
    test('a sheet asked from the Guide is drawn over it, and the Guide is out of reach until the sheet leaves (F1)', async () => {
        // Given - a desk on the Guide, whose step offers a button that asks a yes
        const own = {
            asks: { kind: 'yes' as const },
            call: 'setup.own',
            kind: 'call' as const,
            label: 'Set up this Mac',
            weight: 'primary' as const,
        };
        const engine: Engine = {
            ...quiet([]),
            read: (page, _asked, heard) => {
                heard(
                    page === 'around/guide'
                        ? {
                              document: {
                                  blocks: [
                                      {
                                          foot: '',
                                          kind: 'steps',
                                          on: {
                                              actions: [own],
                                              detail: '',
                                              label: 'Machines on This Mac',
                                              needed: 'Step 1 of 1',
                                              says: '',
                                          },
                                          steps: [],
                                          title: 'Welcome to Spwn',
                                      },
                                  ],
                                  says: '',
                              },
                              kept: false,
                              state: 'read',
                          }
                        : { state: 'absent' },
                );
                return () => undefined;
            },
        };
        const held = desk(engine, shell, work);
        held.act((state) => opened(state, 'around/guide'));

        // When - its button is pressed, the desktop drawn with its sheet, then the sheet left
        held.make(own);
        const asked = await drawn(held);
        held.answer(undefined);
        const left = await drawn(held);

        // Then - the Guide is veiled under the sheet, which comes after it; once left, the Guide takes presses again
        expect(asked).toMatch(
            /<div class="beside" aria-hidden="true" inert=""><div class="ui-veil ui-dim">[\s\S]*<\/div><div class="ui-veil"[^>]*><div aria-label="Set up this Mac\?" aria-modal="true"/u,
        );
        expect(left).toContain('<div class="beside"><div class="ui-veil ui-dim">');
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
