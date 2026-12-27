import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { endedWithin, homed, unmade } from '../__setup__/homes.ts';
import type { Place } from '../__setup__/homes.ts';
import { dataOf, openedOver, said } from './__setup__/fleet.ts';

const folder = fileURLToPath(new URL('../../../../../store/machines/plugins', import.meta.url));
const plugins = readdirSync(folder)
    .filter((one) => one.endsWith('.yaml'))
    .map((one) => one.slice(0, -'.yaml'.length))
    .toSorted();
const requires = new Map(plugins.map((one) => [one, requiredBy(one)]));

// value: the plugins of the store one plugin requires, as its file lists them.
function requiredBy(plugin: string): readonly string[] {
    const text = readFileSync(join(folder, `${plugin}.yaml`), 'utf8');
    const listed = /^requires:\n(?<listed>(?: +- .*\n)+)/mu.exec(text)?.groups?.listed ?? '';
    return named(listed);
}

function named(text: string): readonly string[] {
    return [...text.matchAll(/@spwn\/(?<name>[\w-]+)/gu)].map((one) => one.groups?.name ?? '');
}

// value: the plugins held that neither are refused nor require, however far, one that is.
function without(held: readonly string[], refused: ReadonlySet<string>): readonly string[] {
    const gone = new Set(refused);
    for (let last = -1; last !== gone.size;) {
        last = gone.size;
        for (const [one, needs] of requires) {
            if (needs.some((need) => gone.has(need))) {
                gone.add(one);
            }
        }
    }
    return held.filter((one) => !gone.has(one));
}

// value: the preview of one file that holds every plugin of the store the system takes: those it refuses, named by the
// refusal, leave the file, which is read again.
function stocked(
    place: Place,
    system: string,
): { readonly held: number; readonly unread: unknown } {
    const file = join(homed(), 'dev.yaml');
    let held: readonly string[] = plugins;
    for (;;) {
        const listed = JSON.stringify(held.map((one) => `@spwn/${one}`));
        writeFileSync(file, `image: base\nplugins: ${listed}\n`);
        const ran = said(place, ['machinefile', 'preview', file, '--system', system, '--json']);
        if (ran.exit === 0) {
            const unknown = dataOf(ran.stdout, 'unknown');
            const unread = (Array.isArray(unknown) ? unknown : [])
                .filter((one: unknown): one is object => typeof one === 'object' && one !== null)
                .filter((one) => Reflect.get(one, 'kind') === 'command')
                .map((one): unknown => Reflect.get(one, 'says'));
            return { held: held.length, unread };
        }
        const why = /"cause":"(?<why>(?:[^"\\]|\\.)*)"/u.exec(ran.stdout + ran.stderr);
        const left = without(held, new Set(named(why?.groups?.why ?? '')));
        if (left.length === held.length) {
            throw new Error(ran.stdout + ran.stderr);
        }
        held = left;
    }
}

describe('stocked', () => {
    afterAll(unmade);

    // invariant: whatever a plan of the store's plugins asks a guest, the guest that does not exist yet knows how to
    // answer: a read added to the planner and not to it is named here, by its command. The account of a Mac, which the
    // package of Homebrew is handed, is the one thing left to the machine.
    test.each([
        ['ubuntu', []],
        ['macos', ['what the command /usr/bin/id -un answers']],
    ] as const)(
        'every plugin of the store previewed for %s leaves no other command unanswered',
        async (system, left) => {
            // Given - an engine, and a file that holds every plugin of the store that system takes
            const { engine, place } = await openedOver(system === 'macos' ? 'macos' : 'linux');
            try {
                const { held, unread } = stocked(place, system);

                // Then - most of the store is held, and nothing it asks is left unanswered
                expect([held > plugins.length / 2, unread]).toStrictEqual([true, [...left]]);
            } finally {
                await engine.stdin.end();
                await endedWithin(engine);
            }
        },
        180_000,
    );
});
