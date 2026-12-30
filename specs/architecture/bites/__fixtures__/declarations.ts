import { brick, engineZone, product, zone } from '../../__fixtures__/sound.ts';
import type { Fixture } from '../../__setup__/bites.ts';

const downward = 'zones import downward only';

export const fixturesI01: readonly Fixture[] = [
    {
        rule: 'I-01',
        breaks: 'an engine brick that needs a machine brick',
        patch: { 'packages/core/engine/link/brick.yaml': brick('link', 'living', 'needs: [packages/core/machine/machine]\n') },
        says: [`packages/core/engine/link: needs packages/core/machine/machine, and packages/core/engine does not import packages/core/machine: ${downward}`],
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
        breaks: 'the engine that imports a machine brick',
        patch: { 'packages/core/engine/engine/composition.ts': "import '../../machine/setting/composition.ts';\n" },
        says: [
            `packages/core/engine/engine/composition.ts: imports packages/core/machine/setting/composition.ts, and packages/core/engine does not import packages/core/machine: ${downward}`,
        ],
    },
    {
        rule: 'I-01',
        breaks: 'a primitive that imports the API',
        patch: { 'packages/primitives/library/composition.ts': "import '@spwn/core/extension';\n" },
        says: [
            `packages/primitives/library/composition.ts: imports packages/core/extension/index.ts, and packages/primitives does not import packages/core/extension: ${downward}`,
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
            `packages/primitives/journal: needs packages/core/kernel/call, and packages/primitives does not import packages/core/kernel: ${downward}`,
            `packages/primitives/library: needs packages/core/kernel/call, and packages/primitives does not import packages/core/kernel: ${downward}`,
            `packages/primitives/journal/contract/journal.ts: imports packages/core/kernel/call/call.ts, and packages/primitives does not import packages/core/kernel: ${downward}`,
            `packages/primitives/library/contract/post.ts: imports packages/core/kernel/call/call.ts, and packages/primitives does not import packages/core/kernel: ${downward}`,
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
        patch: { 'packages/primitives/quality/brick.yaml': brick('quality', 'outline', 'needs: [packages/primitives/library]\n') },
        says: ['packages/primitives/quality: needs packages/primitives/library, and a brick of packages/primitives needs no brick of it'],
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

export const fixturesI14: readonly Fixture[] = [
    {
        rule: 'I-14',
        breaks: 'the engine whose zone imports the machine zone',
        patch: { 'packages/core/engine/zone.yaml': zone('packages/core/engine', engineZone.replace('packages/core/extension]', 'packages/core/extension, packages/core/machine]')) },
        says: ['packages/core/engine/zone.yaml: imports packages/core/machine: the engine stands on the kernel and the APIs alone'],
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
            'product.yaml: packages/core/engine is no zone: the core is the kernel, the two APIs, the engine and the machine zone',
        ],
    },
];
