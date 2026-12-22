import { test } from '@jterrazz/test/config';
import { defineConfig } from '@jterrazz/typescript/config';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { EVERY_STORY, ROOT } from './specs/__setup__/built.ts';

// invariant: the stories run on the TypeScript program, each story file `specs/port/stories-passing.txt` lists, so a
// story the port does not tell yet is owed by that list and never run red; `make port-stories` runs every story to
// write the list again.
// invariant: a Linux fleet omits This Mac and its live checks. A Linux story must never ask a Mac about itself.
const linux = process.platform === 'linux';
const story = linux ? '*.spec.yaml' : '!(*-linux).spec.yaml';
const stories = existsSync(EVERY_STORY)
    ? [`specs/stories/**/${story}`, `../../extensions/*/specs/stories/**/${story}`]
    : readFileSync(resolve(ROOT, 'specs/port/stories-passing.txt'), 'utf8')
          .split('\n')
          .filter((line) => line !== '' && (linux || !line.endsWith('-linux.spec.yaml')))
          .map((path) => `../../${path}`);

export default defineConfig({
    kind: 'cli',
    platform: 'bun',
    presets: [test()],
    test: {
        projects: {
            cli: {
                reason: 'the stories live under specs/stories/, and an extension tells its own under its own specs/stories/, where the rule that counts them reads every face and extension; the program they run is built once a run, by a global setup, so no two story files build it at once',
                setup: ['./specs/__setup__/stories.global-setup.ts'],
                literate: {
                    include: stories,
                    runner: './specs/stories/cli.specification.ts',
                },
            },
        },
    },
    typescript: {
        commands: {
            'spwn.bin.ts': 'the command line, built into its own program by bun build --compile',
        },
        knip: {
            entry: {
                'specs/stories/cli.specification.ts':
                    'the runner the literate project binds every story to, loaded by the plugin and imported by no module',
                'specs/__setup__/stories.global-setup.ts':
                    'the global setup the cli project declares, which builds the program once a run; vitest loads it and no module imports it',
            },
        },
        roots: {
            application:
                'the run of a command: what the command line needs from outside, and how it asks',
            infrastructure:
                'the adapters of the command line: the engine, the terminal and `--json`',
            presentation: 'what the command line draws: the generic UI and the presenters',
        },
    },
});
