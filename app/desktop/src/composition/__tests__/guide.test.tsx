import { button, clock, component, heading } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Fleet } from '../../application/fleet/gateway.ts';
import type { Granted, Reached, Shell } from '../../application/gateway/shell.ts';
import { working } from '../../application/gateway/work.ts';
import { Guide } from '../../infrastructure/inbound/window/pages/guide/guide.tsx';
import type { Walked } from '../../infrastructure/inbound/window/pages/guide/guiding.ts';
import { EVERY } from '../../infrastructure/outbound/engine/watched.ts';
import type { Transport } from '../../infrastructure/outbound/engine/watched.ts';
import { networkOf } from '../../infrastructure/outbound/shell/macos.ts';
import { ANSWERED_EVERY } from '../answered.ts';
import { questionsOf } from '../compose.ts';
import { guiding } from '../guide.ts';
import { guidedAt, keeping, launched, stepsOn } from '../launch.ts';

const GB = 1_000_000_000;

// value: the hypervisor the fleet of the new window reads: a trusted Tart, answered at once.
const FLEET: Pick<Fleet, 'hypervisor'> = {
    hypervisor: (heard) => {
        heard({ at: 0, kept: false, kind: 'read', value: { name: 'Tart', trust: 'trusted' } });
        return () => undefined;
    },
};

type Stood = {
    readonly asked: (readonly [call: string, input: unknown, word: unknown])[];
    readonly pressed: string[];
    readonly shell: Shell;
    readonly transport: Transport;
};

// value: a macOS and an engine that stand in: the shell remembers each press that reaches it and what it keeps, an ask
// value: of Local Network finds what `found` says, each in turn and then the last, and the engine keeps the name it is given and, when `own` is set,
// value: answers each read of the tree with its remedy for an account not set up, until it is asked to set it up.
function stood(found: Reached | readonly Reached[], own = false): Stood {
    const finds = typeof found === 'string' ? [found] : [...found];
    const pressed: string[] = [];
    const asked: Stood['asked'] = [];
    let kept: string | undefined;
    let granted: Granted = {
        login: 'not-asked',
        notifications: 'not-asked',
        'touch-id': 'unavailable',
    };
    let remedy = own;
    const tree = (): string =>
        JSON.stringify({
            answer: {
                agent: [],
                machine: remedy
                    ? [
                          {
                              entries: [],
                              unread: {
                                  remedy: {
                                      asks: { kind: 'yes' },
                                      call: 'setup.own',
                                      kind: 'call',
                                      label: 'Set up',
                                      weight: 'primary',
                                  },
                              },
                          },
                      ]
                    : [],
                os: [],
            },
        });
    return {
        asked,
        pressed,
        shell: {
            allow: () => {
                pressed.push('allow');
                granted = { ...granted, notifications: 'granted' };
            },
            app: 'Spwn',
            drawn: () => undefined,
            keep: (text) => {
                kept = text;
            },
            kept: () => kept,
            login: async (on) => {
                pressed.push(on ? 'login on' : 'login off');
                granted = { ...granted, login: on ? 'granted' : 'not-asked' };
                return await Promise.resolve({ login: granted.login, state: 'switched' });
            },
            mac: { chip: 'apple', free: 212 * GB, name: 'Macbook' },
            network: networkOf(
                async () => {
                    pressed.push('reach');
                    return await Promise.resolve(
                        (finds.length > 1 ? finds.shift() : finds[0]) ?? 'unread',
                    );
                },
                () => {
                    pressed.push('open');
                },
            ),
            permissions: async () => await Promise.resolve(granted),
            system: 'macos',
        },
        transport: (call, input, heard, word) => {
            if (call === 'setup.init' || call === 'setup.own') {
                asked.push([call, input, word]);
            }
            if (call === 'setup.init') {
                heard({ kind: 'line', line: JSON.stringify({ answer: { name: input.name } }) });
            }
            if (call === 'setup.own') {
                remedy = false;
                heard({ kind: 'line', line: JSON.stringify({ answer: {} }) });
            }
            if (call === 'navigation.read') {
                heard({ kind: 'line', line: tree() });
            }
            return () => undefined;
        },
    };
}

// value: the Guide of a release launched on what stands in, with the work it begins and what it last read.
function launchedOn(on: Stood) {
    const work = working(() => undefined);
    const launch = launched('release', []);
    const engine = stepsOn({
        shell: on.shell,
        transport: on.transport,
        work,
    });
    const guide = guiding(engine, on.shell, FLEET, questionsOf('Spwn'));
    const read: { last?: Walked } = {};
    const stop = guide.follow((walked) => {
        read.last = walked;
    });
    return { guide, launch, read, stop, work };
}

describe('guide', () => {
    test('the Guide overlay drags deeply, leaving its controls to Tauri', async () => {
        // Given - the first launch
        const { guide, stop, work } = launchedOn(stood('allowed'));
        const result = await component.render(<Guide begin={work.begin} guiding={guide} />);
        stop();
        // Then - the overlay delegates deep drags
        expect(result.html.text).toContain('class="gd-over v-a3" data-tauri-drag-region="deep"');
    });

    test('a first launch draws the Guide, and a Guide finished is not drawn again', async () => {
        // Given - a release on a shell that kept nothing
        const on = stood('allowed');
        const { guide, launch, stop, work } = launchedOn(on);
        const first = guidedAt(launch, on.shell.kept());

        // When - its Guide is drawn, walked to Ready and finished
        const result = await component.render(
            first ? <Guide begin={work.begin} guiding={guide} /> : <p>No Guide</p>,
            async (visitor) => {
                await visitor.see(heading('What do you call this Mac?'));
                await visitor.click(button('Skip'));
                await visitor.click(button('Skip'));
                await visitor.click(button('Skip'));
                await visitor.see(heading('Spwn runs. One thing is missing.'));
                await visitor.click(button('Open Spwn'));
            },
        );
        stop();

        // Then - it was drawn, it is gone, the shell kept that it was walked, and the next launch draws none
        expect(first).toBe(true);
        expect(result.html.text).not.toContain('gd-sheet');
        expect(on.shell.kept()).toBe('{"guide":"walked"}');
        expect(guidedAt(launched('release', []), on.shell.kept())).toBe(false);
    });

    test('a Guide left before its end is drawn again, even once the window kept a route; a launch that asks for a page draws none', () => {
        // Given - a shell that kept a route the window moved to while its Guide was not finished
        const on = stood('allowed');
        on.shell.keep(keeping(on.shell.kept(), '#/machines'));

        // Then - the next launch still draws the Guide, unless it asks for a page
        expect(on.shell.kept()).toBe('{"route":"#/machines"}');
        expect(guidedAt(launched('release', []), on.shell.kept())).toBe(true);
        expect(guidedAt(launched('dev', ['--page', 'machines']), undefined)).toBe(false);
    });

    test('a Guide finished after the window kept a route keeps both, and is not drawn again', () => {
        // Given - a release whose window kept a route before its Guide was walked
        const on = stood('allowed');
        on.shell.keep(keeping(on.shell.kept(), '#/machines'));
        const { guide, stop } = launchedOn(on);

        // When - the Guide is finished
        guide.finish();
        stop();

        // Then - the route and the mark are both kept, and no later launch draws the Guide
        expect(JSON.parse(on.shell.kept() ?? '')).toStrictEqual({
            guide: 'walked',
            route: '#/machines',
        });
        expect(guidedAt(launched('release', []), on.shell.kept())).toBe(false);
    });

    test('what the Guide reads is the steps of the desktop, from the device and the macOS its shell read', async () => {
        // Given - a release on Apple silicon with 212 GB free, nothing granted yet
        const on = stood('allowed');
        const { read, stop, work } = launchedOn(on);
        await work.settled();
        stop();

        // Then - the device is checked, the name macOS says is proposed, and each permission is as macOS holds it
        expect(read.last).toStrictEqual({
            hypervisor: { name: 'Tart', trust: 'trusted' },
            login: { on: false, said: ['off', 'Not asked'], switched: true },
            mac: { chip: 'apple', said: ['ok', 'Apple silicon · 212 GB free'] },
            name: 'Macbook',
            network: { found: 'untried', said: ['off', 'Not asked'] },
            notifications: { asked: true, said: ['off', 'Not asked'] },
        });
    });

    test('every act of a step reaches the desktop, which hands it the shell or the engine', async () => {
        // Given - a release whose macOS lets Local Network through, on the window's clock
        using scheduler = clock.run('2026-12-13T10:00:00Z');
        const on = stood('allowed');
        const { guide, read, stop, work } = launchedOn(on);
        await work.settled();

        // When - each step acts: the name, a try, the pane, the login item on, then Notifications, read again a second on
        const named = await guide.name('Studio');
        const reached = await guide.reach();
        await guide.pane();
        await guide.login(true);
        await guide.notify();
        await clock.advance(ANSWERED_EVERY);
        await work.settled();
        stop();

        // Then - the name went to the engine, every other press to the shell, and the Guide reads what they changed
        expect(on.asked).toStrictEqual([['setup.init', { name: 'Studio' }, {}]]);
        expect(on.pressed).toStrictEqual(['reach', 'open', 'login on', 'allow']);
        expect(named).toStrictEqual({ kind: 'done', said: 'This Mac is named Studio in Spwn.' });
        expect(reached.kind).toBe('done');
        expect(read.last).toMatchObject({
            login: { on: true, said: ['ok', 'Granted'], switched: true },
            name: 'Studio',
            network: { found: 'allowed', said: ['ok', 'Allowed'] },
            notifications: { asked: false, said: ['ok', 'Granted'] },
        });
    });

    test('a Local Network refused by macOS is read refused, and the login item is turned off by the same switch', async () => {
        // Given - a release whose macOS holds every ask
        const on = stood('refused-or-unreachable');
        const { guide, read, stop, work } = launchedOn(on);
        await work.settled();

        // When - Local Network is tried, and the login item turned on then off
        const reached = await guide.reach();
        await guide.login(true);
        await guide.login(false);
        await work.settled();
        stop();

        // Then - the try is a refusal in the desktop's words, and the item is off again
        expect(reached).toStrictEqual({
            kind: 'refused',
            said: 'Not allowed: open System Settings → Privacy & Security → Local Network.',
        });
        expect(on.pressed.filter((press) => press !== 'reach')).toStrictEqual([
            'login on',
            'login off',
        ]);
        expect(on.pressed[0]).toBe('reach');
        expect(read.last).toMatchObject({
            login: { on: false, switched: true },
            network: { found: 'refused', said: ['bad', 'Not allowed'] },
        });
    });

    test('a first ask macOS holds to its end is read not yet, never refused nor untried', async () => {
        // Given - a release whose macOS holds each ask while its prompt is up
        const on = stood('not-yet');
        const { guide, read, stop, work } = launchedOn(on);
        await work.settled();

        // When - Local Network is asked
        const asked = await guide.reach();
        await work.settled();
        stop();

        // Then - the press is refused in the words that name the prompt, and the step is read not allowed yet
        expect(asked.kind).toBe('refused');
        expect(asked.said).toContain('Not allowed yet: choose Allow in the prompt of macOS');
        expect(read.last).toMatchObject({
            network: { found: 'not-yet', said: ['warn', 'Not allowed yet'] },
        });
    });

    test('nothing is sent on the local network before the press, and an ask held is asked again by the same call when the window comes back', async () => {
        // Given - a release whose macOS holds the first ask while its prompt is up, then lets the next through
        const on = stood(['not-yet', 'allowed']);
        const returns = new Set<() => void>();
        const shell: Shell = {
            ...on.shell,
            focused: (heard) => {
                returns.add(heard);
                return () => {
                    returns.delete(heard);
                };
            },
        };
        const { guide, read, stop, work } = launchedOn({ ...on, shell });
        await work.settled();
        for (const back of returns) {
            back();
        }
        await work.settled();
        const before = [...on.pressed];

        // When - the owner presses the ask, answers Allow after it ended, and the window comes back to the front
        const pressed = await guide.reach();
        await work.settled();
        stop();

        // Then - nothing left before the press; the press was held, and the read after it asked again and says allowed
        expect(before).toStrictEqual([]);
        expect(pressed.kind).toBe('refused');
        expect(on.pressed).toStrictEqual(['reach', 'reach']);
        expect(read.last).toMatchObject({ network: { found: 'allowed', said: ['ok', 'Allowed'] } });
    });

    test('an account not set up for machines adds its step, whose act is the remedy of the engine with the owner yes', async () => {
        // Given - a release whose engine hands the remedy for an account not set up, on the window's clock
        using scheduler = clock.run('2026-12-13T10:00:00Z');
        const on = stood('allowed', true);
        const { guide, read, stop, work } = launchedOn(on);
        await work.settled();
        const before = read.last?.machines;

        // When - the step sets the account up with the owner's yes, and the tree is read again
        await guide.own({ kind: 'yes' });
        await clock.advance(EVERY);
        await work.settled();
        stop();

        // Then - the step said the question the remedy asks, the engine was asked with the yes, and the step is made
        expect(before).toStrictEqual({
            asks: {
                detail: 'Spwn runs machines of its own, on its own tart, in this account. Only one account of a Mac should say yes.',
                kind: 'yes',
                loses: 'Nothing: the file it makes stays until you remove it.',
                title: 'Run machines in this account?',
                verb: 'Set up',
            },
            made: false,
            said: ['warn', 'Not set up'],
        });
        expect(on.asked).toStrictEqual([['setup.own', {}, { confirmed: true }]]);
        expect(read.last?.machines).toStrictEqual({ made: true, said: ['ok', 'Set up'] });
    });

    test('the setup of the account is not made without the yes its remedy asks', async () => {
        // Given - a release whose engine hands the remedy for an account not set up
        const on = stood('allowed', true);
        const { guide, stop, work } = launchedOn(on);
        await work.settled();

        // When - the setup is pressed with no answer, then with a name where a yes is asked
        const alone = await guide.own();
        const typed = await guide.own({ kind: 'typed', name: 'Studio' });
        await work.settled();
        stop();

        // Then - both are refused, and the engine was never asked
        expect(alone).toStrictEqual({
            kind: 'refused',
            said: 'Nothing was done: this asks your word first.',
        });
        expect(typed.kind).toBe('refused');
        expect(on.asked).toStrictEqual([]);
    });
});
