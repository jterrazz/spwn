import type { Fixture } from '../../__setup__/bites.ts';

const said = (file: string, imported: string): string =>
    `${file}: imports ${imported}: product code never imports test code; what is under a \`specs\` folder or is a test is imported by a proof alone`;

// value: crossings of F-01, and a test file and a type
// imported by product code.
export const fixturesF01: readonly Fixture[] = [
    {
        rule: 'F-01',
        breaks: 'an adapter that imports the suite of its contract outside its test',
        patch: {
            'packages/primitives/library/specs/contract/suite.ts': 'export const suite = 1;\n',
            'packages/primitives/library/internal/infrastructure/files/suited.ts':
                "import { suite } from '../../../specs/contract/suite.ts';\nexport const used = suite;\n",
        },
        says: [
            said('packages/primitives/library/internal/infrastructure/files/suited.ts', 'packages/primitives/library/specs/contract/suite.ts'),
        ],
    },
    {
        rule: 'F-01',
        breaks: 'a composition root that links a stand-in of a neighbour',
        patch: {
            'packages/core/kernel/call/specs/stand-in/call.ts': 'export const standIn = 1;\n',
            'packages/primitives/library/internal/infrastructure/files/linked.ts':
                "import { standIn } from '../../../../../core/kernel/call/specs/stand-in/call.ts';\nexport const used = standIn;\n",
        },
        says: [
            said('packages/primitives/library/internal/infrastructure/files/linked.ts', 'packages/core/kernel/call/specs/stand-in/call.ts'),
        ],
    },
    {
        rule: 'F-01',
        breaks: 'product code importing a test file',
        patch: {
            'packages/primitives/library/internal/domain/__tests__/shared.test.ts': 'export const shared = 1;\n',
            'packages/primitives/library/internal/domain/tested.ts':
                "import { shared } from './__tests__/shared.test.ts';\nexport const used = shared;\n",
        },
        says: [
            said('packages/primitives/library/internal/domain/tested.ts', 'packages/primitives/library/internal/domain/__tests__/shared.test.ts'),
        ],
    },
    {
        rule: 'F-01',
        breaks: 'product code importing a type of a test kit',
        patch: {
            'packages/primitives/library/specs/fake/shape.ts': 'export type Shape = { readonly side: number };\n',
            'packages/primitives/library/internal/domain/shaped.ts':
                "import type { Shape } from '../../specs/fake/shape.ts';\nexport const side = (shape: Shape): number => shape.side;\n",
        },
        says: [said('packages/primitives/library/internal/domain/shaped.ts', 'packages/primitives/library/specs/fake/shape.ts')],
    },
];
