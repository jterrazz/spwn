import { test } from '@jterrazz/test/config';
import { defineConfig } from '@jterrazz/typescript/config';

export default defineConfig({
    platform: 'bun',
    presets: [test({ runner: 'bun' })],
    typescript: {
        knip: {
            entry: {
                'port/ssh-settle/__setup__/settle.ts':
                    'the throwaway harness of lot T0-SSH, which run.sh runs on a bench; deleted when T1-LINK lands',
                'shipped/__setup__/check.ts':
                    'the check the Makefile runs on every program it builds to ship, with the metafile of its build',
            },
        },
        roots: {
            acceptance: 'the measures on real machines, each a page and the script that attests it',
            adapters: 'the stories of a real adapter, the real sshd among them',
            architecture: 'the rules of the tree, each with the fixtures that prove it bites',
            port: 'the proofs of the port to TypeScript against its Go oracle, deleted with the Go',
            shipped:
                'the check that a program built to ship carries no seam of a proof, read from its bundler metafile',
            systems: 'the fake systems and what real systems attested',
        },
    },
});
