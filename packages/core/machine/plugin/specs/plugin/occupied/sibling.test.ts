import { settled } from '@spwn/test/double';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { digest, installing, recordOf } from '../../../__tests__/plugin/bench.ts';
import { plannedByKey } from '../../../__tests__/plugin/keyed.ts';
import { folder, inWorld, planOf, stored } from '../../../__tests__/plugin/store.ts';

type Read = Readonly<Record<string, unknown>>;

const store = join(folder, '..');

function readAt(...steps: readonly string[]): Read {
    const read: unknown = Bun.YAML.parse(readFileSync(join(store, ...steps), 'utf8'));
    return typeof read === 'object' && read !== null ? { ...read } : {};
}

function listOf(read: Read, key: string): readonly string[] {
    const held = read[key];
    return Array.isArray(held) ? held.map(String) : [];
}

const bare = (name: string): string => name.slice('@spwn/'.length);

// value: every plugin of the store, with the commands it gives.
const gives = stored.map(
    (name) => [name, listOf(readAt('plugins', `${bare(name)}.yaml`), 'provides')] as const,
);

// value: every two plugins of the store that give one command: the one installed, the one asked for, the command.
const pairs = gives.flatMap(([by, first]) =>
    gives
        .filter(([name]) => name !== by)
        .flatMap(([name, second]) =>
            first
                .filter((command) => second.includes(command))
                .map((command) => [by, name, command] as const),
        ),
);

// value: those whose own script would write the command where the installed one's file is.
const met = [
    ['@spwn/job-uv', '@spwn/uv', 'uv'],
    ['@spwn/job-workspace', '@spwn/claude-code', 'claude'],
    ['@spwn/job-workspace', '@spwn/rtk', 'rtk'],
] as const;

const roles = readdirSync(join(store, 'machinefiles')).filter((file) => file.endsWith('.yaml'));

// value: a Linux on which Spwn installed the plugin given, whose command is in the home's folder of programs.
function having(by: string, command: string, begun = false): ReturnType<typeof inWorld> {
    const dev = inWorld('linux');
    dev.held.add(`path:~/.local/bin/${command}`);
    dev.shelf.lay(
        `${by} on dev`,
        JSON.stringify({
            added: [],
            ...(begun ? { begun: true } : {}),
            kind: 'install',
            machine: 'dev',
            names: ['its script'],
            plugin: by,
            source: digest,
            way: 'script',
        }),
    );
    return dev;
}

const says = (by: string, name: string, command: string): string =>
    `${name}: ${command} is there already, given by ${by}, which Spwn installed on this machine, so nothing is installed. Use ${command} as it is: moving it would break ${by}`;

// value: the documents of a file that names the plugins given.
const documents = (names: readonly string[]): Readonly<Record<string, string>> => ({
    plugins: JSON.stringify(names),
});

describe('sibling', () => {
    afterEach(settled);

    test('the store is read for the pairs, and gives the three a role meets', () => {
        // Given - the pairs the plugins' own files make
        const found = new Set(pairs.map((one) => one.join(' ')));

        // Then - each of the three is among them
        expect(met.filter((one) => !found.has(one.join(' ')))).toStrictEqual([]);
    });

    // invariant: a file another plugin of Spwn put there is never called unknown, and nobody is told to move it.
    test.each(pairs)(
        'with %s installed, %s, which gives %s too, is not refused over its file',
        async (by, name, command) => {
            // Given - a machine where Spwn installed the first
            const dev = having(by, command);

            // When - the second is planned and installed
            const [, plan, unplanned] = await planOf(dev, name);
            const [exit, answer, refusal] = await dev.command(...installing(name));

            // Then - it goes through, and no word sends the person to the file
            expect([exit, unplanned, refusal]).toStrictEqual([0, '', '']);
            expect(`${plan}${answer}`).not.toMatch(/no record of installing|move ~|move \//u);
        },
    );

    test.each(met)('with %s installed, installing %s names it and leaves %s', async (...pair) => {
        // Given - a machine where Spwn installed the first
        const [by, name, command] = pair;
        const dev = having(by, command);
        const before = [...dev.held];

        // When - the second is installed
        const [, plan] = await planOf(dev, name);
        const [exit, answer] = await dev.command(...installing(name));

        // Then - the plan and the answer name the plugin that gives it, and nothing moved
        expect(exit).toBe(0);
        expect(plan).toContain(says(by, name, command));
        expect(answer).toContain(says(by, name, command));
        expect([...dev.held]).toStrictEqual(before);
        const record = await recordOf(dev.shelf, background(), name);
        expect(record).toBeUndefined();
    });

    test('one whose install did not end is to be finished first, and its file is not to be moved', async () => {
        // Given - an install of the job's uv that stopped
        const dev = having('@spwn/job-uv', 'uv', true);

        // When - uv is installed
        const [exit, , refusal] = await dev.command(...installing('@spwn/uv'));

        // Then - it is refused with the plugin to finish
        expect(exit).toBe(2);
        expect(refusal).toContain('Install @spwn/job-uv again first');
        expect(refusal).not.toContain('away');
    });

    // invariant: a role that brings both, or that already has one, plans as it did.
    test.each(roles.flatMap((file) => met.map((pair) => [file, ...pair] as const)))(
        '%s with %s plans %s beside it, new or with %s there',
        async (file, by, name, command) => {
            // Given - the role's own plugins and packs, and the two that give one command
            const role = readAt('machinefiles', file);
            const packed = listOf(role, 'packs').flatMap((one) =>
                listOf(readAt('packs', `${bare(one)}.yaml`), 'plugins'),
            );
            const wanted = [...new Set([...packed, ...listOf(role, 'plugins'), by])];

            // When - it is planned on a new machine, then on one that has the first
            const fresh = await plannedByKey(inWorld('linux'), documents([...wanted, name]));
            const without = await plannedByKey(having(by, command), documents(wanted));
            const beside = await plannedByKey(having(by, command), documents([...wanted, name]));

            // Then - the new machine gets both, and the other the steps of the role alone
            const steps = [fresh].flat().join('\n');
            expect([by, name].filter((one) => !steps.includes(one))).toStrictEqual([]);
            expect(without).toBeArray();
            expect(beside).toStrictEqual(without);
        },
    );
});
