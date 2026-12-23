import { button, component, content, heading } from '@jterrazz/test';
import type { ReactElement } from 'react';
import { describe, expect, test } from 'vitest';

import type { Act, Ask } from '../../../../../../application/fleet/acts.ts';
import type { Answer, Fleet } from '../../../../../../application/fleet/gateway.ts';
import type { Follow, Read } from '../../../../../../application/fleet/read.ts';
import { hm } from '../../../../../../application/fleet/said.ts';
import { fixtureFleet } from '../../../../../outbound/fixture/fleet.ts';
import type { Variant } from '../../../../../outbound/fixture/world.ts';
import { Overlaying } from '../../../overlays/__tests__/given.tsx';
import { Composed } from '../../../shell/composed.tsx';
import { module } from '../page.tsx';

const CLOCK = (): number => Date.parse('2026-12-13T10:00:00Z');
const KEPT_AT = Date.parse('2026-12-13T09:12:00Z');
const SAID = 'The engine could not read the Library.';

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

function library(asked: Asked, variant: Variant = 'drawn', seen: string[] = []): ReactElement {
    return (
        <Overlaying seen={seen}>
            <Composed
                ask={asked.ask}
                clock={CLOCK}
                find={() => undefined}
                fleet={fixtureFleet({ timer: { after: () => () => undefined }, variant })}
                pages={[module]}
                tabs={[]}
            />
        </Overlaying>
    );
}

const drawn = (): Fleet => fixtureFleet({ timer: { after: () => () => undefined } });

// value: a read that never answers, as a first launch before the engine's first reply.
const silent =
    <T,>(): Follow<T> =>
    () =>
    () =>
        undefined;

// value: a read the engine never could, with its sentence.
const unread =
    <T,>(said: string): Follow<T> =>
    (heard) => {
        heard({ kind: 'unread', said });
        return () => undefined;
    };

// value: a read the engine answered once and can no longer: its last value, kept, read at KEPT_AT.
const kept =
    <T,>(follow: Follow<T>): Follow<T> =>
    (heard) =>
        follow((read: Read<T>) => {
            heard(read.kind === 'read' ? { ...read, at: KEPT_AT, kept: true } : read);
        });

function reading(fleet: Fleet): ReactElement {
    return (
        <Overlaying>
            <Composed
                clock={CLOCK}
                find={() => undefined}
                fleet={fleet}
                pages={[module]}
                tabs={[]}
            />
        </Overlaying>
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
            await visitor.see(content('spwn-next library list'));
            await visitor.click(button('Clear the filters'));
            await visitor.see(content('Jobs · 12'));
        });

        // Then - nothing is filtered any more
        expect(globalThis.location.hash).toBe('#/library/gallery');
    });

    test('spawn on a card opens the spawn sheet on its Machinefile, asks nothing, and stays on the Library', async () => {
        // Given - the first Spawn of the gallery pressed
        at('#/library/gallery');
        const asked = asking();
        const seen: string[] = [];
        await component.render(library(asked, 'drawn', seen), async (visitor) => {
            await visitor.see(content('Jobs · 12'));
            await visitor.click(button("Spawn Software developer's computer"));
        });

        // Then - the spawn sheet is opened on that Machinefile, no act was asked, and the page stayed the Library
        expect(seen).toStrictEqual(['spawn webdev']);
        expect(asked.acts).toStrictEqual([]);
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
        expect(lineOf(asked.acts[0])).toBe('spwn-next images update macos-tahoe-base');
        expect(result.content.text).toMatch(/ubuntu-24\.04\s*Linux\s*On this device\s*4.GB/u);
        expect(result.content.text).toContain('Nothing uses it');
    });

    test.each([
        [390, '"Used by "'],
        [1440, 'none'],
    ])('at %i px the machines of an image say what they are, whole', async (width, label) => {
        // Given - the System images, one of which two machines are made from
        at('#/library/images');
        const drawnAt = component.viewport({ height: 844, width });
        let [said, clipped] = ['', true];
        await drawnAt.render(library(asking()), async (visitor) => {
            await visitor.see(content('development-macos, tmp-desktop1-build'));
            const used = [...document.querySelectorAll('main .tbl td')].find((one) =>
                one.textContent.startsWith('development-macos'),
            );
            said = used === undefined ? '' : getComputedStyle(used, '::before').content;
            clipped = used === undefined || used.scrollWidth > used.clientWidth;
        });

        // Then - a phone, which has no titles of columns, labels them
        expect([said, clipped]).toStrictEqual([label, false]);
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
        expect(
            [...result.html.text.matchAll(/class="guard">(?<said>[^<]+)</gu)].map(
                (one) => one.groups?.said,
            ),
        ).toStrictEqual([
            'A deploy key for one repository',
            'It can only open pull requests',
            'A warm dependency cache',
        ]);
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
        expect(lineOf(asked.acts[0])).toBe(
            'spwn-next machinefile apply software-developer.yaml --on development-linux',
        );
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
        expect(result.content.text).toContain('spwn-next spawn graphic-designer');
    });

    test('on a source that serves no field of a Machinefile, its blocks say so in words, never a guess', async () => {
        // Given - a Machinefile as the engine serves it
        at('#/library/webdev');
        const result = await component.render(library(asking(), 'unserved'), async (visitor) => {
            await visitor.see(heading("Software developer's computer"));
        });

        // Then - no plan, no check, no spec drawn from the fixture
        expect(result.content.text).not.toContain('Creates a Linux machine');
        expect(result.content.text).not.toContain('Disk encryption');
        expect(result.html.text).toContain('<dt>Source</dt>');
        expect(result.html.text).toContain('<dd>machinefile</dd>');
        expect(result.content.text).not.toContain('What the agent gets');
    });

    test('a Library never answered draws bones under its head, never the empty state', async () => {
        // Given - the gallery on a source whose Library read never answers
        at('#/library/gallery');
        const result = await component.render(
            reading({ ...drawn(), library: silent() }),
            async (visitor) => {
                await visitor.see(heading('Library'));
            },
        );

        // Then - bones held in place of the shelves, and no sentence that says the Library is empty
        expect(result.html.text).toContain('aria-busy="true"');
        expect(result.content.text).not.toContain('Nothing in the Library matches.');
        expect(result.content.text).not.toContain('Jobs ·');
    });

    test("a Library the engine could not read says the engine's sentence in place, with a red dot", async () => {
        // Given - the gallery on a source whose Library read failed before its first answer
        at('#/library/gallery');
        const result = await component.render(
            reading({ ...drawn(), library: unread(SAID) }),
            async (visitor) => {
                await visitor.see(content(SAID));
            },
        );

        // Then - the sentence beside a red dot, and no empty state in its place
        expect(result.html.text).toMatch(
            /data-tone="bad"[^<]*<\/i>\s*<span class="tx"><b>The engine could not read/u,
        );
        expect(result.content.text).not.toContain('Nothing in the Library matches.');
    });

    test('a Library kept from its last read draws it at reduced opacity, as of the time it was read', async () => {
        // Given - the gallery on a source that answered once, then could no longer be read
        at('#/library/gallery');
        const fleet = drawn();
        const result = await component.render(
            reading({ ...fleet, library: kept(fleet.library) }),
            async (visitor) => {
                await visitor.see(content('Jobs · 12'));
            },
        );

        // Then - the shelves under the stamp of their read, dimmed
        expect(result.content.text).toContain(`as of ${hm(KEPT_AT)}`);
        expect(result.html.text).toMatch(/class="asof"[\s\S]*class="asv"[\s\S]*Jobs · 12/u);
    });

    test('the System images never answered draw bones, and ones the engine could not read say so', async () => {
        // Given - the System images, first on a silent read, then on a failed one
        at('#/library/images');
        const waiting = await component.render(
            reading({ ...drawn(), images: silent() }),
            async (visitor) => {
                await visitor.see(heading('Library'));
            },
        );
        const failed = await component.render(
            reading({ ...drawn(), images: unread('The engine could not read the images.') }),
            async (visitor) => {
                await visitor.see(content('The engine could not read the images.'));
            },
        );

        // Then - bones and no table while waiting; the sentence with a red dot once the read failed
        expect(waiting.html.text).toContain('aria-busy="true"');
        expect(waiting.html.text).not.toContain('<table');
        expect(failed.html.text).toContain('data-tone="bad"');
        expect(failed.html.text).not.toContain('<table');
    });

    test('a Machinefile whose Library never answered draws bones, and one never read says why', async () => {
        // Given - the developer's Machinefile, first on a silent read, then on a failed one
        at('#/library/webdev');
        const waiting = await component.render(
            reading({ ...drawn(), library: silent() }),
            async (visitor) => {
                await visitor.see(heading('Library'));
            },
        );
        const failed = await component.render(
            reading({ ...drawn(), library: unread(SAID) }),
            async (visitor) => {
                await visitor.see(content(SAID));
            },
        );

        // Then - bones while waiting, never "No such Machinefile"; the sentence with a red dot once the read failed
        expect(waiting.html.text).toContain('aria-busy="true"');
        expect(waiting.content.text).not.toContain('No such Machinefile');
        expect(failed.html.text).toContain('data-tone="bad"');
        expect(failed.content.text).not.toContain('No such Machinefile');
    });

    test('a Machinefile kept from its last read is drawn dimmed, as of the time it was read', async () => {
        // Given - the developer's Machinefile on a Library read kept from its last answer
        at('#/library/webdev');
        const fleet = drawn();
        const result = await component.render(
            reading({ ...fleet, library: kept(fleet.library) }),
            async (visitor) => {
                await visitor.see(heading("Software developer's computer"));
            },
        );

        // Then - the page under the stamp of its read, dimmed
        expect(result.content.text).toContain(`as of ${hm(KEPT_AT)}`);
        expect(result.html.text).toMatch(
            /class="asof"[\s\S]*class="asv"[\s\S]*What the agent gets/u,
        );
    });
});
