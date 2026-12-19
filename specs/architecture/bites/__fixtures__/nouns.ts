import { brick, manifest } from '../../__fixtures__/sound.ts';
import type { Fixture } from '../../__setup__/bites.ts';

// value: the oracle's fixtures of V-02 (`v02_nouns_test.go`), under their names.
export const fixturesV02: readonly Fixture[] = [
    {
        rule: 'V-02',
        breaks: 'two bricks of one name',
        patch: {
            'core/machine/board/README.md': '# board\n\nIt is board.\n',
            'core/machine/board/brick.yaml': brick('board', 'outline'),
        },
        says: [
            'primitives/board: core/machine/board already has that name, and a call is named <brick>.<verb>',
        ],
    },
    {
        rule: 'V-02',
        breaks: 'an extension that takes the name of a brick of the core',
        patch: {
            'extensions/setting/README.md': '# setting\n\nIt is setting.\n',
            'extensions/setting/extension.yaml': manifest('setting'),
            'extensions/setting/extension.ts': "import type { Api } from '@spwn/core/extension';\n",
        },
        says: [
            'extensions/setting: core/machine/setting already has that name, and a call is named <brick>.<verb>',
        ],
    },
    {
        rule: 'V-02',
        breaks: 'a call published under the name of a unit it does not need',
        patch: {
            'primitives/board/brick.yaml': brick(
                'board',
                'living',
                'needs: [core/kernel/call]\n',
                'publishes:\n    calls: [setting.post]\n',
            ),
        },
        says: [
            'primitives/board/brick.yaml: gives setting.post under `setting`, the name of core/machine/setting, which it does not need',
        ],
    },
    {
        rule: 'V-02',
        breaks: 'two bricks that give calls under one noun and do not need each other',
        patch: {
            'core/machine/machine/brick.yaml': brick(
                'machine',
                'living',
                'needs: [core/kernel/call]\n',
                'publishes:\n    calls: [machines.list]\n',
            ),
            'primitives/flow/brick.yaml': brick('flow', 'outline', 'publishes:\n    calls: [machines.pin]\n'),
        },
        says: [
            'primitives/flow/brick.yaml: gives machines.pin under the noun `machines`, which core/machine/machine gives too: two bricks share a noun only when one needs the other',
        ],
    },
    {
        rule: 'V-02',
        breaks: 'a call owed under the name of a unit it does not need',
        patch: {
            'primitives/flow/brick.yaml': brick('flow', 'outline', 'publishes:\n    owed: [journal.read]\n'),
        },
        says: [
            'primitives/flow/brick.yaml: gives journal.read under `journal`, the name of primitives/journal, which it does not need',
        ],
    },
];

// value: what V-02 leaves alone: a call under the name of a brick of the kernel or of a brick it needs, and a noun two
// bricks share when one needs the other, whichever comes first.
export const nounsKept: Readonly<Record<string, string>> = {
    'core/machine/machine/brick.yaml': brick(
        'machine',
        'living',
        'needs: [core/kernel/call]\n',
        'publishes:\n    calls: [machines.list]\n',
    ),
    'core/machine/image/brick.yaml': brick(
        'image',
        'outline',
        'needs: [core/machine/machine]\n',
        'publishes:\n    calls: [machines.pull, call.trace, images.pull]\n',
    ),
    'core/machine/setting/brick.yaml': brick(
        'setting',
        'living',
        'needs: [core/kernel/call, core/machine/machine, core/machine/image]\n',
        'publishes:\n    calls: [images.set, machine.pin, setting.reset]\n',
    ),
};
