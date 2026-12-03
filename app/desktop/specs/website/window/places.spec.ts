import { button, content, dialog, within } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';

const AT = '/proof.html?page=machine/at:';
const LIBRARY = '/proof.html?page=machine/library';

describe('places', () => {
    test('a Mac shows the machines it runs, and a Mac reached from it the one it keeps stopped', async () => {
        // Given - the first page of this Mac, then of the Mac reached from it
        const here = await website.visit(`${AT}This%20Mac`, async (visitor) => {
            await visitor.see(content('Machines on This Mac'));
        });
        const there = await website.visit(`${AT}Mac%20mini`, async (visitor) => {
            await visitor.see(content('Machines on Mac mini'));
        });

        // Then - each machine says what it showed last, and the stopped one that its disk is kept
        expect(here.content.text).toContain('CPU · last 6 min');
        expect(here.content.text).toContain('Last screen · 2 min ago');
        expect(there.content.text).toContain('Stopped 2 days ago · its disk is kept');
        expect(`${here.errors.text}${there.errors.text}`).toBe('');
    });

    test('a machine is stopped only once its sheet is answered', async () => {
        // Given - the first page of a running machine
        const result = await website.visit(`${AT}linux-dev`, async (visitor) => {
            // When - Stop is pressed, its question is seen, and it is answered yes
            await visitor.see(content('Extensions'));
            await visitor.click(button('Stop'));
            await visitor.see(content('Stop this machine?'));
            await visitor.click(within(dialog('Stop this machine?'), button('Stop')));
            await visitor.see(content('machines.stop on linux-dev', { exact: false }));
        });

        // Then - the page still says its extensions, and nothing went wrong
        expect(result.content.text).toContain('5 of 6 on · off leaves its navigation');
        expect(result.errors.text).toBe('');
    });

    test('a machine lists the plugins it carries, and shows the file it follows beside what drifted', async () => {
        // Given - the plugins of a machine, then the Machinefile of another
        const carried = await website.visit(`${AT}linux-dev/plugins`, async (visitor) => {
            await visitor.see(content('ghostty'));
        });
        const followed = await website.visit(`${AT}macos-dev/machinefile`, async (visitor) => {
            // When - its plan is asked for
            await visitor.see(content('Drift'));
            await visitor.click(button('Plan'));
            await visitor.see(content('machinefile.plan on macos-dev', { exact: false }));
        });

        // Then - one plugin is not in its file, and the file is the one of the Library
        expect(carried.content.text).toContain('Not in its file');
        expect(followed.content.text).toContain("image: '@spwn/macos-26'");
        expect(followed.content.text).toContain('Open in the Library');
        expect(`${carried.errors.text}${followed.errors.text}`).toBe('');
    });

    test('the Library opens on a file of yours, and a file says which machines an edit reaches', async () => {
        // Given - the Library of Machine as it opens, then on a pack of yours
        const opened = await website.visit(LIBRARY, async (visitor) => {
            await visitor.see(content('What it holds'));
        });
        const pack = await website.visit(
            `${LIBRARY}/yours/packs/web-development`,
            async (visitor) => {
                await visitor.see(content('Used by'));
            },
        );

        // Then - the first Machinefile is open with its machine, and the pack reaches two
        expect(opened.content.text).toContain('Machinefile · web-workstation · your folder');
        expect(opened.content.text).toContain('2 lines drifted');
        expect(pack.content.text).toContain('an edit here reaches 2 machines at the next apply');
        expect(`${opened.errors.text}${pack.errors.text}`).toBe('');
    });

    test('a file that ships is read only until it is copied to Yours, and the copy says what changed', async () => {
        // Given - a pack that ships with Spwn, open in the Library
        const result = await website.visit(`${LIBRARY}/spwn/packs/agent-ready`, async (visitor) => {
            // When - it is copied to Yours
            await visitor.see(content('Read only'));
            await visitor.click(button('Copy to Yours'));
            await visitor.see(content('Copied from @spwn/agent-ready'));
        });

        // Then - the copy is open, editable, with the one reference that was moved to it
        expect(result.content.text).toContain('Plugin pack · agent-ready · your folder');
        expect(result.content.text).toContain('The reference that changed');
        expect(result.content.text).not.toContain('Read only');
        expect(result.errors.text).toBe('');
    });

    test('the foot opens the devices this Mac lets in, and what macOS lets Spwn do', async () => {
        // Given - the page of the devices, then the page of the permissions
        const devices = await website.visit('/proof.html?page=around/devices', async (visitor) => {
            await visitor.see(content('Tablet'));
        });
        const permissions = await website.visit(
            '/proof.html?page=around/settings',
            async (visitor) => {
                // When - the permission never asked for is allowed
                await visitor.see(content('Local Network is missing'));
                await visitor.gone(content('macOS asks you now', { exact: false }));
                await visitor.click(button('Allow'));
                await visitor.see(content('macOS asks you now', { exact: false }));
            },
        );

        // Then - two devices hold a key, and one required permission is missing
        expect(devices.content.text).toContain('The other devices this Mac lets into its machines');
        expect(devices.content.text).toContain('spwn-api · terminal');
        expect(permissions.content.text).toContain('1 required permission is missing');
        expect(`${devices.errors.text}${permissions.errors.text}`).toBe('');
    });

    test('a source says what changed in it, and a page of the Library of Agent or OS is opened by nothing', async () => {
        // Given - the shared source of Machine, and a page under the Library of Agent and of OS, which the beta leaves
        const source = await website.visit(`${LIBRARY}/studio`, async (visitor) => {
            await visitor.see(content('What changed'));
        });
        const team = await website.visit('/proof.html?page=agent/library/yours/teams/core');
        const work = await website.visit('/proof.html?page=os/library');

        // Then - three changes wait for a pull; the pages of Agent and OS say nothing opens them, and draw none of theirs
        expect(source.content.text).toContain('3 changes since your last pull, 2 days ago');
        expect(
            [team, work].map((one) =>
                one.content.text.includes('Nothing opens this page any more'),
            ),
        ).toStrictEqual([true, true]);
        expect(team.content.text).not.toContain('Team · core');
        expect(`${source.errors.text}${team.errors.text}${work.errors.text}`).toBe('');
    });
});
