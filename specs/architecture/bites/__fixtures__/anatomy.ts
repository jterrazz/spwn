import type { Fixture } from '../../__setup__/bites.ts';

const undeclared = 'neither a brick nor a name its zone declares';

export const fixturesV01: readonly Fixture[] = [
    {
        rule: 'V-01',
        breaks: 'a name the anatomy does not know',
        patch: { 'primitives/board/helpers/x.ts': 'export const x = 0;\n' },
        says: ['primitives/board/helpers: not a name of the anatomy'],
    },
    {
        rule: 'V-01',
        breaks: 'a folder of internal that is no layer',
        patch: { 'primitives/board/internal/utils/x.ts': 'export const x = 0;\n' },
        says: ['primitives/board/internal/utils: not a layer'],
    },
    {
        rule: 'V-01',
        breaks: 'a folder of a zone that is no brick',
        patch: { 'primitives/notes/x.md': 'soon\n' },
        says: [`primitives/notes: ${undeclared}`],
    },
    {
        rule: 'V-01',
        breaks: 'a folder of core that is no zone',
        patch: { 'core/shared/x.ts': 'export const x = 0;\n' },
        says: ['core/shared: sits among zones and is not one'],
    },
    {
        rule: 'V-01',
        breaks: 'a folder of the API it does not declare',
        patch: { 'core/extension/plugins/x.ts': 'export const x = 0;\n' },
        says: [`core/extension/plugins: ${undeclared}`],
    },
    {
        rule: 'V-01',
        breaks: 'a folder an extension may not hold',
        patch: { 'extensions/storage/composition/x.ts': 'export const x = 0;\n' },
        says: ['extensions/storage/composition: not a name of the anatomy'],
    },
    {
        rule: 'V-01',
        breaks: 'a second list in a program',
        patch: { 'app/composition/more.ts': 'export const more = 0;\n' },
        says: ['app/composition: not a name of the anatomy'],
    },
    {
        rule: 'V-01',
        breaks: 'a second file beside the one that composes the core',
        patch: { 'core/spaces.ts': 'export const spaces = 0;\n' },
        says: ['core/spaces.ts: sits among zones and is not one'],
    },
    {
        rule: 'V-01',
        breaks: 'a fourth file of a workspace at the root of a member',
        patch: { 'extensions/bunfig.toml': '\n' },
        says: [`extensions/bunfig.toml: ${undeclared}`],
    },
    {
        rule: 'V-01',
        breaks: 'a file of a workspace at the root of a zone of core',
        patch: { 'core/kernel/package.json': '{}\n' },
        says: [`core/kernel/package.json: ${undeclared}`],
    },
    {
        rule: 'V-01',
        breaks: 'a file of a workspace in a brick',
        patch: { 'primitives/board/tsconfig.json': '{}\n' },
        says: ['primitives/board/tsconfig.json: not a name of the anatomy'],
    },
    {
        rule: 'V-01',
        breaks: 'a second file of TypeScript beside the composition of a brick',
        patch: { 'primitives/board/wiring.ts': 'export const wiring = 0;\n' },
        says: ['primitives/board/wiring.ts: not a name of the anatomy'],
    },
    {
        rule: 'V-01',
        breaks: 'a brick of the kernel that holds a folder',
        patch: { 'core/kernel/call/internal/x.ts': 'export const x = 0;\n' },
        says: ['core/kernel/call/internal: not a name of the anatomy'],
    },
    {
        rule: 'V-01',
        breaks: 'a file of the infrastructure outside any adapter',
        patch: { 'primitives/board/internal/infrastructure/files.ts': 'export const files = 0;\n' },
        says: ['primitives/board/internal/infrastructure/files.ts: an adapter is a folder of the infrastructure layer'],
    },
];
