import { describe, expect, test } from 'vitest';

import { partsOf } from '../parts.ts';

const of = (does: string, more: object = {}) =>
    partsOf({ steps: [{ key: 'plugins', does, run: 'x', ...more }] })[0];

describe('parts', () => {
    test.each([
        'install ruff (1.0) with uv for @spwn/ruff',
        'install ruff with mise for @spwn/ruff, checked once @spwn/mise is installed',
        'run the install script of @spwn/ruff, fetched from https://ruff.example as the install runs, of the plugin sha256:1',
        'run the install script of @spwn/ruff:\ninline command from plugin sha256:1:\n+echo for @spwn/other',
        'run the install script of @spwn/ruff from install.sh, of the plugin sha256:1:\n+true',
        '@spwn/ruff: place the skill ruff',
    ])('%s is for the plugin the engine names', (does) => {
        // Given - a sentence of the engine
        const part = of(does);

        // Then - the script's own text never names another
        expect(part?.plugin).toBe('@spwn/ruff');
    });

    test.each([
        ['remove ruff with apt for @spwn/ruff', { removes: true }],
        ['open port 8080', { key: 'network' }],
        ['run the install script of @fleet/tool:\n+rm -rf /', {}],
    ])('%s is for no named plugin', (does, more) => {
        // Given - a step that does more than install a plugin of Spwn
        const part = of(does, more);

        // Then - its first line alone is said
        expect(part).toStrictEqual({ says: does.split('\n')[0]?.replace(/:$/u, '') });
    });

    test('a step that runs as root and one that runs a script say so', () => {
        // Given - both kinds of step
        const root = of('install jq with apt for @spwn/jq', { root: true });
        const script = of('run the install script of @spwn/ruff from install.sh, of the plugin');

        // Then - each carries its own mark
        expect(root).toMatchObject({ plugin: '@spwn/jq', root: true });
        expect(root).not.toHaveProperty('script');
        expect(script).toMatchObject({ plugin: '@spwn/ruff', script: true });
        expect(script).not.toHaveProperty('root');
    });

    test('a notice is part of what the plan holds', () => {
        // Given - a plan with a sentence and no step
        const parts = partsOf({
            steps: [],
            notices: [{ key: 'network', says: 'Port 80 is open' }],
        });

        // Then - it is said too
        expect(parts).toStrictEqual([{ says: 'Port 80 is open' }]);
    });

    test('a long step ends at an end of its own sentence, and one with none is said whole', () => {
        // Given - two steps past the length of a line
        const cut =
            'place the skill browser in the home of the machine, for every agent that is installed there; it replaces the copy';
        const whole = `write ${'a-very-long-name-of-a-file/'.repeat(4)}settings`;

        // Then - neither is broken off with three dots
        expect([cut, whole].map((does) => of(does)?.says)).toStrictEqual([
            'place the skill browser in the home of the machine',
            whole,
        ]);
    });

    test('a long list cut short says that there is more', () => {
        // Given - a step that names more than a line holds
        const does = `install ${['ripgrep', 'postgresql', 'imagemagick', 'shellcheck', 'kubernetes', 'terraform', 'graphviz', 'sqlite'].join(', ')}`;

        // Then - the list never reads as whole
        expect(of(does)?.says).toBe(
            'install ripgrep, postgresql, imagemagick, shellcheck, kubernetes, terraform, and more',
        );
    });
});
