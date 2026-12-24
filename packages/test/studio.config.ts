import { test } from '@jterrazz/test/config';
import { defineConfig } from '@jterrazz/typescript/config';

export default defineConfig({
    kind: 'library',
    platform: 'bun',
    presets: [test({ runner: 'bun' })],
    typescript: {
        knip: {
            entry: {
                'double/src/forward.ts':
                    'the program every name of a bin of emulated programs on the PATH runs, by its path',
                'route/route.ts':
                    'the router make test, make real and make mac-real run by its path, imported by no module',
                'specs/__setup__/preload.ts':
                    'what `bunfig.toml` loads before the first test of every run, by its path',
                'specs/__setup__/generate.ts':
                    "the script `make generate` runs: it writes the emulator's reference from its cases",
                'specs/oracle/attest/__setup__/supervised.ts':
                    'what `make attest` runs that program under, so that a run stopped from outside leaves no home',
                'specs/oracle/attest/__setup__/held.ts':
                    'a run in a container that waits to be killed, which linux.guest.test.ts starts by its path',
                'specs/oracle/attest/__setup__/listen.ts':
                    'a listener `make attest` lays for a case, which it starts by its path under a name of its own',
                'specs/oracle/attest/__setup__/run.ts':
                    'what `make attest` runs in a marked guest: the cases a request names, on the real programs',
                'specs/oracle/engine/__setup__/own-tart.ts':
                    "the engine's own tart in a fleet a story owns, built as a program and run by the engine at its place",
                'cell/src/linux/__tests__/__fixtures__/folder.ts':
                    'a subject a cell runs by its path, which asks the bind check of the folder it is given',
                'cell/src/linux/__tests__/__fixtures__/opens.ts':
                    'a program a test starts by its path in a listing folder, which asks for a cell',
                'cell/src/linux/__tests__/__fixtures__/listen.ts':
                    "a subject a cell runs by its path, which listens on the cell's own loopback",
            },
        },
        roots: {
            case: "the readers of the package's own data and of a proof's ground: the one file that reads its cases, rows and ledgers, the reader of the kernel cases, and the reader that holds a fixture copied from a commit of git to that commit's recorded object and tree",
            cell: "tier R's harness: the cell a test of real programs runs in, and the init it starts a subject under, in Rust, built by make real alone",
            double: 'the emulator: the systems a machine runs, in memory and on a PATH, every answer held to what a real run attested',
            route: 'what make test, make real and make mac-real run: it reads the tier of each suite from the services its specification declares, and enters one cell per test name of a cell suite',
            run: 'the temporary folder each run of the tests stands in: made before the first file, removed after the last, and the helpers a proof asks a folder of; and the guard that refuses the programs of the computer',
            specification:
                'the builder a suite declares its services in, in the shape of the toolchain: specification.integration() and specification.cli(), the chain and its result',
            systems: {
                reason: "the package's data beside its code, kept byte for byte: the cases of its programs and the grounds they stand on (`__fixtures__/` folders), what real runs attested of them by the hash of those bytes, and its ledgers, which the Go oracle reads through a copy; data alone, no code",
                verbatim: true,
            },
        },
        tsconfig: {
            compilerOptions: { types: ['bun', 'bun-types/test-globals'] },
            reason: "the package's tests run on bun test, whose globals it declares, as the specs member does",
        },
    },
});
