import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { effect } from '../../../machines/plugins/dock/effect.ts';
import { cleanup, dockOf, mac, run, tile } from '../__setup__/mac.ts';

const folder = '.config/dock-spwn';
const undo = effect().undo[0]?.run() ?? [];
const pins = `pa\n${tile('/Applications/Safari.app')}\n`;
const zed = (at: string): string => `pa\n${tile(`${at}/Applications/Zed.app`)}\n`;

// value: the files v0.1.0 wrote beside a Dock it set, byte for byte as its own steps left them (commit 6a81fcfb56).
const kept = {
    apps: {
        'persistent-apps.plist': pins,
        'persistent-apps.sum': '7e3219044d6c5479e9d86a2741f4efa1a44ab55d5cbc162a1107597b8d0065dc\n',
    },
    hide: { 'autohide.before': 'bool\n1\n', 'autohide.sum': '0\n' },
};

// value: a Mac whose Dock v0.1.0 set: Zed alone for the owner's Safari, shown always for hidden, or both.
function set010(part: 'apps' | 'both' | 'hide'): { at: string; original: readonly string[] } {
    const at = mac();
    const original = lines(at);
    const files = {
        ...(part === 'hide' ? {} : kept.apps),
        ...(part === 'apps' ? {} : kept.hide),
    };
    mkdirSync(join(at, folder), { recursive: true });
    for (const [name, text] of Object.entries(files)) {
        writeFileSync(join(at, folder, name), text);
    }
    const hides = part === 'apps' ? 'autohide:1\n' : 'autohide:0\n';
    writeFileSync(join(at, '.fake-dock'), `${hides}${part === 'hide' ? pins : zed(at)}`);
    return { at, original };
}

function lines(at: string): readonly string[] {
    return dockOf(at).split('\n').toSorted();
}

function set(at: string, value: object): number {
    return run(at, effect().set?.(JSON.stringify(value))[0]?.run() ?? []);
}

// invariant: the guard of the Dock v0.1.0 set, beside the whole engine's guard of the state it left
// (apps/engine/specs/whole/fleet/released.test.ts). Both are deleted the day no Mac runs v0.1.0.
describe('released', () => {
    afterEach(cleanup);

    test.each(['apps', 'hide', 'both'] as const)(
        'a Dock v0.1.0 set is given back as it was before (%s)',
        (part) => {
            // Given - the Dock and the files v0.1.0 left
            const { at, original } = set010(part);

            // When - it is undone
            const exit = run(at, undo);

            // Then - the owner's own Dock is back
            expect([exit, lines(at)]).toStrictEqual([0, original]);
        },
    );

    test.each([
        ['the same apps', 'Zed', { apps: ['Zed'] }],
        ['other apps', 'Terminal', { apps: ['Terminal'] }],
        ['its hiding alone', 'Safari', { autohide: true }],
        ['both', 'Terminal', { apps: ['Terminal', { spacer: 'small' }], autohide: true }],
    ])('a Dock v0.1.0 set takes a new value, %s, and is still given back', (_what, app, value) => {
        // Given - the Dock and the files v0.1.0 left
        const { at, original } = set010('both');

        // When - this version writes it, then undoes it
        const wrote = set(at, value);
        const live = lines(at);
        const undone = run(at, undo);

        // Then - the first Dock is kept through both
        const shown = live.map((line) => line.includes(`/${app}.app<`));
        expect([wrote, shown.filter(Boolean)]).toStrictEqual([0, [true]]);
        expect([undone, lines(at)]).toStrictEqual([0, original]);
    });

    test('a Dock v0.1.0 set and its owner changed since is left as he made it', () => {
        // Given - an app he added after v0.1.0
        const { at } = set010('apps');
        const his = `${dockOf(at)}${tile('/Applications/Notes.app')}\n`;
        writeFileSync(join(at, '.fake-dock'), his);

        // When - it is undone
        const exit = run(at, undo);

        // Then - his Dock stands
        expect([exit, readFileSync(join(at, '.fake-dock'), 'utf8')]).toStrictEqual([0, his]);
    });
});
