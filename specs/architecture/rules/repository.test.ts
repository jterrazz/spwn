import { settled } from '@spwn/test/double';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import core from '../../../packages/core/studio.config.ts';
import extensions from '../../../packages/extensions/studio.config.ts';
import primitives from '../../../packages/primitives/studio.config.ts';
import store from '../../../store/studio.config.ts';
import { filesOnDisk, readOnce } from '../../__setup__/files.ts';
import { debtsOf, judged, owed } from '../__setup__/bites.ts';
import { rules } from '../__setup__/catalogue.ts';
import { fieldOf } from '../__setup__/fields.ts';
import { measured } from '../__setup__/graph.ts';
import { brickLayers } from '../__setup__/layers.ts';
import { isScript, proof, walk, zoneScripts } from '../__setup__/place.ts';
import { doorFace } from '../__setup__/rules/doors.ts';
import { adapter, kernelFace, reach, simulated } from '../__setup__/rules/schedule.ts';
import { load } from '../__setup__/tree.ts';

function declared(config: unknown): unknown {
    return fieldOf(fieldOf(fieldOf(config, 'typescript'), 'architecture'), 'layers');
}

const root = fileURLToPath(new URL('../../../', import.meta.url));
const tree = load(readOnce(filesOnDisk(root)));
const debts = readFileSync(fileURLToPath(new URL('../baseline.txt', import.meta.url)), 'utf8');
const baseline = debtsOf(debts);

// value: the time one rule is given over the whole tree, in milliseconds: about four times the slowest on GitHub's Mac,
// the first, which reads the syntax of every file for all of them. The rules together take 21 s there (2026-12-26).
const judgingTheTree = 20_000;

describe('repository', () => {
    afterEach(settled);

    test.each(rules.map((rule) => [rule.id, rule] as const))(
        '%s refuses nothing in the tree as it stands, but for the debts the baseline owes it',
        (id, rule) => {
            // Given - the repository, read from its declarations and its files, once for every rule
            const verdict = judged([rule], tree);

            // Then - every crossing is a debt of the baseline, and every debt is still a crossing
            expect(
                owed(
                    verdict,
                    baseline.filter((debt) => debt.rule === id),
                ),
            ).toStrictEqual([]);
        },
        judgingTheTree,
    );

    test('every debt of the baseline is owed to a rule', () => {
        // Given - the rules, by their id
        const known = new Set(rules.map((rule) => rule.id));

        // Then - no debt names another, which no rule's own judgement would read
        expect(baseline.filter((debt) => !known.has(debt.rule))).toStrictEqual([]);
    });

    test("the face of the door the doors' rule names is a file of the tree", () => {
        // Given - the one file the native door is loaded through

        // Then - it is there and loads the addon, so the rule judges the real face
        expect(tree.files.read(doorFace)?.includes('process.dlopen(')).toBe(true);
    });

    test('what a simulated test composes, and the real kernel, are files of the tree', () => {
        // Given - the roots the rule of a simulated world reads from, and the kernel it leaves to the real adapter
        const named = [...simulated, kernelFace];

        // Then - each is there, so the rule judges the real compositions
        expect(named.filter((file) => tree.files.read(file) === undefined)).toStrictEqual([]);
    });

    test('the system createSystem builds reaches no file of the real kernel, at any depth, so no door is loaded over another kernel', () => {
        // Given - the files the policy `createSystem` hands the kernel to reaches by value, and the real kernel's own
        const folder = kernelFace.slice(0, kernelFace.lastIndexOf('/'));
        const policy = reach(tree, [`${folder}/local.ts`]);
        const own = adapter(tree);

        // Then - the policy is there, and none of the real kernel's files is among what it reaches
        expect([policy.size > 1, [...policy].filter((file) => own.has(file))]).toStrictEqual([
            true,
            [],
        ]);
    });

    test('core contracts and command line operations reach no adapter through a public export', () => {
        // Given - the values a command can use, including everything a contract exports again
        const contracts = zoneScripts(tree).filter(
            (file) =>
                file.startsWith('packages/core/') &&
                file.includes('/contract/') &&
                !proof(tree, file),
        );
        const commands = walk(tree, 'apps/cli/application', isScript).filter(
            (file) => !proof(tree, file),
        );
        const fromCommands = reach(tree, commands);
        const values = new Set([...fromCommands, ...reach(tree, contracts)]);

        // Then - command imports resolve across the package boundary and the adapter choice stays at composition
        const outside = [...values].filter(
            (file) => file.includes('/infrastructure/') || file.endsWith('/composition.ts'),
        );
        expect([contracts.some((file) => fromCommands.has(file)), outside]).toStrictEqual([
            true,
            [],
        ]);
    });

    test('each zone on Bun that holds TypeScript hands the toolchain the layers of its bricks', () => {
        // Given - the layer maps the four member zones declare
        const maps = [declared(core), declared(extensions), declared(primitives), declared(store)];

        // Then - each is the layers of a brick at its depth
        expect(maps).toStrictEqual([
            brickLayers('[^/]+/[^/]+'),
            brickLayers('[^/]+/[^/]+'),
            brickLayers('[^/]+'),
            brickLayers('[^/]+/[^/]+'),
        ]);
    });

    test('the graph reads the files of the zones and the imports between them', () => {
        // Given - the import graph of the repository
        const read = measured(tree);

        // Then - it read files, and edges among them
        expect(read.files).toBeGreaterThan(0);
        expect(read.edges).toBeGreaterThan(0);
    });
});
