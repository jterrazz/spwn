import { settled } from '@spwn/test/double';

import { inWorld, planOf } from '../../../__tests__/plugin/store.ts';

// value: what Homebrew 7.0.22 says it would install for JupyterLab, by its own source (2026-12-23), with the lines of
// what it needs that are given.
function dry(needs: readonly string[]): string {
    return [
        '==> Would install 1 formula:',
        'jupyterlab 4.7.0',
        `==> Would install ${String(needs.length)} dependencies for jupyterlab:`,
        ...needs,
        '',
    ].join('\n');
}

// value: the plan of JupyterLab on a Mac whose Homebrew says that of it.
async function planned(needs: readonly string[]): Promise<string> {
    const mac = inWorld('macos');
    const { run } = mac;
    Object.defineProperty(mac, 'run', {
        value: async (...given: Parameters<typeof run>) =>
            given.includes('--dry-run')
                ? await Promise.resolve({ exit: 0, output: dry(needs) })
                : await run(...given),
    });
    const [, answer] = await planOf(mac, '@spwn/jupyterlab');
    return answer;
}

describe('beside', () => {
    afterEach(settled);

    test('a formula that brings Homebrew a Node of its own says so in the plan', async () => {
        // Given - a formula that needs Node, and one that needs a package named almost so
        const needs = [
            ['libyaml 0.2.5', 'node 26.15.1 (20MB)'],
            ['libyaml 0.2.5', 'node-build 5.4.0'],
        ];

        // When - each is planned
        const [brings, not] = await Promise.all(needs.map(planned));

        // Then - only the first is said
        const says =
            'also installs its own Node, which jupyterlab needs: a terminal may find that one before another';
        expect(brings).toContain(says);
        expect(not).not.toContain('its own Node');
    });
});
