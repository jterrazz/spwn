import { test } from '@jterrazz/test/config';
import { defineConfig } from '@jterrazz/typescript/config';

export default defineConfig({
    presets: [test()],
    typescript: {
        oxfmt: {
            ignore: {
                'packages/**/__tests__/__fixtures__/**':
                    'the input trees of the Go tests and expected outputs, compared byte for byte with what the product writes: a fixture reformatted or re-commented would no longer be the one the product reads or emits',
                'catalog/**':
                    'the built-in `spwn:*` catalog, embedded into the binary and copied verbatim into the project of a user: its YAML comments and Markdown are the documentation that user reads, kept as authored',
                'specs/cli/**/*.spec.yaml':
                    'the streams of a document are byte-exact, and the document formatter writes the blank first line of a `|+` stream (the help of cobra opens with one) as its indentation, which oxfmt strips as trailing whitespace: the two would rewrite each other forever',
            },
        },
        knip: {
            entry: {
                'catalog/x/tools/x/index.js':
                    'the X tool the gate runs by the path its tool.yaml names',
                'apps/spwn/screens/*.ts':
                    'the screens of the program, each the host of one display of a brick: the skeleton has no shell that imports them yet',
            },
            ignore: {
                'primitives/*/display/contract.ts':
                    'the documents of a brick written for its display by `make skeleton-generate`, every one of them whether a component draws it yet or not',
                'machines/**':
                    "station's tree, whose npm workspace knip cannot see from the root (pnpm's globs do not reach it): its configs, declarations and imports of its own packages read as unused or unlisted here, and its own `make check` runs knip over it with the right workspace",
            },
            ignoreBinaries: {
                pgrep: 'a system binary of macOS and Linux, never a package',
            },
            ignoreDependencies: {
                turbo: 'the Makefile runs it as `pnpm exec turbo`; no source imports it',
            },
        },
        roots: {
            __legacy__:
                "the folder today's trees are placed in at the quiet window; until then its README, the migration map and the script of the move: code waiting to migrate into a brick or to die",
            core: 'the skeleton of the target architecture: the vocabulary every contract speaks and the machinery that derives a program from it, in the root Go module `spwn.sh`',
            primitives:
                'the skeleton of the target architecture: the bricks that stand alone, each declared by its `brick.yaml`, a README alone until it goes live',
            spaces: 'the skeleton of the target architecture: the Machine, Agent and OS spaces, each brick declared by its `brick.yaml`, a README alone until it goes live',
            store: 'the skeleton of the target architecture: the shelf of everything installable by name, one folder and one `entry.yaml` per entry, data only',
            ui: 'the skeleton of the target architecture: the theme and the generic components every surface is drawn with',
            catalog:
                'the built-in `spwn:*` catalog the binary embeds: worlds, agents, skills and tools a user installs by name',
            machines: {
                reason: 'station, imported with its history: a repository of its own with its own toolchain, gates and `make check`, run from inside it (`make machines-check`), so no root pass reads or rewrites it',
                verbatim: true,
            },
            docker: 'the build context of the test image: `make test-image` builds spwn-test:latest, the mock Claude and Codex runtimes baked in, from docker/spwn-test',
            scripts:
                'the installer `make install-binary` runs, the manual-pass harness, and the signing and notarization steps of the Publish workflow',
        },
    },
});
