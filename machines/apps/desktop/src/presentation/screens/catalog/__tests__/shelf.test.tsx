import { button, component, content, file, heading } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { pageOver } from '../../../../composition/__tests__/page-over';
import { recordingsOf } from '../../../../infrastructure/outbound/engine-replay/recordings';
import type { Route } from '../../../navigation/route';

const recordingFor = await recordingsOf('bare-mac', 'stories');

function windowOver(world: string, initial: Route) {
    return pageOver(recordingFor(world), initial);
}

const category = (name: string, count: number) => button(`${name}${count}`, { exact: true });

const everything = button('Everything', { exact: false });

describe('shelf', () => {
    test('the Skills shelf lists the agent skills alone', async () => {
        // Given - the window on Skills over stories
        const result = await component.render(
            windowOver('stories', { page: 'catalog-skills' }),
            async (visitor) => {
                // When - apps.list has answered, and Everything is chosen
                await visitor.click(everything);
                await visitor.see(content('agent-browser-skill'));
            },
        );

        // Then - the agent skills, and no other app
        await expect(result.tree).toMatch(file('./__expected__/stories-skills.aria.yaml'));
    });

    test('apps that need the owner show the engine state on This Mac', async () => {
        // Given - the window on Apps over stories, where gh and ghostty are behind
        const result = await component.render(
            windowOver('stories', { page: 'catalog-apps' }),
            async (visitor) => {
                // When - Everything and the Git category are chosen
                await visitor.see(content('gh'));
                await visitor.click(everything);
                await visitor.click(category('Git', 4));
            },
        );

        // Then - only Git's apps remain, gh degraded, its newest version out
        await expect(result.tree).toMatch(file('./__expected__/stories-apps-git.aria.yaml'));
    });

    test('a description is drawn whole, on a second line when it is long, never cut', async () => {
        // Given - the window on Apps over stories, its descriptions of every length
        let cut: string[] = ['not read'];
        await component.render(windowOver('stories', { page: 'catalog-apps' }), async (visitor) => {
            // When - apps.list has answered, and Everything is chosen
            await visitor.see(content('gh'));
            await visitor.click(everything);
            cut = [...document.querySelectorAll('div[class*="_cell_"]')]
                .filter((cell) => cell.scrollWidth > cell.clientWidth)
                .map((cell) => cell.textContent ?? '');
        });

        // Then - no description overflows its column
        expect(cut).toStrictEqual([]);
    });

    test('settings carry their OK count on every machine', async () => {
        // Given - the window on Settings over stories
        const result = await component.render(
            windowOver('stories', { page: 'catalog-settings' }),
            async (visitor) => {
                // When - settings.list and settings.matrix have answered
                await visitor.see(heading('3 settings are on your machines.'));
            },
        );
        expect(result.tree.text).not.toContain('docker-shortcuts');

        // Then - the settings a machine holds, each with the matrix's count, the Checked settings, sent with no package, left off
        expect(result.tree.text).not.toContain('filevault');
        await expect(result.tree).toMatch(file('./__expected__/stories-settings.aria.yaml'));

        // Then - the count under the list names the three shelves it counts, since Everything on this shelf is 25
        expect(result.tree.text).toContain(
            'The catalog holds 149 packages across apps, skills and settings.',
        );
    });

    test('the apps shelf shows what the machines carry by default, each with how many carry it', async () => {
        // Given - the window on Apps over stories, where six machines are read
        const result = await component.render(
            windowOver('stories', { page: 'catalog-apps' }),
            async (visitor) => {
                // When - apps.list and apps.matrix have answered
                await visitor.see(content('gh'));

                // Then - a row says how many of the machines read carry the app, and Everything is offered
                await visitor.see(content('1 of 2 machines', { exact: false }));
                await visitor.see(everything);
            },
        );
        expect(result.errors.text).toBe('');
    });

    test('a Mac with nothing installed lists every app not installed', async () => {
        // Given - the window on Apps over bare-mac
        const result = await component.render(
            windowOver('bare-mac', { page: 'catalog-apps' }),
            async (visitor) => {
                // When - apps.list and apps.matrix have answered, and Everything is chosen
                await visitor.click(everything);
                await visitor.see(content('homebrew'));
            },
        );

        // Then - the shelf is the engine's list, every row not installed
        await expect(result.tree).toMatch(file('./__expected__/bare-mac-apps.aria.yaml'));
    });
});
