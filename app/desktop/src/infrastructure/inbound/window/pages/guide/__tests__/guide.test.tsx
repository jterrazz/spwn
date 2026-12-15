import { button, component, content, disabled, field, focused, heading } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { working } from '../../../../../../application/gateway/work.ts';
import { Guide } from '../guide.tsx';
import type { Guiding } from '../guiding.ts';
import { ALLOWED, FIRST, NOT_YET, REFUSED, staged, UNOWNED } from './walked.ts';

const flat = (text: string): string => text.replaceAll(/\s+/gu, ' ');

function drawn(guiding: Guiding, start = 0) {
    return <Guide begin={working(() => undefined).begin} guiding={guiding} start={start} />;
}

describe('guide', () => {
    test('opens on the name step: a question, the sleeping ghost that carries the name, and what was checked', async () => {
        // Given - the Guide of a first launch
        const { guiding } = staged(FIRST);
        const result = await component.render(drawn(guiding), async (visitor) => {
            await visitor.see(focused(heading('What do you call this Mac?')));
            await visitor.see(disabled(button('Reach your machines')));
        });

        // Then - step 1 of 4, the ghost asleep, the name proposed, the device checked, and nothing forced
        const html = result.html.text;
        const text = flat(result.content.text);
        expect(
            ['aria-label="Step 1 of 4"', 'class="ghost sleep"', 'value="Macbook"'].filter(
                (part) => !html.includes(part),
            ),
        ).toStrictEqual([]);
        expect(text).toContain('z z Macbook What do you call this Mac? Its name in your fleet.');
        expect(text).toContain('Apple silicon 212 GB free Tart, trusted');
        expect(text).toContain('Nothing here is forced. Skip any step and Spwn still runs.');
    });

    test('the name typed is saved once by Continue, which moves on; Skip saves nothing', async () => {
        // Given - a name typed, saved, then the step left and come back to by its dot
        const saved = staged(FIRST);
        await component.render(drawn(saved.guiding), async (visitor) => {
            await visitor.fill(field('Name'), 'Studio');
            await visitor.click(button('Continue'));
            await visitor.see(heading('Let Spwn reach your machines'));
            await visitor.click(button('Name this Mac'));
            await visitor.click(button('Continue'));
            await visitor.see(heading('Let Spwn reach your machines'));
        });
        const skipped = staged(FIRST);
        await component.render(drawn(skipped.guiding), async (visitor) => {
            await visitor.click(button('Skip'));
            await visitor.see(heading('Let Spwn reach your machines'));
        });

        // Then - the engine was asked the name once, and never by a Skip
        expect(saved.calls).toStrictEqual(['name Studio']);
        expect(skipped.calls).toStrictEqual([]);
    });

    test('a name the engine refuses keeps the step and says why', async () => {
        // Given - an engine that refuses the name
        const { calls, guiding } = staged(FIRST, {
            answers: { 'name Studio': { kind: 'refused', said: 'The name was not saved.' } },
        });
        const result = await component.render(drawn(guiding), async (visitor) => {
            await visitor.fill(field('Name'), 'Studio');
            await visitor.click(button('Continue'));
            await visitor.see(content('The name was not saved.'));
        });

        // Then - still on the name step, the refusal said under it
        expect(calls).toStrictEqual(['name Studio']);
        expect(flat(result.content.text)).toContain('What do you call this Mac?');
    });

    test('the step of Local Network previews the prompt of macOS, and its button asks once and walks on when macOS allows', async () => {
        // Given - the step before any ask, whose ask macOS lets through
        const { calls, guiding } = staged(FIRST, { after: { reach: { network: ALLOWED } } });
        const result = await component.render(drawn(guiding, 1), async (visitor) => {
            await visitor.see(content('macOS will ask'));
            await visitor.click(button('Allow Local Network'));
            await visitor.see(focused(heading('Keep Spwn close')));
            await visitor.click(button('Reach your machines'));
            await visitor.see(content('macOS lets Spwn through. Your machines can answer.'));
            await visitor.see(button('Continue'));
        });

        // Then - one ask, the walk moved on by itself; back on the step, the preview says Allowed and no fallback is left
        expect(calls).toStrictEqual(['reach']);
        expect(result.html.text).toContain('data-ln="allowed"');
        expect(result.html.text).toContain('<small>macOS asked</small>');
        expect(flat(result.content.text)).not.toContain('No prompt, or refused before?');
    });

    test('an ask macOS holds while its prompt may still be up keeps the step, offers Try again and System Settings, and claims no refusal', async () => {
        // Given - the step before any ask, whose first ask macOS holds to its end
        const said = 'Not allowed yet: choose Allow in the prompt of macOS, then Try again.';
        const { calls, guiding } = staged(FIRST, {
            after: { reach: { network: NOT_YET } },
            answers: { reach: { kind: 'refused', said } },
        });
        const result = await component.render(drawn(guiding, 1), async (visitor) => {
            await visitor.click(button('Allow Local Network'));
            await visitor.see(
                content(
                    'macOS has not let Spwn through yet. Choose Allow in its prompt, then try again.',
                ),
            );
            await visitor.click(button('Open System Settings'));
            await visitor.click(button('Try again'));
        });

        // Then - the step is kept, its pick still Allow; the pane opened, the same call asked again; said once, its words
        const text = flat(result.content.text);
        expect(calls).toStrictEqual(['reach', 'pane', 'reach']);
        expect(result.html.text).toContain('data-ln="not-yet"');
        expect(text).toContain('Let Spwn reach your machines');
        expect(text).toContain(
            'Not allowed yet No prompt, or refused before? Open System Settings',
        );
        expect([text.includes('macOS refused'), text.includes(said)]).toStrictEqual([false, false]);
    });

    test('a Local Network refused offers System Settings, then Try again', async () => {
        // Given - the step after macOS refused
        const { calls, guiding } = staged({ ...FIRST, network: REFUSED });
        const result = await component.render(drawn(guiding, 1), async (visitor) => {
            await visitor.see(content('macOS refused. A new machine would never answer.'));
            await visitor.click(button('Open System Settings'));
            await visitor.click(button('Try again'));
        });

        // Then - the pane was opened, a try made, and the pick drawn is the refusal
        expect(calls).toStrictEqual(['pane', 'reach']);
        expect(result.html.text).toContain('data-ln="denied"');
        expect(flat(result.content.text)).toContain(
            'Turn Spwn on in System Settings, under Privacy & Security, Local Network. Try again',
        );
    });

    test('an ask that answered nothing the app can read says so, and claims nothing', async () => {
        // Given - an ask the desktop could not read
        const said = 'Not read: the ask answered nothing Spwn can read.';
        const { guiding } = staged(FIRST, { answers: { reach: { kind: 'refused', said } } });
        const result = await component.render(drawn(guiding, 1), async (visitor) => {
            await visitor.click(button('Allow Local Network'));
            await visitor.see(content(said));
        });

        // Then - the step is kept and still previews the prompt, allowed nowhere
        expect(result.html.text).toContain('data-ln="untried"');
        expect(flat(result.content.text)).toContain('Let Spwn reach your machines');
    });

    test('the two tiles turn the login item and ask for Notifications, and a tile with nothing to do is closed', async () => {
        // Given - a login item on, Notifications never asked, then a macOS that granted them
        const { calls, guiding } = staged(FIRST, {
            after: {
                'login off': { login: { on: false, said: ['off', 'Not asked'], switched: true } },
                notify: { notifications: { asked: false, said: ['ok', 'Granted'] } },
            },
        });
        const result = await component.render(drawn(guiding, 2), async (visitor) => {
            await visitor.see(heading('Keep Spwn close'));
            await visitor.click(button('Open at login', { exact: false }));
            await visitor.see(content('Off'));
            await visitor.click(button('Notifications', { exact: false }));
            await visitor.see(content('Granted'));
        });

        // Then - the item was turned off, macOS asked once, and the granted tile asks no more
        expect(calls).toStrictEqual(['login off', 'notify']);
        expect(result.html.text).toContain('aria-disabled="true"');
    });

    test('the step that sets the account up asks the yes, then sets it up once, then goes on', async () => {
        // Given - an engine that asks this account to be set up for machines, with the owner's yes
        const { calls, guiding } = staged(
            { ...FIRST, machines: UNOWNED },
            { after: { 'own yes': { machines: { made: true, said: ['ok', 'Set up'] } } } },
        );
        let pressed: readonly string[] = [];
        const result = await component.render(drawn(guiding, 3), async (visitor) => {
            await visitor.see(heading('Run machines on this Mac?'));
            await visitor.click(button('Set up'));
            await visitor.see(content('Run machines in this account?'));
            pressed = [...calls];
            await visitor.click(button('Set up'));
            await visitor.see(button('Continue'));
        });

        // Then - five steps, nothing made by the first press, and the setup made once, on the yes
        expect(pressed).toStrictEqual([]);
        expect(calls).toStrictEqual(['own yes']);
        expect(result.html.text).toContain('aria-label="Step 4 of 5"');
    });

    test('the question of the setup left by Cancel makes nothing, and draws the step again', async () => {
        // Given - an engine that asks this account to be set up for machines, with the owner's yes
        const { calls, guiding } = staged({ ...FIRST, machines: UNOWNED });
        await component.render(drawn(guiding, 3), async (visitor) => {
            await visitor.click(button('Set up'));
            await visitor.see(content('Run machines in this account?'));
            await visitor.click(button('Cancel'));
            await visitor.see(button('Skip'));
        });

        // Then - the setup was never asked
        expect(calls).toStrictEqual([]);
    });

    test('the ghost wakes at Ready, and Open Spwn finishes the Guide, which is drawn no more', async () => {
        // Given - Ready with Local Network allowed
        const { calls, guiding } = staged({ ...FIRST, network: ALLOWED });
        let awake = '';
        const result = await component.render(drawn(guiding, 3), async (visitor) => {
            await visitor.see(heading('Macbook is ready'));
            awake = document.querySelector('.gd-who')?.outerHTML ?? '';
            await visitor.click(button('Open Spwn'));
        });

        // Then - the ghost breathed, the Guide was finished, and nothing of it is left
        expect(awake).toContain('class="gd-who awake"');
        expect(awake).toContain('class="ghost breath"');
        expect(calls).toStrictEqual(['finish']);
        expect(result.html.text).not.toContain('gd-sheet');
        expect(document.body.classList.contains('guide')).toBe(false);
    });

    test('a Ready with Local Network missing says so and offers Permissions, which finishes the Guide on Settings', async () => {
        // Given - Ready before any try of Local Network
        const { calls, guiding } = staged(FIRST);
        await component.render(drawn(guiding, 3), async (visitor) => {
            await visitor.see(heading('Spwn runs. One thing is missing.'));
            await visitor.click(button('Open Permissions'));
        });

        // Then - the Guide is finished and the window is on Settings
        expect(calls).toStrictEqual(['finish']);
        expect(globalThis.location.hash).toBe('#/settings');
    });

    test('a dot goes back to a step walked, never ahead, and Back goes one step back', async () => {
        // Given - the Guide on its third step
        const { guiding } = staged(FIRST);
        const result = await component.render(drawn(guiding, 2), async (visitor) => {
            await visitor.see(disabled(button('Ready')));
            await visitor.click(button('Back'));
            await visitor.see(heading('Let Spwn reach your machines'));
            await visitor.click(button('Name this Mac'));
            await visitor.see(heading('What do you call this Mac?'));
        });

        // Then - on the first step, which has no Back
        expect(result.html.text).toContain('aria-label="Step 1 of 4"');
        expect(flat(result.content.text)).not.toContain('Back');
    });
});
