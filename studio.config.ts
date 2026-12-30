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
        names: [
            {
                fix: 'name it for the subject it holds, as `tree.ts` or `fields.ts`',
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
            scripts:
                'what is shipped beside the program and is no part of it: the script that installs it, read before it is run',
        },
    },
});
