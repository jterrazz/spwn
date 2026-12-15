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
import { useState } from 'react';
import type { ReactElement } from 'react';
import { describe, expect, test } from 'vitest';

import { actOf } from '../../../../../application/fleet/acts.ts';
import type { Fleet } from '../../../../../application/fleet/gateway.ts';
import type { Call } from '../../../../../application/fleet/model.ts';
import { UNSERVED } from '../../../../../application/fleet/read.ts';
import type { View } from '../../../../../application/fleet/viewed.ts';
import { usePage } from '../../shell/context.tsx';
import type { PageModule } from '../../shell/modules.ts';
import { Overlaid, useOverlays } from '../overlaid.tsx';
import { nothingOf } from '../spawn.tsx';
import { aroundIn, fleetOf, NOW } from './world.ts';

const CALLS: Readonly<Record<string, Call>> = {
    'Open Delete': { inputs: { name: 'tmp-bench4' }, name: 'machines.delete' },
    'Open Remove': { inputs: { for: 'all', name: 'awake' }, name: 'settings.unset' },
    'Open Check now': { inputs: { machine: 'mac-mini' }, name: 'checks.run' },
    'Open Stop': { inputs: { names: ['development-linux'] }, name: 'machines.stop' },
    'Open Unlink': { inputs: { device: 'mac-mini' }, name: 'devices.forget' },
};

function pageOf(fleet: Fleet, view: View): PageModule {
    function Asking(): ReactElement {
        const { ask } = usePage();
        const overlays = useOverlays();
        const [said, setSaid] = useState('nothing answered');
        return (
            <>
                <h1>Machines</h1>
                <p>{said}</p>
                {Object.entries(CALLS).map(([name, call]) => (
                    <button
                        key={name}
                        onClick={() => {
                            void (async () => {
                                const answer = await ask(actOf(call, view, fleet.built));
                                setSaid(
                                    answer === undefined ? 'cancelled' : `answered ${answer.kind}`,
                                );
                            })();
                        }}
                        type="button"
                    >
                        {name}
                    </button>
                ))}
                <button
                    aria-label="More actions for development-linux"
                    onClick={(event) => {
                        overlays.menu('development-linux', event.currentTarget);
                    }}
                    type="button"
                >
                    ⋯
                </button>
                <button
                    onClick={() => {
                        overlays.spawn({ machinefile: 'webdev' });
                    }}
                    type="button"
                >
                    Spawn a computer
                </button>
                <button
                    onClick={() => {
                        overlays.upkeep();
                    }}
                    type="button"
                >
                    Change…
                </button>
            </>
        );
    }
    return { Page: Asking, routes: ['machines'] };
}

function drawn(variant: 'drawn' | 'unserved' = 'drawn'): ReactElement {
    globalThis.history.replaceState(null, '', '#/machines');
    const fleet = fleetOf(variant);
    return (
        <Overlaid
            clock={() => NOW}
            fleet={fleet}
            pages={[pageOf(fleet, aroundIn(fleet).view)]}
            tabs={[]}
        />
    );
}

describe('Overlaid', () => {
    test('escape cancels a stop and gives the focus back; Enter confirms it', async () => {
        // Given - the fleet of the demo
        const result = await component.render(drawn(), async (visitor) => {
            // When - the owner opens the stop, cancels it, then confirms it with Enter
            await visitor.click(button('Open Stop'));
            await visitor.see(heading('Stop development-linux?'));
            await visitor.see(focused(button('Stop')));
            await visitor.see(content('spwn machines stop development-linux'));
            await visitor.press('Escape');
            await visitor.gone(heading('Stop development-linux?'));
            await visitor.see(focused(button('Open Stop')));
            await visitor.see(content('cancelled'));
            await visitor.click(button('Open Stop'));
            await visitor.see(focused(button('Stop')));
            await visitor.press('Enter');
            await visitor.see(content('answered yes'));
        });

        // Then - the sheet said the act, its device's bar and its command
        expect(result.html.text).toContain('answered yes');
    });

    test('a delete waits for its name to be typed, Enter dead until then', async () => {
        // Given - the fleet of the demo
        const result = await component.render(drawn(), async (visitor) => {
            await visitor.click(button('Open Delete'));
            await visitor.see(focused(field('Type tmp-bench4 to confirm')));
            await visitor.see(disabled(button('Delete', { exact: true })));
            await visitor.press('Enter');
            await visitor.see(heading('Delete tmp-bench4?'));
            await visitor.fill(field('Type tmp-bench4 to confirm'), 'tmp-bench4');
            await visitor.see(enabled(button('Delete', { exact: true })));
            await visitor.press('Enter');
            await visitor.see(content('answered typed'));
        });

        // Then - it holds
        expect(result.html.text).toContain('answered typed');
    });

    test('an unlink is blocked while machines run on the device', async () => {
        // Given - the fleet of the demo
        const result = await component.render(drawn(), async (visitor) => {
            await visitor.click(button('Open Unlink'));
            await visitor.see(content('Resolve each line above first'));
            await visitor.see(disabled(field('Type mac-mini to confirm')));
            await visitor.see(disabled(button('Unlink', { exact: true })));
        });

        // Then - it holds
        expect(result.html.text).toContain('Move or delete it');
    });

    test('a dangerous act with no name to type focuses Cancel', async () => {
        // Given - the fleet of the demo
        const result = await component.render(drawn(), async (visitor) => {
            await visitor.click(button('Open Remove'));
            await visitor.see(focused(button('Cancel')));
        });

        // Then - it holds
        expect(result.html.text).toContain('Each machine below falls back');
    });

    test.each([
        ['takes the command', true],
        ['refuses it', false],
    ])('copy says Copied only when the clipboard %s', async (_, takes) => {
        // Given - a clipboard that takes the command or refuses it
        const written: string[] = [];
        const clipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
        Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: {
                writeText: async (line: string): Promise<void> => {
                    written.push(line);
                    await Promise.resolve();
                    if (!takes) {
                        throw new Error('refused');
                    }
                },
            },
        });
        const result = await component.render(drawn(), async (visitor) => {
            // When - the owner copies the stop's command
            await visitor.click(button('Open Stop'));
            await visitor.click(button('Copy the command'));
            await visitor.press('Escape');
            await visitor.see(content('cancelled'));
        });
        if (clipboard === undefined) {
            Reflect.deleteProperty(navigator, 'clipboard');
        } else {
            Object.defineProperty(navigator, 'clipboard', clipboard);
        }

        // Then - the command was written, and Copied is said only when the clipboard took it
        expect(written).toStrictEqual(['spwn machines stop development-linux']);
        expect(result.html.text.includes('Copied: spwn machines stop development-linux')).toBe(
            takes,
        );
    });

    test('check now says nothing changes', async () => {
        // Given - the fleet of the demo
        const result = await component.render(drawn(), async (visitor) => {
            await visitor.click(button('Open Check now'));
            await visitor.see(content('spwn check mac-mini'));
        });

        // Then - it holds
        expect(result.html.text).toContain('Nothing on it changes.');
    });

    test('an act the source does not carry is drawn closed, with no command invented', async () => {
        // Given - the fleet of the demo
        const result = await component.render(drawn('unserved'), async (visitor) => {
            await visitor.click(button('Open Check now'));
            await visitor.see(content('Not built yet'));
            await visitor.see(disabled(button('Check now', { exact: true })));
        });

        // Then - its line is marked closed, and no command is said
        expect(result.html.text).not.toContain('spwn check mac-mini');
        expect(result.html.text).toContain('<div class="cmdline" data-closed=""');
    });

    test('what the overlays say is said in the one live region of the window', async () => {
        // Given - the fleet of the demo, and a stop confirmed
        const result = await component.render(drawn(), async (visitor) => {
            await visitor.click(button('Open Stop'));
            await visitor.see(focused(button('Stop')));
            await visitor.press('Enter');
            await visitor.see(content('answered yes'));
        });

        // Then - the document holds one live region, the shell's
        expect(result.html.text.match(/aria-live=/gu)).toHaveLength(1);
        expect(result.html.text).toContain(
            '<div aria-live="polite" class="vh-only" id="live" role="status">',
        );
    });

    test('it opens on its first item and Escape gives the focus back', async () => {
        // Given - the fleet of the demo
        const result = await component.render(drawn(), async (visitor) => {
            await visitor.click(button('More actions for development-linux'));
            await visitor.see(content('Rebuild from its Machinefile…', { exact: false }));
            await visitor.press('Escape');
            await visitor.see(focused(button('More actions for development-linux')));
        });

        // Then - it holds
        expect(result.html.text).toContain('More actions for development-linux');
    });

    test('a name that exists closes Spawn it; a free one spawns and opens Machines', async () => {
        // Given - the fleet of the demo
        const result = await component.render(drawn(), async (visitor) => {
            await visitor.click(button('Spawn a computer'));
            await visitor.see(heading('Spawn a computer'));
            await visitor.fill(field('Name', { exact: false }), 'development-linux');
            await visitor.see(content('development-linux exists:', { exact: false }));
            await visitor.see(disabled(button('Spawn it', { exact: false })));
            await visitor.fill(field('Name', { exact: false }), 'web-9');
            await visitor.see(
                content('spwn machines create web-9 --from software-developer --on macbook-pro'),
            );
            await visitor.press('Enter');
            await visitor.see(content('Spawning…', { exact: false }));
            await visitor.gone(content('Spawning…', { exact: false }));
            await visitor.see(focused(heading('Machines')));
        });

        // Then - it holds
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

    test('a spawn with nothing to spawn from says why in words', () => {
        // Given - a view with no Library read, then one whose devices do not answer
        const view = aroundIn(fleetOf()).view;

        // Then - each says its reason
        expect(nothingOf({ ...view, library: [] })).toContain('The Library is not read yet');
        expect(nothingOf({ ...view, devices: [] })).toBe(
            'No device answers, so there is nowhere to spawn a machine.',
        );
    });

    test('find opens it, a query finds the act, and Enter asks it', async () => {
        // Given - the fleet of the demo
        const result = await component.render(drawn(), async (visitor) => {
            await visitor.click(button('Find or do (⌘K)'));
            await visitor.see(dialog('Find or do'));
            await visitor.fill(field('Find a machine, a page or an action…'), 'stop dev');
            await visitor.see(option('Stop development-linux…'));
            await visitor.press('Enter');
            await visitor.see(heading('Stop development-linux?'));
        });

        // Then - it holds
        expect(result.html.text).toContain('spwn machines stop development-linux');
    });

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
        expect(result.html.text).toContain('spwn upkeep --at 03:00');
    });

    test('a new hour runs and is said in a toast', async () => {
        // Given - the fleet of the demo
        const result = await component.render(drawn(), async (visitor) => {
            await visitor.click(button('Change…'));
            await visitor.see(dialog('When Nightly upkeep runs'));
            await visitor.click(button('05:00'));
            await visitor.click(button('Run at 05:00'));
            await visitor.see(content('Nightly upkeep runs at 05:00', { exact: false }));
        });

        // Then - it holds
        expect(result.html.text).toContain('05:00');
    });
});
