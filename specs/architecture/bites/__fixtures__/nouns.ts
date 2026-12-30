import { brick, manifest } from '../../__fixtures__/sound.ts';
import type { Fixture } from '../../__setup__/bites.ts';

// value: crossings of V-02.
export const fixturesV02: readonly Fixture[] = [
    {
        rule: 'V-02',
        breaks: 'two bricks of one name',
        patch: {
            'packages/core/machine/library/README.md': '# library\n\nIt is library.\n',
            'packages/core/machine/library/brick.yaml': brick('library', 'outline'),
        },
        says: [
            'packages/primitives/library: packages/core/machine/library already has that name, and a call is named <brick>.<verb>',
        ],
    },
    {
        rule: 'V-02',
        breaks: 'an extension that takes the name of a brick of the core',
        patch: {
            'packages/extensions/machines/setting/README.md': '# setting\n\nIt is setting.\n',
            'packages/extensions/machines/setting/extension.yaml': manifest('setting'),
            'packages/extensions/machines/setting/extension.ts': "import type { Api } from '@spwn/core/extension';\n",
        },
        says: [
            'packages/extensions/machines/setting: packages/core/machine/setting already has that name, and a call is named <brick>.<verb>',
        ],
    },
    {
        rule: 'V-02',
        breaks: 'a call published under the name of a unit it does not need',
        patch: {
            'packages/primitives/library/brick.yaml': brick(
                'library',
                'living',
                'needs: [packages/core/kernel/call]\n',
                'publishes:\n    calls: [setting.post]\n',
            ),
        },
        says: [
            'packages/primitives/library/brick.yaml: gives setting.post under `setting`, the name of packages/core/machine/setting, which it does not need',
        ],
    },
    {
        rule: 'V-02',
        breaks: 'two bricks that give calls under one noun and do not need each other',
        patch: {
            'packages/core/machine/machine/brick.yaml': brick(
                'machine',
                'living',
                'needs: [packages/core/kernel/call]\n',
                'publishes:\n    calls: [machines.list]\n',
            ),
            'packages/primitives/quality/brick.yaml': brick('quality', 'outline', 'publishes:\n    calls: [machines.pin]\n'),
        },
        says: [
            'packages/primitives/quality/brick.yaml: gives machines.pin under the noun `machines`, which packages/core/machine/machine gives too: two bricks share a noun only when one needs the other',
        ],
    },
    {
        rule: 'V-02',
        breaks: 'a call owed under the name of a unit it does not need',
        patch: {
            'packages/primitives/quality/brick.yaml': brick('quality', 'outline', 'publishes:\n    owed: [journal.read]\n'),
        },
        says: [
            'packages/primitives/quality/brick.yaml: gives journal.read under `journal`, the name of packages/primitives/journal, which it does not need',
        ],
    },
];

// value: what V-02 leaves alone: a call under the name of a brick of the kernel or of a brick it needs, and a noun two
// bricks share when one needs the other, whichever comes first.
export const nounsKept: Readonly<Record<string, string>> = {
    'packages/core/machine/machine/brick.yaml': brick(
        'machine',
        'living',
        'needs: [packages/core/kernel/call]\n',
        'publishes:\n    calls: [machines.list]\n',
    ),
    'packages/core/machine/image/brick.yaml': brick(
        'image',
        'outline',
        'needs: [packages/core/machine/machine]\n',
        'publishes:\n    calls: [machines.pull, call.trace, images.pull]\n',
    ),
    'packages/core/machine/setting/brick.yaml': brick(
        'setting',
        'living',
        'needs: [packages/core/kernel/call, packages/core/machine/machine, packages/core/machine/image]\n',
        'publishes:\n    calls: [images.set, machine.pin, setting.reset]\n',
    ),
};
