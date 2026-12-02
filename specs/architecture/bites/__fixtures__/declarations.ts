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
        patch: { 'core/machine/setting/brick.yaml': brick('setting', 'living', 'needs: [core/kernel/call, core/agent/agent]\n') },
        says: [`core/machine/setting: needs core/agent/agent, and core/machine does not import core/agent: ${downward}`],
    },
    {
        rule: 'I-01',
        breaks: 'the API that imports the core it is hosted by',
        patch: { 'core/extension/extension.ts': "import type { List } from '../machine/machine/contract/list.ts';\n" },
        says: [
            `core/extension/extension.ts: imports core/machine/machine/contract/list.ts, and core/extension does not import core/machine: ${downward}`,
        ],
    },
    {
        rule: 'I-01',
        breaks: 'a core brick that imports an extension',
        patch: { 'core/machine/setting/composition.ts': "import '@spwn/extensions/storage';\n" },
        says: [
            `core/machine/setting/composition.ts: imports extensions/storage/extension.ts, and core/machine does not import extensions: ${downward}`,
        ],
    },
    {
        rule: 'I-01',
        breaks: 'the specimen imported by code that is no proof',
        patch: { 'core/engine/engine/composition.ts': "import '@spwn/extensions/example';\n" },
        says: [
            `core/engine/engine/composition.ts: imports extensions/example/extension.ts, and core/engine does not import extensions: ${downward}`,
        ],
    },
    {
        rule: 'I-01',
        breaks: 'the engine that imports a brick of a space',
        patch: { 'core/engine/engine/composition.ts': "import '../../machine/setting/composition.ts';\n" },
        says: [
            `core/engine/engine/composition.ts: imports core/machine/setting/composition.ts, and core/engine does not import core/machine: ${downward}`,
        ],
    },
    {
        rule: 'I-01',
        breaks: 'a primitive that imports the API',
        patch: { 'primitives/board/composition.ts': "import '@spwn/core/extension';\n" },
        says: [
            `primitives/board/composition.ts: imports core/extension/extension.ts, and primitives does not import core/extension: ${downward}`,
        ],
    },
    {
        rule: 'I-01',
        breaks: 'a need that names no brick',
        patch: { 'core/machine/image/brick.yaml': brick('image', 'outline', 'needs: [core/machine/tunnels]\n') },
        says: ['core/machine/image: needs core/machine/tunnels, which is no other brick'],
    },
    {
        rule: 'I-01',
        breaks: 'a zone that imports no zone',
        patch: { 'primitives/zone.yaml': zone('primitives', 'imports: [kernel]\n', 'standalone: true\n') },
        says: [
            'primitives/zone.yaml: imports kernel, which is no other zone',
            `primitives/board: needs core/kernel/call, and primitives does not import core/kernel: ${downward}`,
            `primitives/journal: needs core/kernel/call, and primitives does not import core/kernel: ${downward}`,
            `primitives/board/contract/post.ts: imports core/kernel/call/call.ts, and primitives does not import core/kernel: ${downward}`,
            `primitives/journal/contract/journal.ts: imports core/kernel/call/call.ts, and primitives does not import core/kernel: ${downward}`,
        ],
    },
    {
        rule: 'I-01',
        breaks: 'two zones that import each other',
        patch: { 'core/kernel/zone.yaml': zone('core/kernel', 'imports: [primitives]\n') },
        says: [
            'core/kernel/zone.yaml: imports primitives, which imports it back',
            'primitives/zone.yaml: imports core/kernel, which imports it back',
        ],
    },
];

export const fixturesI02: readonly Fixture[] = [
    {
        rule: 'I-02',
        breaks: 'a primitive that needs a primitive',
        patch: { 'primitives/flow/brick.yaml': brick('flow', 'outline', 'needs: [primitives/board]\n') },
        says: ['primitives/flow: needs primitives/board, and a brick of primitives needs no brick of it'],
    },
];

export const fixturesI03: readonly Fixture[] = [
    {
        rule: 'I-03',
        breaks: 'two bricks that need each other',
        patch: {
            'core/machine/machine/brick.yaml': brick('machine', 'living', 'needs: [core/kernel/call, core/machine/image]\n'),
        },
        says: [
            'a cycle of needs: core/machine/image -> core/machine/machine -> core/machine/image',
            'a cycle of needs: core/machine/machine -> core/machine/image -> core/machine/machine',
        ],
    },
];

const lostOs = zone('core/os', osZone.replace('space: os\n', ''));

const noZone = (space: string): string =>
    `product.yaml: the space ${space} is no zone and not drafted: the core is the kernel, the two APIs and the three spaces, core/${space} among them, or a part of that space drafted with its home in __drafts__/outline/core/${space}`;

// value: the sound product with one part of the OS space, in the state and at the home given.
const withPart = (state: string, home: string): string =>
    `${product}parts:\n    - {name: Workflows, space: os, state: ${state}, home: [${home}]}\n`;

export const fixturesI13: readonly Fixture[] = [
    {
        rule: 'I-13',
        breaks: 'the Machine space that leans on the Agent space',
        patch: { 'core/machine/zone.yaml': zone('core/machine', 'imports: [core/kernel, core/extension, core/agent]\n', 'space: machine\n') },
        says: [
            'core/machine/zone.yaml: imports core/agent: the spaces lean one way, machine <- agent <- os, and the space machine never leans on the space agent',
        ],
    },
    {
        rule: 'I-13',
        breaks: 'the Agent space that leans on the OS space',
        patch: {
            'core/agent/zone.yaml': zone('core/agent', 'imports: [core/kernel, core/extension, core/machine, core/os]\n', 'space: agent\n'),
        },
        says: [
            'core/agent/zone.yaml: imports core/os: the spaces lean one way, machine <- agent <- os, and the space agent never leans on the space os',
        ],
    },
    {
        rule: 'I-13',
        breaks: 'the API of extensions that imports a space',
        patch: {
            'core/extension/zone.yaml': zone('core/extension', 'imports: [core/kernel, core/machine]\n', 'api: true\n', 'holds:\n    - package\n'),
        },
        says: [`core/extension/zone.yaml: imports core/machine, a space: ${spaced}`],
    },
    {
        rule: 'I-13',
        breaks: 'the kernel that imports a space',
        patch: { 'core/kernel/zone.yaml': zone('core/kernel', 'imports: [core/agent]\n') },
        says: [`core/kernel/zone.yaml: imports core/agent, a space: ${spaced}`],
    },
    {
        rule: 'I-13',
        breaks: 'the primitives, which the OS space composes, that import a space',
        patch: { 'primitives/zone.yaml': zone('primitives', 'imports: [core/kernel, core/machine]\n', 'standalone: true\n') },
        says: [`primitives/zone.yaml: imports core/machine, a space: ${spaced}`],
    },
    {
        rule: 'I-13',
        breaks: 'a space the product does not have',
        patch: { 'core/agent/zone.yaml': zone('core/agent', 'imports: [core/kernel, core/extension, core/machine]\n', 'space: cloud\n') },
        says: [
            'core/agent/zone.yaml: space "cloud" is not one of [machine agent os]',
            'core/agent/zone.yaml: imports core/machine: the spaces lean one way, machine <- agent <- os, and the space cloud never leans on the space machine',
            noZone('agent'),
        ],
    },
    {
        rule: 'I-13',
        breaks: 'a space neither a zone nor drafted, its part still being made',
        patch: { 'core/os/zone.yaml': lostOs, 'product.yaml': withPart('being-made', '__drafts__/outline/core/os') },
        says: [noZone('os')],
    },
    {
        rule: 'I-13',
        breaks: 'a space drafted with its home outside the drafts of the core',
        patch: { 'core/os/zone.yaml': lostOs, 'product.yaml': withPart('drafted', 'primitives/flow') },
        says: [noZone('os')],
    },
    {
        rule: 'I-13',
        breaks: 'a space drafted whose folder in the drafts of the core is not in the tree',
        patch: { 'core/os/zone.yaml': lostOs, 'product.yaml': withPart('drafted', '__drafts__/outline/core/os') },
        says: [noZone('os')],
    },
    {
        rule: 'I-13',
        breaks: 'a space that is lost',
        patch: { 'core/os/zone.yaml': lostOs },
        says: [noZone('os')],
    },
    {
        rule: 'I-13',
        breaks: 'the project brick that needs a brick of the Agent space',
        patch: { 'core/os/project/brick.yaml': brick('project', 'outline', 'needs: [core/agent/agent]\n') },
        says: [`core/os/project: needs core/agent/agent: ${unasked}`],
    },
    {
        rule: 'I-13',
        breaks: 'the project brick that imports the Agent space',
        patch: { 'core/os/project/composition.ts': "import '../../agent/agent/contract/place.ts';\n" },
        says: [`core/os/project/composition.ts: imports core/agent/agent/contract/place.ts: ${unasked}`],
    },
    {
        rule: 'I-13',
        breaks: "the project brick that names the agents' folder",
        patch: {
            'core/os/project/internal/domain/project.ts':
                'export function entry(agent: string): string { return "agents/" + agent + ".yaml"; }\n',
        },
        says: [`core/os/project/internal/domain/project.ts: names "agents/: ${laidOut}`],
    },
    {
        rule: 'I-13',
        breaks: "the project brick that writes into a new project's agents' folder",
        patch: { 'core/os/project/README.md': '# project\n\nA new project holds web/agents/neo.yaml.\n' },
        says: [`core/os/project/README.md: names web/agents/: ${laidOut}`],
    },
    {
        rule: 'I-13',
        breaks: "the project brick that lists the agents' folder by its word",
        patch: { 'core/os/project/internal/domain/project.ts': 'export const agents = "agents"\n' },
        says: [`core/os/project/internal/domain/project.ts: names "agents": ${laidOut}`],
    },
    {
        rule: 'I-13',
        breaks: "the project brick that reads an agent's prompt",
        patch: { 'core/os/project/contract/projects.ts': 'export const prompt = "SOUL.md"\n' },
        says: [`core/os/project/contract/projects.ts: names SOUL.md: ${laidOut}`],
    },
    {
        rule: 'I-13',
        breaks: 'a space outside the folder of its name',
        patch: {
            'core/os/zone.yaml': lostOs,
            'primitives/zone.yaml': zone('primitives', 'imports: [core/kernel]\n', 'standalone: true\n', 'space: os\n'),
        },
        says: ['primitives/zone.yaml: the space os lives in core/os'],
    },
];

export const fixturesI14: readonly Fixture[] = [
    {
        rule: 'I-14',
        breaks: 'the engine whose zone imports a space',
        patch: { 'core/engine/zone.yaml': zone('core/engine', engineZone.replace('core/extension]', 'core/extension, core/machine]')) },
        says: ['core/engine/zone.yaml: imports core/machine, the space machine: the engine names no brick of a space'],
    },
    {
        rule: 'I-14',
        breaks: 'the engine whose zone imports the primitives',
        patch: { 'core/engine/zone.yaml': zone('core/engine', engineZone.replace('core/extension]', 'core/extension, primitives]')) },
        says: ['core/engine/zone.yaml: imports primitives: the engine stands on the kernel and the APIs alone'],
    },
    {
        rule: 'I-14',
        breaks: 'a core with no engine',
        patch: { 'core/engine/zone.yaml': null, 'product.yaml': product.replace('core/engine, ', '') },
        says: [
            'product.yaml: core/engine is no zone: the core is the kernel, the two APIs, the engine and the three spaces',
        ],
    },
];
