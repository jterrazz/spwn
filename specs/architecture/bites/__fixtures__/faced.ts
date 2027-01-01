import { brick, coreExports, face, manifest, member, zone } from '../../__fixtures__/sound.ts';
import type { Fixture } from '../../__setup__/bites.ts';

const outlined = 'inside an outline, which holds its README and its declaration alone';

const ownsDisplay =
    'a display imports its own files, the generated types of its contract, the API (packages/core/extension/display.ts) and ui';

const holdsNoRule =
    'a face holds no rule; it imports a display, the API, ui, its own files, and what the runtime gives it to ask with';

const reader = "import { readDraft } from '@spwn/core/kernel/schema/draft';\n";

const draftApi = {
    'packages/core/package.json': member('@spwn/core', { exports: {
        ...coreExports,
        './kernel/schema/draft': './kernel/schema/draft.ts',
        './kernel/schema/tree': './kernel/schema/tree.ts',
    }}),
    'packages/core/kernel/schema/draft.ts': 'export const readDraft = 0;\n',
    'packages/core/kernel/schema/tree.ts': 'export const tree = 0;\n',
};

const window = 'apps/desktop/src/window.ts';

const windowSays = "import { mark } from '@spwn/core/extension/display';\n";

// value: crossings of D-02.
export const fixturesD02: readonly Fixture[] = [
    {
        rule: 'D-02',
        breaks: 'code in a brick declared empty',
        patch: { 'packages/primitives/quality/contract/run.ts': 'export const run = 0;\n' },
        says: [`packages/primitives/quality/contract/run.ts: ${outlined}`],
    },
    {
        rule: 'D-02',
        breaks: 'a brick declared living with no code',
        patch: { 'packages/primitives/quality/brick.yaml': brick('quality', 'living') },
        says: ['packages/primitives/quality: declared living, and holds no code'],
    },
    {
        rule: 'D-02',
        breaks: 'an outline of an extension that holds a layer',
        patch: {
            'packages/extensions/machines/awake/extension.yaml': manifest('awake').replace('status: living', 'status: outline'),
            'packages/extensions/machines/awake/README.md': '# awake\n',
            'packages/extensions/machines/awake/internal/domain/guard.ts': 'export const guard = 0;\n',
        },
        says: [`packages/extensions/machines/awake/internal/domain/guard.ts: ${outlined}`],
    },
    {
        rule: 'D-02',
        breaks: 'a face declared living with no code',
        patch: {
            'apps/cli/spwn.bin.ts': null,
            'apps/cli/infrastructure/outbound/engine/engine.ts': null,
        },
        says: ['apps/cli: declared living, and holds no code'],
    },
    {
        rule: 'D-02',
        breaks: 'Rust in a brick declared empty',
        patch: { 'packages/primitives/quality/main.rs': 'fn main() {}\n' },
        says: [`packages/primitives/quality/main.rs: ${outlined}`],
    },
    {
        rule: 'D-02',
        breaks: 'a face declared an outline that holds code',
        patch: { 'apps/engine/face.yaml': face('engine', 'outline') },
        says: [
            `apps/engine/engine.bin.ts: ${outlined}`,
            `apps/engine/infrastructure/inbound/socket.ts: ${outlined}`,
            `apps/engine/package.json: ${outlined}`,
        ],
    },
    {
        rule: 'D-02',
        breaks: 'a zone declared an outline that holds code',
        patch: {
            'packages/ui/zone.yaml': zone('packages/ui', 'status: outline\n'),
            'packages/ui/README.md': '# ui\n',
            'packages/ui/components/README.md': null,
            'packages/ui/components/brick.yaml': null,
            'packages/ui/components/package/src/tone.ts': null,
            'packages/ui/tone.ts': 'export const tone = 0;\n',
        },
        says: [`packages/ui/tone.ts: ${outlined}`],
    },
];

// value: an outline extension that keeps its README, its manifest and the file of its API, which D-02 leaves be.
export const outlinedExtension: Readonly<Record<string, string>> = {
    'packages/extensions/machines/awake/extension.yaml': manifest('awake').replace('status: living', 'status: outline'),
    'packages/extensions/machines/awake/README.md': '# awake\n',
    'packages/extensions/machines/awake/extension.ts': 'export const awake = 0;\n',
};

// value: crossings of D-04.
export const fixturesD04: readonly Fixture[] = [
    {
        rule: 'D-04',
        breaks: 'a display that calls the engine',
        patch: {
            'packages/extensions/machines/accounts/display/signins.ts':
                "import { mark } from '@spwn/core/extension/display';\nimport type { SignIns } from './contract.ts';\nawait fetch('/accounts');\n",
        },
        says: [
            'packages/extensions/machines/accounts/display/signins.ts: says fetch: a display never fetches; it draws the document it is given, and a face does the asking',
        ],
    },
    {
        rule: 'D-04',
        breaks: 'a display that imports a face',
        patch: {
            'packages/primitives/library/display/thread.ts':
                "import { displays } from '../../../../apps/desktop/src/displays.generated.ts';\n",
        },
        says: [
            `packages/primitives/library/display/thread.ts: imports apps/desktop/src/displays.generated.ts: ${ownsDisplay}`,
        ],
    },
    {
        rule: 'D-04',
        breaks: 'a display that imports a library',
        patch: {
            'packages/extensions/machines/accounts/display/signins.ts':
                "import { mark } from '@spwn/core/extension/display';\nimport { z } from 'zod';\n",
        },
        says: [`packages/extensions/machines/accounts/display/signins.ts: imports zod: ${ownsDisplay}`],
    },
];

// value: crossings of D-05.
export const fixturesD05: readonly Fixture[] = [
    {
        rule: 'D-05',
        breaks: 'a page reaching the draft reader directly',
        patch: { ...draftApi, 'apps/desktop/src/infrastructure/inbound/window/form.ts': reader },
        says: [`apps/desktop/src/infrastructure/inbound/window/form.ts: imports packages/core/kernel/schema/draft.ts: ${holdsNoRule}`],
    },
    {
        rule: 'D-05',
        breaks: 'the composition of documents reaching the scanner behind the draft reader',
        patch: { ...draftApi, 'apps/desktop/src/composition/documents.ts': "import { tree } from '@spwn/core/kernel/schema/tree';\n" },
        says: [`apps/desktop/src/composition/documents.ts: imports packages/core/kernel/schema/tree.ts: ${holdsNoRule}`],
    },
    {
        rule: 'D-05',
        breaks: 'the window that imports a domain',
        patch: {
            [window]: `${windowSays}import { rule } from '../../../packages/primitives/trace/package/src/internal/domain/rule.ts';\n`,
        },
        says: [
            `${window}: imports packages/primitives/trace/package/src/internal/domain/rule.ts: ${holdsNoRule}`,
        ],
    },
    {
        rule: 'D-05',
        breaks: 'a fourth face of the program',
        patch: {
            'apps/program.yaml':
                "program: spwn\npurpose: 'It is apps.'\nstatus: living\nlanguage: typescript\nfaces: [cli, desktop, engine, menubar]\nneeds: [packages/core/kernel/command, packages/core/engine/engine, packages/core/machine/machine, packages/primitives/library]\nimports: [packages/core/kernel, packages/core/extension, packages/core/engine, packages/core/machine, packages/primitives, packages/extensions, packages/ui, store]\n",
            'apps/menubar/README.md': '# menubar\n',
            'apps/menubar/face.yaml': face('menubar', 'outline'),
        },
        says: [
            'apps/menubar: a program has three faces, cli, engine, desktop: the window, the Guide and the menu bar are parts of the desktop',
        ],
    },
    {
        rule: 'D-05',
        breaks: 'a face that holds a domain',
        patch: { 'apps/desktop/src/domain/rule.ts': 'export const rule = 1;\n' },
        says: [
            "apps/desktop/src/domain/rule.ts: a face holds no rule, so it holds no `domain/`: every rule is the core's",
        ],
    },
    {
        rule: 'D-05',
        breaks: 'the window that imports a library',
        patch: { [window]: `${windowSays}import { z } from 'zod';\n` },
        says: [`${window}: imports zod: ${holdsNoRule}`],
    },
    {
        rule: 'D-05',
        breaks: 'the application of the desktop that imports the shell',
        patch: {
            'apps/desktop/src/application/navigation/route.ts':
                "import { invoke } from '@tauri-apps/api/core';\n",
        },
        says: [
            'apps/desktop/src/application/navigation/route.ts: imports @tauri-apps/api/core: the API of the shell is imported by `infrastructure/` and the composition alone; the application of a face knows no shell',
        ],
    },
    {
        rule: 'D-05',
        breaks: 'the application of the desktop that imports the renderer',
        patch: { 'apps/desktop/src/application/page/state.ts': "import { useState } from 'react';\n" },
        says: [
            'apps/desktop/src/application/page/state.ts: imports react: a page is drawn in `infrastructure/inbound` alone; the application of a face draws nothing, and what reaches out draws nothing',
        ],
    },
    {
        rule: 'D-05',
        breaks: 'an adapter that reaches out and draws',
        patch: {
            'apps/desktop/src/infrastructure/outbound/shell/macos.ts':
                "import { createRoot } from 'react-dom/client';\n",
        },
        says: [
            'apps/desktop/src/infrastructure/outbound/shell/macos.ts: imports react-dom/client: a page is drawn in `infrastructure/inbound` alone; the application of a face draws nothing, and what reaches out draws nothing',
        ],
    },
    {
        rule: 'D-05',
        breaks: 'a test library outside a test',
        patch: { [window]: `${windowSays}import { render } from '@jterrazz/test';\n` },
        says: [`${window}: imports @jterrazz/test: ${holdsNoRule}`],
    },
    {
        rule: 'D-05',
        breaks: 'the window that imports a module of the runtime',
        patch: { [window]: `${windowSays}import { readFileSync } from 'fs';\n` },
        says: [`${window}: imports fs: ${holdsNoRule}`],
    },
    {
        rule: 'D-05',
        breaks: 'the window that imports a file of no brick named like a display',
        patch: {
            [window]: `${windowSays}import { thread } from '../../../_display/thread.ts';\n`,
            '_display/thread.ts': 'export const thread = 0;\n',
        },
        says: [`${window}: imports _display/thread.ts: ${holdsNoRule}`],
    },
];

// value: a desktop whose window imports a display and asks the runtime by `node:`, and whose composition imports the
// shell, which D-05 leaves be.
export const thinFace: Readonly<Record<string, string>> = {
    [window]: `${windowSays}import { thread } from '../../../packages/primitives/library/display/thread.ts';\nimport { join } from 'node:path';\n`,
    'packages/primitives/library/display/thread.ts': 'export const thread = 0;\n',
    'apps/desktop/src/composition/shell.ts': "import { invoke } from '@tauri-apps/api/core';\n",
};

// value: the one pure reader at the edge where both the native window and the browser proof are assembled.
export const offlineEditor = { ...draftApi, 'apps/desktop/src/composition/documents.ts': reader };
