import { defineConfig } from '@jterrazz/typescript/config';

export default defineConfig({
    kind: 'cli',
    platform: 'bun',
    typescript: {
        knip: {
            entry: {
                'app/cli/main.ts':
                    'the command line, built into its own program by `bun build --compile`',
                'app/engine/main.ts':
                    'the engine, built into its own program by `bun build --compile`',
                'measure/cold.ts': 'a measure, built into its own program by measure.sh',
                'measure/hello.ts': 'a measure, built into its own program by measure.sh',
                'measure/load.ts': 'a measure, built into its own program by measure.sh',
            },
        },
        roots: {
            app: 'the faces of the program, as the tree this trial mirrors names them',
            core: 'the kernel, the engine and the spaces, as the tree this trial mirrors names them',
            extensions:
                'the features, each written against the one API, as the tree this trial mirrors names them',
            measure: 'the measures of the trial, run on a bench and never by a gate',
        },
    },
});
