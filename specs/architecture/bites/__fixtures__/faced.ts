import { brick, face, manifest, osZone, zone } from '../../__fixtures__/sound.ts';
import type { Fixture } from '../../__setup__/bites.ts';

const outlined = 'inside an outline, which holds its README and its declaration alone';

const ownsDisplay =
    'a display imports its own files, the generated types of its contract, the API (core/extension/display.ts) and ui';

const holdsNoRule =
    'a face holds no rule; it imports a display, the API, ui, its own files, and what the runtime gives it to ask with';

const window = 'app/desktop/src/window.ts';

const windowSays = "import { mark } from '@spwn/core/extension/display';\n";

// value: the oracle's fixtures of D-02 (`d02_emptiness_test.go`), under their names, a file of Go one of TypeScript, then
// the port's own; the oracle's outline units (`unit.yaml`) have no twin, since the port's tree knows no unit.
export const fixturesD02: readonly Fixture[] = [
    {
        rule: 'D-02',
        breaks: 'code in a brick declared empty',
        patch: { 'primitives/flow/contract/run.ts': 'export const run = 0;\n' },
        says: [`primitives/flow/contract/run.ts: ${outlined}`],
    },
    {
        rule: 'D-02',
        breaks: 'a brick declared living with no code',
        patch: { 'primitives/flow/brick.yaml': brick('flow', 'living') },
        says: ['primitives/flow: declared living, and holds no code'],
    },
    {
        rule: 'D-02',
        breaks: 'an outline of an extension that holds a layer',
        patch: {
            'extensions/awake/extension.yaml': manifest('awake').replace('status: living', 'status: outline'),
            'extensions/awake/README.md': '# awake\n',
            'extensions/awake/internal/domain/guard.ts': 'export const guard = 0;\n',
        },
        says: [`extensions/awake/internal/domain/guard.ts: ${outlined}`],
    },
    {
        rule: 'D-02',
        breaks: 'a face declared living with no code',
        patch: {
            'app/cli/spwn.bin.ts': null,
            'app/cli/infrastructure/outbound/engine/engine.ts': null,
        },
        says: ['app/cli: declared living, and holds no code'],
    },
    {
        rule: 'D-02',
        breaks: 'Rust in a brick declared empty',
        patch: { 'primitives/flow/main.rs': 'fn main() {}\n' },
        says: [`primitives/flow/main.rs: ${outlined}`],
    },
    {
        rule: 'D-02',
        breaks: 'a face declared an outline that holds code',
        patch: { 'app/engine/face.yaml': face('engine', 'outline') },
        says: [
            `app/engine/engine.bin.ts: ${outlined}`,
            `app/engine/infrastructure/inbound/socket.ts: ${outlined}`,
            `app/engine/package.json: ${outlined}`,
        ],
    },
    {
        rule: 'D-02',
        breaks: 'a zone declared an outline that holds code',
        patch: {
            'core/os/zone.yaml': zone('core/os', osZone, 'status: outline\n'),
            'core/os/README.md': '# os\n',
            'core/os/project/README.md': null,
            'core/os/project/brick.yaml': null,
            'core/os/flow.ts': 'export const flow = 0;\n',
        },
        says: [`core/os/flow.ts: ${outlined}`],
    },
];

// value: an outline extension that keeps its README, its manifest and the file of its API, which D-02 leaves be.
export const outlinedExtension: Readonly<Record<string, string>> = {
    'extensions/awake/extension.yaml': manifest('awake').replace('status: living', 'status: outline'),
    'extensions/awake/README.md': '# awake\n',
    'extensions/awake/extension.ts': 'export const awake = 0;\n',
};

// value: the oracle's fixtures of D-04 (`d04_displays_test.go`), under their names.
export const fixturesD04: readonly Fixture[] = [
    {
        rule: 'D-04',
        breaks: 'a display that calls the engine',
        patch: {
            'extensions/accounts/display/signins.ts':
                "import { mark } from '@spwn/core/extension/display';\nimport type { SignIns } from './contract.ts';\nawait fetch('/accounts');\n",
        },
        says: [
            'extensions/accounts/display/signins.ts: says fetch: a display never fetches; it draws the document it is given, and a face does the asking',
        ],
    },
    {
        rule: 'D-04',
        breaks: 'a display that imports a face',
        patch: {
            'primitives/board/display/thread.ts':
                "import { displays } from '../../../app/desktop/src/displays.generated.ts';\n",
        },
        says: [
            `primitives/board/display/thread.ts: imports app/desktop/src/displays.generated.ts: ${ownsDisplay}`,
        ],
    },
    {
        rule: 'D-04',
        breaks: 'a display that imports a library',
        patch: {
            'extensions/accounts/display/signins.ts':
                "import { mark } from '@spwn/core/extension/display';\nimport { z } from 'zod';\n",
        },
        says: [`extensions/accounts/display/signins.ts: imports zod: ${ownsDisplay}`],
    },
];

// value: the oracle's fixtures of D-05 (`d05_faces_test.go`), under their names.
export const fixturesD05: readonly Fixture[] = [
    {
        rule: 'D-05',
        breaks: 'the window that imports a domain',
        patch: {
            [window]: `${windowSays}import { rule } from '../../../primitives/spec/package/src/internal/domain/rule.ts';\n`,
        },
        says: [
            `${window}: imports primitives/spec/package/src/internal/domain/rule.ts: ${holdsNoRule}`,
        ],
    },
    {
        rule: 'D-05',
        breaks: 'a fourth face of the program',
        patch: {
            'app/program.yaml':
                "program: spwn\npurpose: 'It is app.'\nstatus: living\nlanguage: typescript\nfaces: [cli, desktop, engine, menubar]\nneeds: [core/kernel/command, core/engine/engine, core/machine/machine, primitives/board]\nimports: [core/kernel, core/extension, core/engine, core/machine, core/agent, primitives, extensions, ui, store]\n",
            'app/menubar/README.md': '# menubar\n',
            'app/menubar/face.yaml': face('menubar', 'outline'),
        },
        says: [
            'app/menubar: a program has three faces, cli, engine, desktop: the window, the Guide and the menu bar are parts of the desktop',
        ],
    },
    {
        rule: 'D-05',
        breaks: 'a face that holds a domain',
        patch: { 'app/desktop/src/domain/rule.ts': 'export const rule = 1;\n' },
        says: [
            "app/desktop/src/domain/rule.ts: a face holds no rule, so it holds no `domain/`: every rule is the core's",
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
            'app/desktop/src/application/navigation/route.ts':
                "import { invoke } from '@tauri-apps/api/core';\n",
        },
        says: [
            'app/desktop/src/application/navigation/route.ts: imports @tauri-apps/api/core: the API of the shell is imported by `infrastructure/` and the composition alone; the application of a face knows no shell',
        ],
    },
    {
        rule: 'D-05',
        breaks: 'the application of the desktop that imports the renderer',
        patch: { 'app/desktop/src/application/page/state.ts': "import { useState } from 'react';\n" },
        says: [
            'app/desktop/src/application/page/state.ts: imports react: a page is drawn in `infrastructure/inbound` alone; the application of a face draws nothing, and what reaches out draws nothing',
        ],
    },
    {
        rule: 'D-05',
        breaks: 'an adapter that reaches out and draws',
        patch: {
            'app/desktop/src/infrastructure/outbound/shell/macos.ts':
                "import { createRoot } from 'react-dom/client';\n",
        },
        says: [
            'app/desktop/src/infrastructure/outbound/shell/macos.ts: imports react-dom/client: a page is drawn in `infrastructure/inbound` alone; the application of a face draws nothing, and what reaches out draws nothing',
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
    [window]: `${windowSays}import { thread } from '../../../primitives/board/display/thread.ts';\nimport { join } from 'node:path';\n`,
    'primitives/board/display/thread.ts': 'export const thread = 0;\n',
    'app/desktop/src/composition/shell.ts': "import { invoke } from '@tauri-apps/api/core';\n",
};
