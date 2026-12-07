import { settled } from '@spwn/test/double';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { inWorld, planOf } from '../__setup__/store.ts';

// value: the files of studio-fleet's main at 67e065ab8f180a7345f9c037f71c602d5dce1e05 that `@fleet/linux-dev` reads:
// the Machinefile, its packs and the plugins of the fleet they name, copied as they are.
const fleet = join(import.meta.dir, '__fixtures__/studio-fleet');

// value: what the proof reads of a file of the fleet: the packs of a Machinefile, the plugins of a pack, and what a
// plugin requires.
type Read = {
    readonly packs?: readonly string[];
    readonly plugins?: readonly string[];
    readonly requires?: readonly string[];
};

// invariant: a document of keys is read as a file of the fleet, whose keys the proof then holds to what it expects.
function isRead(value: unknown): value is Read {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readOf(path: string): Read {
    const parsed: unknown = Bun.YAML.parse(readFileSync(join(fleet, path), 'utf8'));
    if (!isRead(parsed)) {
        throw new Error(`${path} holds no map of keys`);
    }
    return parsed;
}

// value: the file of a plugin or a pack of the fleet, by its Library name, `@fleet/<name>`.
function fileOf(folder: string, name: string): string {
    return `${folder}/${name.slice('@fleet/'.length)}.yaml`;
}

// value: every plugin of the store `@fleet/linux-dev` installs: those its packs name, and those the fleet's plugins
// of its packs require, through every plugin of the fleet they require in turn.
function storePluginsOf(machinefile: string): readonly string[] {
    const named = (readOf(machinefile).packs ?? []).flatMap(
        (pack) => readOf(fileOf('packs', pack)).plugins ?? [],
    );
    const found = new Set<string>();
    const seen = new Set<string>();
    const walk = (name: string): void => {
        if (seen.has(name)) {
            return;
        }
        seen.add(name);
        if (name.startsWith('@spwn/')) {
            found.add(name);
            return;
        }
        for (const required of readOf(fileOf('plugins', name)).requires ?? []) {
            walk(required);
        }
    };
    for (const name of named) {
        walk(name);
    }
    return [...found].toSorted();
}

describe('fleet', () => {
    afterEach(settled);

    // invariant: every plugin of the store the fleet's Linux bench names plans on a fresh Ubuntu of the world, alone and
    // all together, so `machinefile plan` of `@fleet/linux-dev` is refused by no plugin of the store (MF day M1, plan
    // amendment 198).
    test('every plugin of the store @fleet/linux-dev installs plans on Linux, alone and all together', async () => {
        // Given - the store's plugins the fleet's Linux bench installs, read from its files
        const named = storePluginsOf('machinefiles/linux-dev.yaml');

        // When - each is planned alone on a fresh Ubuntu of the world, then all of them together
        const alone: (readonly [string, number, string])[] = [];
        for (const name of named) {
            const [exit, , refused] = await planOf(inWorld('linux'), name);
            alone.push([name, exit, refused]);
        }
        const [exit, answered, refused] = await planOf(inWorld('linux'), ...named);

        // Then - the set is the bench's, and every plan answers, each plugin among the steps of the whole
        expect(named).toStrictEqual([
            '@spwn/agent-browser',
            '@spwn/bat',
            '@spwn/build-essential',
            '@spwn/docker',
            '@spwn/eza',
            '@spwn/fd',
            '@spwn/gh',
            '@spwn/git',
            '@spwn/git-identity',
            '@spwn/hyperfine',
            '@spwn/jq',
            '@spwn/mise',
            '@spwn/ripgrep',
            '@spwn/rustup',
            '@spwn/tmux',
            '@spwn/uv',
            '@spwn/zstd',
        ]);
        expect(alone).toStrictEqual(named.map((name) => [name, 0, ''] as const));
        expect([exit, refused]).toStrictEqual([0, '']);
        expect(named.filter((name) => !answered.includes(name))).toStrictEqual([
            '@spwn/git-identity',
        ]);
    });
});
