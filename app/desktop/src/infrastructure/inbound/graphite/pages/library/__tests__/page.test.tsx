import { button, component, content, heading } from '@jterrazz/test';
import type { ReactElement } from 'react';
import { describe, expect, test } from 'vitest';

import type { Act, Ask } from '../../../../../../application/fleet/acts.ts';
import type { Answer } from '../../../../../../application/fleet/gateway.ts';
import { fixtureFleet } from '../../../../../outbound/fixture/fleet.ts';
import type { Variant } from '../../../../../outbound/fixture/world.ts';
import { Composed } from '../../../shell/composed.tsx';
import { module } from '../page.tsx';

const CLOCK = (): number => Date.parse('2026-12-13T10:00:00Z');

function at(hash: string): void {
    globalThis.history.replaceState(null, '', hash);
}

type Asked = { readonly acts: Act[]; readonly ask: Ask };

function asking(answer?: Answer): Asked {
    const acts: Act[] = [];
    return {
        acts,
        ask: async (act) => {
            acts.push(act);
            await Promise.resolve();
            return answer;
        },
    };
}

function library(asked: Asked, variant: Variant = 'drawn'): ReactElement {
    return (
        <Composed
            ask={asked.ask}
            clock={CLOCK}
            find={() => undefined}
            fleet={fixtureFleet({ timer: { after: () => () => undefined }, variant })}
            pages={[module]}
            tabs={[]}
        />
    );
}

const lineOf = (act: Act | undefined): string | undefined =>
    act !== undefined && 'line' in act.command ? act.command.line : undefined;

describe('page', () => {
    test('the gallery shelves the proven jobs, then the sectors, then yours, with every sector chip', async () => {
        // Given - the Library on the fixture
        at('#/library/gallery');
        const result = await component.render(library(asking()), async (visitor) => {
            await visitor.see(content('Jobs · 12'));
        });

        // Then - the shelves in their order, named by their jobs, the chips of the sectors and yours last
        expect(result.content.text).toMatch(
            /Proven[\s\S]*Software developer[\s\S]*Ops[\s\S]*Dev[\s\S]*Design[\s\S]*Sales[\s\S]*Research[\s\S]*Yours/u,
        );
        expect(result.html.text).toContain('aria-label="Sectors"');
        expect(result.html.text.match(/class="chip fchip/gu)).toHaveLength(9);
        expect(result.errors.text).toBe('');
    });

    test('a tag of a card filters by it, in the address, and the tag chip clears it', async () => {
        // Given - the tag docker of the developer's card pressed, then its chip
        at('#/library/gallery');
        const seen: string[] = [];
        await component.render(library(asking()), async (visitor) => {
            await visitor.click(button('#docker'));
            await visitor.see(content('docker · 1'));
            seen.push(globalThis.location.hash);
            await visitor.click(button('docker Remove this filter'));
            await visitor.see(content('Jobs · 12'));
            seen.push(globalThis.location.hash);
        });

        // Then - the filter was written to the address, then taken off it
        expect(seen).toStrictEqual(['#/library/gallery?tag=docker', '#/library/gallery']);
    });

    test('a tag nothing carries draws the empty state, and Clear the filters empties the address', async () => {
        // Given - a filter nothing matches
        at('#/library/gallery?tag=git');
        await component.render(library(asking()), async (visitor) => {
            await visitor.see(content('Nothing in the Library matches.'));
            await visitor.click(button('Clear the filters'));
            await visitor.see(content('Jobs · 12'));
        });

        // Then - nothing is filtered any more
        expect(globalThis.location.hash).toBe('#/library/gallery');
    });

    test('spawn on a card asks first, with the command commandOf forms, and opens nothing by itself', async () => {
        // Given - the first Spawn of the gallery pressed, the owner cancelling
        at('#/library/gallery');
        const asked = asking();
        await component.render(library(asked), async (visitor) => {
            await visitor.see(content('Jobs · 12'));
            await visitor.click(button('Spawn'));
        });

        // Then - the act asked is the spawn of that Machinefile, and the page stayed the Library
        expect(asked.acts.map((act) => act.call)).toStrictEqual([
            { inputs: { machinefile: 'webdev' }, name: 'machines.create' },
        ]);
        expect(lineOf(asked.acts[0])).toBe('spwn spawn webdev');
        expect(globalThis.location.hash).toBe('#/library/gallery');
    });

    test('on a source that serves no sector nor proof, one grid of every file and no chip', async () => {
        // Given - the Library as the engine serves it
        at('#/library/gallery');
        const result = await component.render(library(asking(), 'unserved'), async (visitor) => {
            await visitor.see(content('All · 16'));
        });

        // Then - no sector chip, no Proven shelf
        expect(result.html.text).not.toContain('aria-label="Sectors"');
        expect(result.content.text).not.toContain('Proven');
    });

    test('on a source that serves no sector, a search that matches nothing draws the empty state and no chip', async () => {
        // Given - the Library as the engine serves it, searched for a word no file holds
        at('#/library/gallery?q=zzzz');
        const result = await component.render(library(asking(), 'unserved'), async (visitor) => {
            await visitor.see(content('Nothing in the Library matches.'));
        });

        // Then - no sector chip offers a sector no entry carries
        expect(result.html.text).not.toContain('aria-label="Sectors"');
    });

    test('the System images: an older image is updated through the Ask port, and what it became is said', async () => {
        // Given - the System images, Update… confirmed
        at('#/library/images');
        const asked = asking({ kind: 'yes' });
        const result = await component.render(library(asked), async (visitor) => {
            await visitor.click(button('Update…'));
            await visitor.see(content('Out of date'));
        });

        // Then - the act asked updates the macOS image, by the command its confirmation shows
        expect(lineOf(asked.acts[0])).toBe('spwn images update macos-tahoe-base');
        expect(result.content.text).toMatch(/ubuntu-24\.04\s*Linux\s*Up to date\s*4.GB/u);
        expect(result.content.text).toContain('Nothing uses it');
    });

    test('a Machinefile says what the agent gets, its proof, its plan, what it checks and who follows it', async () => {
        // Given - the developer's Machinefile
        at('#/library/webdev');
        const result = await component.render(library(asking()), async (visitor) => {
            await visitor.see(heading("Software developer's computer"));
        });

        // Then - the demo's blocks in order, its follower with its checks
        expect(result.content.text).toMatch(
            /Proven: a real spawn passes every check\.[\s\S]*What the agent gets[\s\S]*Apps\s*git, GitHub CLI[\s\S]*The plan[\s\S]*Fits on MacBook Pro[\s\S]*What it checks[\s\S]*Machines that follow it[\s\S]*development-linux\s*on Mac mini/u,
        );
        expect(result.html.text).toContain('class="hfrac"');
    });

    test('the technical detail edits one line and applies it to the followers through the Ask port', async () => {
        // Given - the developer's Machinefile, its detail shown, Edit, then Apply
        at('#/library/webdev');
        const asked = asking();
        const result = await component.render(library(asked), async (visitor) => {
            await visitor.click(button('Show the technical detail'));
            await visitor.click(button('Edit'));
            await visitor.see(content('One line added: it would install Bun on 1 machine.'));
            await visitor.click(button('Apply to 1 machine…'));
        });

        // Then - the YAML carries the added line, and the apply names the file
        expect(result.content.text).toContain('+ bun: 1.3');
        expect(lineOf(asked.acts[0])).toBe('spwn apply --machinefile software-developer.yaml');
    });

    test('a preview with no follower says why it is a preview and offers the spawn from its empty state', async () => {
        // Given - the designer's Machinefile
        at('#/library/design');
        const result = await component.render(library(asking()), async (visitor) => {
            await visitor.see(content('None yet.'));
        });

        // Then - the preview line names its licence, and the empty state its command
        expect(result.content.text).toContain(
            'Not proven by a real spawn yet; it needs adobe or affinity.',
        );
        expect(result.content.text).toContain('spwn spawn graphic-designer');
    });

    test('on a source that serves no field of a Machinefile, its blocks draw a dash, never a guess', async () => {
        // Given - a Machinefile as the engine serves it
        at('#/library/webdev');
        const result = await component.render(library(asking(), 'unserved'), async (visitor) => {
            await visitor.see(heading("Software developer's computer"));
        });

        // Then - no plan, no check, no spec drawn from the fixture
        expect(result.content.text).not.toContain('Creates a Linux machine');
        expect(result.content.text).not.toContain('Disk encryption');
        expect(result.content.text).toMatch(/What the agent gets\s*—/u);
    });
});
