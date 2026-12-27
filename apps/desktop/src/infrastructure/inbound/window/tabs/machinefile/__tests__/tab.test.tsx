import { button, component, content, dialog, focused } from '@jterrazz/test';
import type { ReactElement } from 'react';
import { describe, expect, test } from 'vitest';

import type { Act, Ask } from '../../../../../../application/fleet/acts.ts';
import type { Fleet } from '../../../../../../application/fleet/gateway.ts';
import type { MachineMachinefile } from '../../../../../../application/fleet/model.ts';
import type { Follow } from '../../../../../../application/fleet/read.ts';
import { working } from '../../../../../../application/gateway/work.ts';
import type { Route } from '../../../../../../application/routes/route.ts';
import { line } from '../../../../../outbound/engine/fleet/__tests__/bench.ts';
import { check } from '../../../../../outbound/engine/fleet/__tests__/drift.ts';
import { Overlaying } from '../../../overlays/__tests__/given.tsx';
import { module as machinePage } from '../../../pages/machine/page.tsx';
import { Composed } from '../../../shell/composed.tsx';
import { PageGiven } from '../../../shell/context.tsx';
import type { PageContext } from '../../../shell/context.tsx';
import { module } from '../tab.tsx';
import { fixture, NOW } from './joined.ts';
import { opened as openedOn } from './opened.tsx';

const silent: Follow<MachineMachinefile> = () => () => undefined;

function keep(name: string): void {
    document.querySelector<HTMLElement>(`[aria-label="${name}"] button:last-child`)?.click();
}

type Drawn = {
    readonly asked: Act[];
    readonly opened: Route[];
    readonly overlays: string[];
    readonly said: string[];
};

function drawn(
    machine: string,
    fleet: Fleet = fixture(),
): { readonly page: ReactElement; readonly seen: Drawn } {
    const seen: Drawn = { asked: [], opened: [], overlays: [], said: [] };
    const ask: Ask = async (act) => {
        seen.asked.push(act);
        await Promise.resolve();
        return;
    };
    const route: Route = { machine, page: 'machine', tab: 'machinefile' };
    const given: PageContext = {
        announce: (said) => {
            seen.said.push(said);
        },
        ask,
        begin: working((error) => {
            seen.said.push(String(error));
        }).begin,
        clock: () => NOW,
        filter: () => undefined,
        fleet,
        open: (to) => {
            seen.opened.push(to);
        },
        route,
        tabs: [],
    };
    const page = (
        <Overlaying seen={seen.overlays}>
            <PageGiven.Provider value={given}>
                <module.Tab machine={machine} />
            </PageGiven.Provider>
        </Overlaying>
    );
    return { page, seen };
}

const clock = (state: string, have: string) => check('clock-synced', state, { have, want: 'on' });

// value: what the engine says of the checks of the machine, made at an instant.
const ran = (at: string) =>
    line({
        answer: {
            at,
            machines: [
                {
                    at,
                    device: 'This Mac',
                    machine: 'm1',
                    machinefile: 'web',
                    observed: { 'clock-synced': at },
                    rows: [clock('as expected', 'on')],
                },
            ],
        },
    });

const FAILED = 'Failed · off';

// value: the tab on a file read now whose check fails, once checks made at that instant came, and what it says at the end.
async function saidAfter(at: string, said: string): Promise<string> {
    const { text } = await openedOn(
        { rows: [clock('needs a look', 'off')] },
        async (visitor, engine) => {
            await visitor.see(content(FAILED, { exact: false }));
            await engine.came('checks.list', 0);
            engine.of('checks.list')[0]?.tell(ran(at));
            await visitor.see(content(said, { exact: false }));
        },
    );
    return text;
}

describe('tab', () => {
    test('is a core tab of every machine', () => {
        // Given - the module the tab registers
        const { applies, id, kind } = module;

        // Then - it registers itself as the core tab machinefile, on a device and on a machine
        expect([id, kind]).toStrictEqual(['machinefile', 'core']);
        expect(
            applies({ device: true, id: 'mac-mini' }) && applies({ device: false, id: 'x' }),
        ).toBe(true);
    });

    test("draws the ring line, unfolds the passing settings of an area and a setting's detail", async () => {
        // Given - the Mac mini's tab
        const { page } = drawn('mac-mini');
        const result = await component.render(page, async (visitor) => {
            // When - the owner unfolds Security, then Free disk
            await visitor.click(button('4 in order'));
            await visitor.see(button('FileVault'));
            await visitor.click(button('Free disk'));
            await visitor.see(content('Declared at'));
        });

        // Then - 8/9 met, of the checks and the programs together, checked 2 min ago, the four passing settings shown, the detail of Free disk
        expect(result.html.text).toMatch(/title="\d of \d checks, \d of \d programs"/u);
        expect(result.content.text).toMatch(/^8\/9 met\s*2\u202Fmin ago/u);
        expect(result.content.text).toMatch(
            /Expected\s*At least 15%\s*Read\s*14% free\s*How\s*df -h \//u,
        );
        expect(result.html.text).toContain('class="ck pass" title="Passed · checked 09:58"');
        expect(result.errors.text).toBe('');
    });

    test('check now and check again are asked through the confirmation, their command formed from the call', async () => {
        // Given - the Mac mini's tab
        const { page, seen } = drawn('mac-mini');
        await component.render(page, async (visitor) => {
            // When - the owner presses Check now, then Check again on Free disk
            await visitor.click(button('Check now'));
            await visitor.click(button('Free disk'));
            await visitor.click(button('Check again'));
        });

        // Then - two confirmations, each with its spwn line
        expect(seen.asked.map((one) => [one.title, one.command])).toStrictEqual([
            ['Check Mac mini now?', { line: 'spwn-next checks run --on mac-mini' }],
            [
                'Check Free disk again?',
                { line: 'spwn-next checks run --on mac-mini --only diskfree' },
            ],
        ]);
    });

    test('programs that differ draw their versions and choice, and a hand-installed one is kept or removed by asking', async () => {
        // Given - domekitchen-macos
        const { page, seen } = drawn('domekitchen-macos');
        const result = await component.render(page, async (visitor) => {
            // When - the owner asks to keep ripgrep, then to remove it
            await visitor.see(content('2 differences · 2 chosen'));
            await visitor.click(button('Keep…'));
            await visitor.click(button('Remove…'));
        });

        // Then - the choice is drawn, and each act says its command
        expect(result.html.text).toContain('24.10 <span class="to">→</span> 24.11.1');
        expect(result.html.text).toContain(
            '<div aria-label="Node" class="seg" role="group"><button aria-pressed="true" type="button">Apply</button><button aria-pressed="false" type="button">Keep</button></div>',
        );
        expect(seen.asked.map((one) => one.command)).toStrictEqual([
            { line: 'spwn-next machinefile apply --on domekitchen-macos --keep ripgrep' },
            { line: 'spwn-next machinefile apply --on domekitchen-macos --remove ripgrep' },
        ]);
    });

    test('a Machinefile origin glyph opens the Why popover on the file, its value and its line, and Escape gives the focus back', async () => {
        // Given - the Mac mini's tab
        const { page } = drawn('mac-mini');
        let said = '';
        await component.render(page, async (visitor) => {
            // When - the owner presses the file of Free disk
            await visitor.click(button('From its Machinefile'));
            await visitor.see(dialog('Why this value'));
            said = document.body.textContent;
            await visitor.press('Escape');
            await visitor.gone(dialog('Why this value'));
            await visitor.see(focused(button('From its Machinefile')));
        });

        // Then - its Machinefile declares it, with the value it expects and where
        expect(said).toContain('Declared by its Machinefile. Extensions do not change it.');
        expect(said).toMatch(/At least 15%[\s\S]*\.yaml:\d+/u);
    });

    test('change… opens the Machinefile change sheet of the overlays and never asks machinefile.follow', async () => {
        // Given - domekitchen-macos's tab
        const { page, seen } = drawn('domekitchen-macos');
        await component.render(page, async (visitor) => {
            // When - the owner presses Change…
            await visitor.click(button('Change…'));
        });

        // Then - the sheet is opened on the machine, and nothing is asked
        expect(seen.overlays).toStrictEqual(['machinefile domekitchen-macos']);
        expect(seen.asked).toStrictEqual([]);
    });

    test('the technical detail shows the file and opens its Machinefile', async () => {
        // Given - the Mac mini's tab
        const { page, seen } = drawn('mac-mini');
        const result = await component.render(page, async (visitor) => {
            // When - the owner shows the technical detail and opens its Machinefile
            await visitor.click(button('Show the technical detail'));
            await visitor.click(button('Open its Machinefile'));
        });

        // Then - the file, and the Library page of the Machinefile
        expect(result.content.text).toContain(
            'diskfree: { run: "df -h /", expect: "At least 15%" }',
        );
        expect(seen.opened).toStrictEqual([{ id: 'host', page: 'machinefile' }]);
    });

    test('says "Checking…" until machinefile.list answers, and asks it once per open', async () => {
        // Given - a source whose machinefile.list has not answered, counted
        const asked: string[] = [];
        const base = fixture();
        const fleet: Fleet = {
            ...base,
            machinefile: (machine) => {
                asked.push(machine);
                return silent;
            },
        };
        const { page } = drawn('mac-mini', fleet);
        const result = await component.render(page, async (visitor) => {
            await visitor.see(content('Checking…'));
        });

        // Then - the line checking, Check now closed, one read asked
        expect(result.html.text).toMatch(
            /<button class="btn sm" disabled="" type="button">Check now<\/button>/u,
        );
        expect(asked).toStrictEqual(['mac-mini']);
    });

    test("the machine header's Apply counts the programs chosen here, and closes once every one is kept", async () => {
        // Given - domekitchen-macos on its machine page, its two programs that differ chosen to apply
        globalThis.history.replaceState(null, '', '#/machine/domekitchen-macos/machinefile');
        const result = await component.render(
            <Overlaying>
                <Composed
                    clock={() => NOW}
                    find={() => undefined}
                    fleet={fixture()}
                    pages={[machinePage]}
                    tabs={[module]}
                />
            </Overlaying>,
            async (visitor) => {
                await visitor.see(button('Apply 2 changes…'));

                // When - the owner keeps Node, then xcodes
                keep('Node');
                await visitor.see(button('Apply 1 change…'));
                await visitor.see(content('2 differences · 1 chosen'));
                keep('xcodes');
            },
        );

        // Then - the header's Apply says none and is closed, as the demo's
        expect(result.html.text).toMatch(/<button[^>]*disabled=""[^>]*>[^<]*Apply 0 changes…/u);
        expect(result.content.text).toContain('2 differences · 0 chosen');
    });

    test('checks made after the file was read are shown as they come, and older ones never', async () => {
        // Given - a file whose check fails, and checks of the command after it, then before it

        // Then - the newest of the two is what the tab says
        await expect(saidAfter('2036-01-01T00:00:00Z', '1/1')).resolves.not.toContain(FAILED);
        await expect(saidAfter('2016-01-01T00:00:00Z', '0/1')).resolves.toContain(FAILED);
    });
});
