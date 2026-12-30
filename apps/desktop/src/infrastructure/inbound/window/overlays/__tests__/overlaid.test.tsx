import {
    button,
    component,
    content,
    dialog,
    disabled,
    enabled,
    field,
    focused,
    heading,
    option,
} from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Fleet } from '../../../../../application/fleet/gateway.ts';
import { UNSERVED } from '../../../../../application/fleet/read.ts';
import { Overlaid } from '../overlaid.tsx';
import { drawn, pageOf } from './questions.tsx';
import { aroundIn, copying, fleetOf, NOW, stood } from './world.ts';

describe('Overlaid', () => {
    test('escape cancels a stop and gives the focus back; Enter confirms it', async () => {
        // Given - the fleet of the demo
        const result = await component.render(drawn(), async (visitor) => {
            // When - the owner opens the stop, cancels it, then confirms it with Enter
            await visitor.click(button('Open Stop'));
            await visitor.see(heading('Stop domekitchen-linux?'));
            await visitor.see(focused(button('Stop')));
            await visitor.see(content('spwn-next machines stop domekitchen-linux'));
            await visitor.press('Escape');
            await visitor.gone(heading('Stop domekitchen-linux?'));
            await visitor.see(focused(button('Open Stop')));
            await visitor.see(content('cancelled'));
            await visitor.click(button('Open Stop'));
            await visitor.see(focused(button('Stop')));
            await stood();
            await visitor.press('Enter');
            await visitor.see(content('answered yes'));
        });

        // Then - only the second attempt confirms the stop
        expect(result.html.text).toContain('answered yes');
    });

    test('a delete waits for its name to be typed, Enter dead until then', async () => {
        // Given - the fleet of the demo
        const result = await component.render(drawn(), async (visitor) => {
            // When - try Enter before and after typing the exact guest name
            await visitor.click(button('Open Delete'));
            await visitor.see(focused(field('Type tmp-bench9 to confirm')));
            await visitor.see(disabled(button('Delete', { exact: true })));
            await visitor.press('Enter');
            await visitor.see(heading('Delete tmp-bench9?'));
            await visitor.fill(field('Type tmp-bench9 to confirm'), 'tmp-bench9');
            await visitor.see(enabled(button('Delete', { exact: true })));
            await stood();
            await visitor.press('Enter');
            await visitor.see(content('answered typed'));
        });

        // Then - the caller receives a typed confirmation for the guest
        expect(result.html.text).toContain('answered typed');
    });

    test('an unlink is blocked while machines run on the device', async () => {
        // Given - the fleet of the demo
        const result = await component.render(drawn(), async (visitor) => {
            // When - try to unlink the Mac mini while it has a running guest
            await visitor.click(button('Open Unlink'));
            await visitor.see(content('Resolve each line above first'));
            await visitor.see(disabled(field('Type mac-mini to confirm')));
            await visitor.see(disabled(button('Unlink', { exact: true })));
        });

        // Then - the sheet tells the owner how to free the device before unlinking it
        expect(result.html.text).toContain('Move or delete it');
    });

    test('a dangerous act with no name to type focuses Cancel', async () => {
        // Given - the fleet of the demo
        const result = await component.render(drawn(), async (visitor) => {
            // When - remove the shared setting
            await visitor.click(button('Open Remove'));
            await visitor.see(focused(button('Cancel')));
        });

        // Then - the sheet explains what the affected machines will inherit
        expect(result.html.text).toContain('Each machine below falls back');
    });

    test.each([
        ['takes the command', true],
        ['refuses it', false],
    ])('copy says Copied only when the clipboard %s', async (_, takes) => {
        // Given - a clipboard that takes the command or refuses it
        const written: string[] = [];
        const result = await copying(
            written,
            takes,
            async () =>
                await component.render(drawn(), async (visitor) => {
                    // When - the owner copies the stop's command
                    await visitor.click(button('Open Stop'));
                    await visitor.click(button('Copy the command'));
                    await visitor.press('Escape');
                    await visitor.see(content('cancelled'));
                }),
        );

        // Then - the command was written, and Copied is said only when the clipboard took it
        expect(written).toStrictEqual(['spwn-next machines stop domekitchen-linux']);
        expect(result.html.text.includes('Copied: spwn-next machines stop domekitchen-linux')).toBe(
            takes,
        );
    });

    test('check now says nothing changes', async () => {
        // Given - the fleet of the demo
        const result = await component.render(drawn(), async (visitor) => {
            // When - inspect the command that checks the Mac mini
            await visitor.click(button('Open Check now'));
            await visitor.see(content('spwn-next checks run --on mac-mini'));
        });

        // Then - the owner knows the check leaves the device unchanged
        expect(result.html.text).toContain('Nothing on it changes.');
    });

    test('an act the source does not carry is drawn closed, with no command invented', async () => {
        // Given - the fleet of the demo
        const result = await component.render(drawn('unserved'), async (visitor) => {
            await visitor.click(button('Open Free'));
            await visitor.see(content('Not built yet'));
            await visitor.see(disabled(button('Free space', { exact: true })));
        });

        // Then - its line is marked closed, and no command is said
        expect(result.html.text).not.toContain('spwn storage free --on mac-mini');
        expect(result.html.text).not.toContain('spwn-next storage free --on mac-mini');
        expect(result.html.text).toContain('<div class="cmdline" data-closed=""');
    });

    test('what the overlays say is said in the one live region of the window', async () => {
        // Given - the fleet of the demo, and a stop confirmed
        const result = await component.render(drawn(), async (visitor) => {
            await visitor.click(button('Open Stop'));
            await visitor.see(focused(button('Stop')));
            await stood();
            await visitor.press('Enter');
            await visitor.see(content('answered yes'));
        });

        // Then - the document holds one live region, the shell's
        expect(result.html.text.match(/aria-live=/gu)).toHaveLength(1);
        expect(result.html.text).toContain(
            '<div aria-live="polite" class="vh-only" id="live" role="status">',
        );
    });

    test('pressing Escape closes the guest menu and returns focus to More actions', async () => {
        // Given - the fleet of the demo
        const result = await component.render(drawn(), async (visitor) => {
            // When - open the guest menu and dismiss it with Escape
            await visitor.click(button('More actions for domekitchen-linux'));
            await visitor.see(content('Rebuild from its Machinefile…', { exact: false }));
            await visitor.see(content('Not available yet.'));
            await visitor.press('Escape');
            await visitor.see(focused(button('More actions for domekitchen-linux')));
        });

        // Then - the menu closes without a command and focus returns to its trigger
        expect(result.html.text).not.toContain('Rebuild from its Machinefile…');
        expect(result.html.text).toContain('nothing answered');
    });

    test('a name that exists closes Spawn it; a free one spawns and opens Machines', async () => {
        // Given - the fleet of the demo
        const result = await component.render(drawn(), async (visitor) => {
            await visitor.click(button('Spawn a computer'));
            await visitor.see(heading('Spawn a computer'));
            await visitor.fill(field('Name', { exact: false }), 'domekitchen-linux');
            await visitor.see(content('domekitchen-linux exists:', { exact: false }));
            await visitor.see(disabled(button('Spawn it', { exact: false })));
            await visitor.fill(field('Name', { exact: false }), 'web-9');
            await visitor.see(
                content('spwn-next machines create web-9 --from software-developer --on mac-mini'),
            );
            await stood();
            await visitor.press('Enter');
            await visitor.see(content('Spawning…', { exact: false }));
            await visitor.gone(content('Spawning…', { exact: false }));
            await visitor.see(focused(heading('Machines')));
        });

        // Then - the sheet closes on the Machines route
        expect(globalThis.location.hash).toBe('#/machines');
        expect(result.html.text).not.toContain('Spawn a computer?');
    });

    test('a spawn opened before the Library is read opens its sheet and asks the Library again', async () => {
        // Given - a fleet whose Library is not read the first time it is asked
        const fleet = fleetOf();
        let asked = 0;
        const late: Fleet = {
            ...fleet,
            library: (heard) => {
                asked += 1;
                if (asked === 1) {
                    heard({ kind: 'unread', said: 'no engine answers' });
                    return () => undefined;
                }
                return fleet.library(heard);
            },
        };
        globalThis.history.replaceState(null, '', '#/machines');
        await component.render(
            <Overlaid
                clock={() => NOW}
                fleet={late}
                pages={[pageOf(late, aroundIn(fleet).view)]}
                tabs={[]}
            />,
            async (visitor) => {
                await visitor.click(button('Spawn a computer'));
                await visitor.see(heading('Spawn a computer'));
                await visitor.see(enabled(button('Spawn it', { exact: false })));
            },
        );

        // Then - the Library was asked again, and the sheet opened on it
        expect(asked).toBe(2);
    });

    test.each(['button', 'shortcut'])(
        'opening Find by %s offers to stop the selected guest',
        async (opener) => {
            // Given - the demo fleet includes two guests on domekitchen
            const overlay = drawn();

            // When - find the Linux guest from the palette and open its Stop action
            const result = await component.render(overlay, async (visitor) => {
                await (opener === 'button'
                    ? visitor.click(button('Find or do (⌘K)'))
                    : visitor.press('Meta>}k{/Meta'));
                await visitor.see(dialog('Find or do'));
                await visitor.fill(field('Find a machine, a page or an action…'), 'stop dome');
                await visitor.see(option('Stop domekitchen-linux…'));
                await visitor.press('Enter');
                await visitor.see(heading('Stop domekitchen-linux?'));
                await visitor.see(focused(button('Stop')));
            });

            // Then - the confirmation shows the exact command for that guest
            expect(result.html.text).toContain('spwn-next machines stop domekitchen-linux');
            expect(result.errors.text).toBe('');
        },
    );

    test('on the engine source, which serves no rules, no hour shows as the one set', async () => {
        // Given - the engine source, which serves no rules
        let pressedAtOpen = -1;
        const result = await component.render(drawn('unserved'), async (visitor) => {
            // When - the owner opens the upkeep time
            await visitor.click(button('Change…'));
            await visitor.see(dialog('When Nightly upkeep runs'));
            pressedAtOpen = document.querySelectorAll('#ovl [aria-pressed="true"]').length;
            await visitor.see(disabled(button('Run', { exact: true })));
        });

        // Then - no hour of the demo is drawn as the one set
        expect(pressedAtOpen).toBe(0);
        expect(result.html.text).not.toContain('Run at 03:00');
    });

    test('with the rules unserved, the verb opens once an hour is picked, the demo hour included', async () => {
        // Given - a source that carries the upkeep act but serves no rules
        globalThis.history.replaceState(null, '', '#/machines');
        const served = fleetOf();
        const fleet: Fleet = {
            ...served,
            rules: (heard) => {
                heard({ at: NOW, kept: false, kind: 'read', value: UNSERVED });
                return () => undefined;
            },
        };
        const result = await component.render(
            <Overlaid
                clock={() => NOW}
                fleet={fleet}
                pages={[pageOf(fleet, aroundIn(fleet).view)]}
                tabs={[]}
            />,
            async (visitor) => {
                // When - the owner opens the upkeep time and picks 03:00
                await visitor.click(button('Change…'));
                await visitor.see(dialog('When Nightly upkeep runs'));
                await visitor.see(disabled(button('Run', { exact: true })));
                await visitor.click(button('03:00'));
                await visitor.see(enabled(button('Run at 03:00')));
            },
        );

        // Then - the command names the hour picked
        expect(result.html.text).toContain('spwn-next upkeep set --at 03:00');
    });

    test('a new hour runs and is said in a toast', async () => {
        // Given - the fleet of the demo
        const result = await component.render(drawn(), async (visitor) => {
            await visitor.click(button('Change…'));
            await visitor.see(dialog('When Nightly upkeep runs'));
            // When - change the hour and confirm it
            await visitor.click(button('05:00'));
            await visitor.click(button('Run at 05:00'));
            await visitor.see(content('Nightly upkeep runs at 05:00', { exact: false }));
        });

        // Then - the announcement gives the new schedule and the picker closes
        expect(result.html.text).toContain('Nightly upkeep runs at 05:00');
        expect(result.html.text).not.toContain('When Nightly upkeep runs');
    });
});
