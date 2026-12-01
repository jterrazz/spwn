import { test } from '@jterrazz/test/config';
import { defineConfig } from '@jterrazz/typescript/config';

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
                    include: [
                        'specs/stories/**/*.spec.yaml',
                        '../../extensions/*/specs/stories/**/*.spec.yaml',
                    ],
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
            ignoreBinaries: {
                go: 'the specification builds the Go binary it drives; the toolchain is a machine requirement, never an npm dependency',
            },
        },
        roots: {
            application:
                'the run of a command, in Go: what the command line needs from outside, and how it asks',
            infrastructure:
                'the adapters of the command line, in Go: the engine, the terminal and `--json`',
            presentation: 'what the command line draws, in Go: the generic UI and the presenters',
        },
    },
});
