import { brick, engineZone, osZone, product, zone } from '../../__fixtures__/sound.ts';
import type { Fixture } from '../../__setup__/bites.ts';

const downward = 'zones import downward only';

const spaced = 'what a space stands on, the kernel, an API or a zone a space imports, imports no space';

const unasked = 'the agents ask the project where they work, and the project never asks for agents';

const laidOut =
    'how the agents are laid out in a project is the Agent space\'s alone, and the project is handed its agents at the composition';

export const fixturesI01: readonly Fixture[] = [
    {
        rule: 'I-01',
        breaks: 'a Machine brick that needs an Agent brick',
        patch: { 'packages/core/machine/setting/brick.yaml': brick('setting', 'living', 'needs: [packages/core/kernel/call, packages/core/agent/agent]\n') },
        says: [`packages/core/machine/setting: needs packages/core/agent/agent, and packages/core/machine does not import packages/core/agent: ${downward}`],
    },
    {
        rule: 'I-01',
        breaks: 'the API that imports the core it is hosted by',
        patch: { 'packages/core/extension/extension.ts': "import type { List } from '../machine/machine/contract/list.ts';\n" },
        says: [
            `packages/core/extension/extension.ts: imports packages/core/machine/machine/contract/list.ts, and packages/core/extension does not import packages/core/machine: ${downward}`,
        ],
    },
    {
        rule: 'I-01',
        breaks: 'a core brick that imports an extension',
        patch: { 'packages/core/machine/setting/composition.ts': "import '@spwn/extensions/storage';\n" },
        says: [
            `packages/core/machine/setting/composition.ts: imports packages/extensions/machines/storage/extension.ts, and packages/core/machine does not import packages/extensions: ${downward}`,
        ],
    },
    {
        rule: 'I-01',
        breaks: 'the specimen imported by code that is no proof',
        patch: { 'packages/core/engine/engine/composition.ts': "import '@spwn/extensions/example';\n" },
        says: [
            `packages/core/engine/engine/composition.ts: imports packages/extensions/machines/example/extension.ts, and packages/core/engine does not import packages/extensions: ${downward}`,
        ],
    },
    {
        rule: 'I-01',
        breaks: 'the engine that imports a brick of a space',
        patch: { 'packages/core/engine/engine/composition.ts': "import '../../machine/setting/composition.ts';\n" },
        says: [
            `packages/core/engine/engine/composition.ts: imports packages/core/machine/setting/composition.ts, and packages/core/engine does not import packages/core/machine: ${downward}`,
        ],
    },
    {
        rule: 'I-01',
        breaks: 'a primitive that imports the API',
        patch: { 'packages/primitives/board/composition.ts': "import '@spwn/core/extension';\n" },
        says: [
            `packages/primitives/board/composition.ts: imports packages/core/extension/index.ts, and packages/primitives does not import packages/core/extension: ${downward}`,
        ],
    },
    {
        rule: 'I-01',
        breaks: 'a need that names no brick',
        patch: { 'packages/core/machine/image/brick.yaml': brick('image', 'outline', 'needs: [packages/core/machine/tunnels]\n') },
        says: ['packages/core/machine/image: needs packages/core/machine/tunnels, which is no other brick'],
    },
    {
        rule: 'I-01',
        breaks: 'a zone that imports no zone',
        patch: { 'packages/primitives/zone.yaml': zone('packages/primitives', 'imports: [kernel]\n', 'standalone: true\n') },
        says: [
            'packages/primitives/zone.yaml: imports kernel, which is no other zone',
            `packages/primitives/board: needs packages/core/kernel/call, and packages/primitives does not import packages/core/kernel: ${downward}`,
            `packages/primitives/journal: needs packages/core/kernel/call, and packages/primitives does not import packages/core/kernel: ${downward}`,
            `packages/primitives/board/contract/post.ts: imports packages/core/kernel/call/call.ts, and packages/primitives does not import packages/core/kernel: ${downward}`,
            `packages/primitives/journal/contract/journal.ts: imports packages/core/kernel/call/call.ts, and packages/primitives does not import packages/core/kernel: ${downward}`,
        ],
    },
    {
        rule: 'I-01',
        breaks: 'two zones that import each other',
        patch: { 'packages/core/kernel/zone.yaml': zone('packages/core/kernel', 'imports: [packages/primitives]\n') },
        says: [
            'packages/core/kernel/zone.yaml: imports packages/primitives, which imports it back',
            'packages/primitives/zone.yaml: imports packages/core/kernel, which imports it back',
        ],
    },
];

export const fixturesI02: readonly Fixture[] = [
    {
        rule: 'I-02',
        breaks: 'a primitive that needs a primitive',
        patch: { 'packages/primitives/flow/brick.yaml': brick('flow', 'outline', 'needs: [packages/primitives/board]\n') },
        says: ['packages/primitives/flow: needs packages/primitives/board, and a brick of packages/primitives needs no brick of it'],
    },
];

export const fixturesI03: readonly Fixture[] = [
    {
        rule: 'I-03',
        breaks: 'two bricks that need each other',
        patch: {
            'packages/core/machine/machine/brick.yaml': brick('machine', 'living', 'needs: [packages/core/kernel/call, packages/core/machine/image]\n'),
        },
        says: [
            'a cycle of needs: packages/core/machine/image -> packages/core/machine/machine -> packages/core/machine/image',
            'a cycle of needs: packages/core/machine/machine -> packages/core/machine/image -> packages/core/machine/machine',
        ],
    },
];

const lostOs = zone('packages/core/os', osZone.replace('space: os\n', ''));

const noZone = (space: string): string =>
    `product.yaml: the space ${space} is no zone and not drafted: the core is the kernel, the two APIs and the three spaces, packages/core/${space} among them, or a part of that space drafted with its home in __drafts__/outline/core/${space}`;

// value: the sound product with one part of the OS space, in the state and at the home given.
const withPart = (state: string, home: string): string =>
    `${product}parts:\n    - {name: Workflows, space: os, state: ${state}, home: [${home}]}\n`;

export const fixturesI13: readonly Fixture[] = [
    {
        rule: 'I-13',
        breaks: 'the Machine space that leans on the Agent space',
        patch: { 'packages/core/machine/zone.yaml': zone('packages/core/machine', 'imports: [packages/core/kernel, packages/core/extension, packages/core/agent]\n', 'space: machine\n') },
        says: [
            'packages/core/machine/zone.yaml: imports packages/core/agent: the spaces lean one way, machine <- agent <- os, and the space machine never leans on the space agent',
        ],
    },
    {
        rule: 'I-13',
        breaks: 'the Agent space that leans on the OS space',
        patch: {
            'packages/core/agent/zone.yaml': zone('packages/core/agent', 'imports: [packages/core/kernel, packages/core/extension, packages/core/machine, packages/core/os]\n', 'space: agent\n'),
        },
        says: [
            'packages/core/agent/zone.yaml: imports packages/core/os: the spaces lean one way, machine <- agent <- os, and the space agent never leans on the space os',
        ],
    },
    {
        rule: 'I-13',
        breaks: 'the API of extensions that imports a space',
        patch: {
            'packages/core/extension/zone.yaml': zone('packages/core/extension', 'imports: [packages/core/kernel, packages/core/machine]\n', 'api: true\n', 'holds:\n    - package\n'),
        },
        says: [`packages/core/extension/zone.yaml: imports packages/core/machine, a space: ${spaced}`],
    },
    {
        rule: 'I-13',
        breaks: 'the kernel that imports a space',
        patch: { 'packages/core/kernel/zone.yaml': zone('packages/core/kernel', 'imports: [packages/core/agent]\n') },
        says: [`packages/core/kernel/zone.yaml: imports packages/core/agent, a space: ${spaced}`],
    },
    {
        rule: 'I-13',
        breaks: 'the primitives, which the OS space composes, that import a space',
        patch: { 'packages/primitives/zone.yaml': zone('packages/primitives', 'imports: [packages/core/kernel, packages/core/machine]\n', 'standalone: true\n') },
        says: [`packages/primitives/zone.yaml: imports packages/core/machine, a space: ${spaced}`],
    },
    {
        rule: 'I-13',
        breaks: 'a space the product does not have',
        patch: { 'packages/core/agent/zone.yaml': zone('packages/core/agent', 'imports: [packages/core/kernel, packages/core/extension, packages/core/machine]\n', 'space: cloud\n') },
        says: [
            'packages/core/agent/zone.yaml: space "cloud" is not one of [machine agent os]',
            'packages/core/agent/zone.yaml: imports packages/core/machine: the spaces lean one way, machine <- agent <- os, and the space cloud never leans on the space machine',
            noZone('agent'),
        ],
    },
    {
        rule: 'I-13',
        breaks: 'a space neither a zone nor drafted, its part still being made',
        patch: { 'packages/core/os/zone.yaml': lostOs, 'product.yaml': withPart('being-made', '__drafts__/outline/core/os') },
        says: [noZone('os')],
    },
    {
        rule: 'I-13',
        breaks: 'a space drafted with its home outside the drafts of the core',
        patch: { 'packages/core/os/zone.yaml': lostOs, 'product.yaml': withPart('drafted', 'packages/primitives/flow') },
        says: [noZone('os')],
    },
    {
        rule: 'I-13',
        breaks: 'a space drafted whose folder in the drafts of the core is not in the tree',
        patch: { 'packages/core/os/zone.yaml': lostOs, 'product.yaml': withPart('drafted', '__drafts__/outline/core/os') },
        says: [noZone('os')],
    },
    {
        rule: 'I-13',
        breaks: 'a space that is lost',
        patch: { 'packages/core/os/zone.yaml': lostOs },
        says: [noZone('os')],
    },
    {
        rule: 'I-13',
        breaks: 'the project brick that needs a brick of the Agent space',
        patch: { 'packages/core/os/project/brick.yaml': brick('project', 'outline', 'needs: [packages/core/agent/agent]\n') },
        says: [`packages/core/os/project: needs packages/core/agent/agent: ${unasked}`],
    },
    {
        rule: 'I-13',
        breaks: 'the project brick that imports the Agent space',
        patch: { 'packages/core/os/project/composition.ts': "import '../../agent/agent/contract/place.ts';\n" },
        says: [`packages/core/os/project/composition.ts: imports packages/core/agent/agent/contract/place.ts: ${unasked}`],
    },
    {
        rule: 'I-13',
        breaks: "the project brick that names the agents' folder",
        patch: {
            'packages/core/os/project/internal/domain/project.ts':
                'export function entry(agent: string): string { return "agents/" + agent + ".yaml"; }\n',
        },
        says: [`packages/core/os/project/internal/domain/project.ts: names "agents/: ${laidOut}`],
    },
    {
        rule: 'I-13',
        breaks: "the project brick that writes into a new project's agents' folder",
        patch: { 'packages/core/os/project/README.md': '# project\n\nA new project holds web/agents/neo.yaml.\n' },
        says: [`packages/core/os/project/README.md: names web/agents/: ${laidOut}`],
    },
    {
        rule: 'I-13',
        breaks: "the project brick that lists the agents' folder by its word",
        patch: { 'packages/core/os/project/internal/domain/project.ts': 'export const agents = "agents"\n' },
        says: [`packages/core/os/project/internal/domain/project.ts: names "agents": ${laidOut}`],
    },
    {
        rule: 'I-13',
        breaks: "the project brick that reads an agent's prompt",
        patch: { 'packages/core/os/project/contract/projects.ts': 'export const prompt = "SOUL.md"\n' },
        says: [`packages/core/os/project/contract/projects.ts: names SOUL.md: ${laidOut}`],
    },
    {
        rule: 'I-13',
        breaks: 'a space outside the folder of its name',
        patch: {
            'packages/core/os/zone.yaml': lostOs,
            'packages/primitives/zone.yaml': zone('packages/primitives', 'imports: [packages/core/kernel]\n', 'standalone: true\n', 'space: os\n'),
        },
        says: ['packages/primitives/zone.yaml: the space os lives in packages/core/os'],
    },
];

export const fixturesI14: readonly Fixture[] = [
    {
        rule: 'I-14',
        breaks: 'the engine whose zone imports a space',
        patch: { 'packages/core/engine/zone.yaml': zone('packages/core/engine', engineZone.replace('packages/core/extension]', 'packages/core/extension, packages/core/machine]')) },
        says: ['packages/core/engine/zone.yaml: imports packages/core/machine, the space machine: the engine names no brick of a space'],
    },
    {
        rule: 'I-14',
        breaks: 'the engine whose zone imports the primitives',
        patch: { 'packages/core/engine/zone.yaml': zone('packages/core/engine', engineZone.replace('packages/core/extension]', 'packages/core/extension, packages/primitives]')) },
        says: ['packages/core/engine/zone.yaml: imports packages/primitives: the engine stands on the kernel and the APIs alone'],
    },
    {
        rule: 'I-14',
        breaks: 'a core with no engine',
        patch: { 'packages/core/engine/zone.yaml': null, 'product.yaml': product.replace('packages/core/engine, ', '') },
        says: [
            'product.yaml: packages/core/engine is no zone: the core is the kernel, the two APIs, the engine and the three spaces',
        ],
    },
];
