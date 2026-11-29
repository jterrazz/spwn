import { test } from '@jterrazz/test/config';
import { defineConfig } from '@jterrazz/typescript/config';

export default defineConfig({
    presets: [test()],
    typescript: {
        knip: {
            ignore: {
                '__legacy__/**':
                    'the code the target replaces, placed and not migrated: nothing of the target imports it, so every file of it reads as unused',
                '**/display/contract.ts':
                    'the documents of a unit written for its display by `make skeleton-generate`, every one of them whether a display draws it yet or not',
            },
        },
        roots: {
            __legacy__: {
                reason: 'the code the target replaces, placed and not migrated: it is not expected to build, and no pass reads or rewrites it',
                verbatim: true,
            },
            app: 'the one program: its three faces, its list of extensions and the proofs of its assembly, in the root Go module `spwn.sh`',
            core: 'what the product is with nothing added: the kernel, the API of extensions, the plugin API, the Machine core and the Agent core, in the root Go module `spwn.sh`',
            extensions:
                'everything the product can lose, each a folder that gives the core one value through the API',
            primitives:
                'the bricks that stand alone, each declared by its `brick.yaml`, a README alone until it goes live',
            scripts:
                'what is shipped beside the program and is no part of it: the script that installs it, read before it is run',
            store: 'the built-in source of everything installable by name, one folder and one `entry.yaml` per entry, a plugin a manifest of the plugin API',
            ui: 'the theme and the generic components every surface is drawn with',
        },
    },
});
