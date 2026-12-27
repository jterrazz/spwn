import { docs } from '@jterrazz/documentation/config';
import { test } from '@jterrazz/test/config';
import { defineConfig } from '@jterrazz/typescript/config';

// value: a name, but one of the words the toolchain refuses because they name no subject.
const SUBJECT =
    'regex:!(_?(base|common|helpers|lib|misc|stuff|tools|utils|constants|helper|interfaces|type|types|util))';

export default defineConfig({
    docs: { public: true },
    presets: [docs(), test()],
    typescript: {
        knip: {
            ignore: {
                '__drafts__/**':
                    'what the beta leaves out and keeps to migrate later: nothing of the target imports it, so every file of it reads as unused',
            },
        },
        names: [
            {
                fix: 'name it for the subject it holds, as `tree.ts` or `fields.ts`',
                ignore: ['**/__fixtures__', '__drafts__'],
                ls: {
                    '**': {
                        '.dir': SUBJECT,
                        '.ts': SUBJECT,
                        '.tsx': SUBJECT,
                    },
                },
                name: 'named-for-its-subject',
                read: 'docs/guides/develop.md#names',
                why: 'the pass of the toolchain sweeps `packages/`, `specs/` and `src/` alone, so a grab-bag name of the other folders was read by nothing',
            },
        ],
        roots: {
            __drafts__: {
                reason: 'what the beta leaves out and keeps to migrate later, the Agent and OS spaces: reading, not a module, so it is not expected to build, and no pass reads or rewrites it',
                verbatim: true,
            },
            app: 'the one program: its three faces, its list of extensions and the proofs of its assembly',
            native: 'the one native code the engine loads, `packages/native/door`: a Rust library of the calls of the system Bun has no stable way to make, built into an addon the system brick alone imports',
            scripts:
                'what is shipped beside the program and is no part of it: the script that installs it, read before it is run',
            ui: 'the theme and the generic components every surface is drawn with',
        },
    },
});
