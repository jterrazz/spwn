import { test } from '@jterrazz/test/config';
import { defineConfig } from '@jterrazz/typescript/config';

export default defineConfig({
    presets: [test()],
    typescript: {
        knip: {
            ignore: {
                '__drafts__/**':
                    'what the beta leaves out and keeps to migrate later: nothing of the target imports it, so every file of it reads as unused',
                '__legacy__/**':
                    'the code the target replaces, placed and not migrated: nothing of the target imports it, so every file of it reads as unused',
                '**/display/contract.ts':
                    'the documents of a unit written for its display by `make skeleton-generate`, every one of them whether a display draws it yet or not',
            },
        },
        roots: {
            __drafts__: {
                reason: 'what the beta leaves out and keeps to migrate later, the Agent and OS spaces: reading, not a module, so it is not expected to build, and no pass reads or rewrites it',
                verbatim: true,
            },
            __legacy__: {
                reason: 'the code the target replaces, placed and not migrated: it is not expected to build, and no pass reads or rewrites it',
                verbatim: true,
            },
            app: 'the one program: its three faces, its list of extensions and the proofs of its assembly, in the root Go module `spwn.sh`',
            native: 'the one native code the engine loads, `native/door`: a Rust library of the calls of the system Bun has no stable way to make, built into an addon the system brick alone imports',
            primitives:
                'the bricks that stand alone, each needing the kernel and no other brick: journal, library and quality, declared and not ported yet, so the folder holds no TypeScript and is no member of the workspace until T3-PRIM',
            scripts:
                'what is shipped beside the program and is no part of it: the script that installs it, read before it is run',
            store: 'the built-in source of everything installable by name, one folder and one `entry.yaml` per entry, a plugin a manifest of the plugin API',
            ui: 'the theme and the generic components every surface is drawn with',
        },
    },
});
