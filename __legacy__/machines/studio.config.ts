import { test } from '@jterrazz/test/config';
import { defineConfig } from '@jterrazz/typescript/config';

export default defineConfig({
    presets: [test()],
    typescript: {
        knip: {
            ignoreDependencies: {
                turbo: 'the task runner `make lint` and `make test` invoke through `npx`; no source file imports it',
            },
        },
        oxfmt: {
            ignore: {
                'catalog/projects/**':
                    "the example projects `station project create --from` copies as they are into the owner's folder: their YAML comments and Markdown are what the owner reads, kept as authored",
                'TODO.md': 'copied verbatim from the design',
                'apps/menubar/stories/STORIES.md':
                    'copied verbatim from the design hand-off (v4), its captures left in the design folder',
                'apps/menubar/stories/INDEX.md':
                    'written by `StoryCoverageTests` from the story files, byte for byte what its drift test compares',
                'apps/menubar/stories/pages/**':
                    'written by `make generate` from the story worlds, byte for byte what the story pages drift test compares',
                'specs/usecases/worlds/stories.json':
                    "written by `make generate` from the stories' scene, byte for byte what the play world drift test compares",
                'apps/engine/remote/api/calls.json':
                    'written by `make generate` from the call registry, byte for byte what the calls-json-fresh test compares',
                'packages/api/index.d.ts':
                    "written by `make generate` from the calls' schemas, byte for byte what the packages-api drift test compares",
                'packages/api/words.json':
                    "written by `make generate` from the closed enums' words, byte for byte what the packages-api drift test compares",
                'packages/api/confirms.json':
                    "written by `make generate` from the calls' confirmations, byte for byte what the packages-api drift test compares",
                'packages/api/confirms.d.ts':
                    'written by `make generate` beside confirms.json, byte for byte what the packages-api drift test compares',
                'packages/api/install.json':
                    "written by `make generate` from the catalog's install folder and the engine's record, byte for byte what the packages-api drift test compares",
                'packages/api/install.d.ts':
                    'written by `make generate` beside install.json, byte for byte what the packages-api drift test compares',
                'packages/api/revision.json':
                    'written by `make generate` from the wire it pins, byte for byte what the packages-api drift test compares',
                'packages/api/views.json':
                    'written by `make generate` from the views a window asks, byte for byte what the packages-api drift test compares',
                'packages/api/views.d.ts':
                    'written by `make generate` beside views.json, byte for byte what the packages-api drift test compares',
                'packages/api/words.d.ts':
                    'written by `make generate` beside words.json, byte for byte what the packages-api drift test compares',
                'packages/api/schemas/**':
                    "written by `make generate` from the catalog's and the calls' Go types, byte for byte what the catalog schema and the packages-api drift tests compare",
            },
        },
        roots: {
            catalog:
                'the built-in packages and machines the engine embeds through the catalog module',
        },
    },
});
