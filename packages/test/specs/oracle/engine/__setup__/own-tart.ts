import { existsSync, realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { saved } from '../../../../double/src/world.ts';
import { machinesOfTheEngine, mirrored } from './mirror.ts';

// value: the exit of a run the stand-in refused, as a shell says of a program it cannot run.

const refusedExit = 127;

function worldOf(start: string): string | undefined {
    for (let at = start; at !== dirname(at); at = dirname(at)) {
        if (existsSync(join(at, saved)) && existsSync(join(at, 'bin', '.shim'))) {
            return at;
        }
    }
    return undefined;
}

// invariant: the engine's own `tart` in a world is this program, built as a program of the system it runs on, so the
// engine trusts it as it trusts the real one; it lives under the world's home and answers each run by the kit's `tart`
// of that world, only when the engine handed the TART_HOME of its own folder of machines, which it then tells the
// kit as the kit's `tart` keeps it, and the guests of the world's state are then mirrored where the engine reads
// them. A run it cannot place in a world, or handed another TART_HOME, is refused.

const translated = `folder="$1"
shift
if [ "\${TART_HOME-}" != "$folder/home/${machinesOfTheEngine}" ]; then
    echo "the engine's tart in a world runs with TART_HOME=$folder/home/${machinesOfTheEngine}: this run gave TART_HOME=\${TART_HOME-}" >&2
    exit ${refusedExit}
fi
HOME="$folder/home" TART_HOME="$folder/home/.tart" exec "$folder/bin/tart" "$@"
`;

const folder = worldOf(dirname(realpathSync(process.execPath)));
if (folder === undefined) {
    process.stderr.write(`the engine's tart at ${process.execPath} lies in no world\n`);
    process.exitCode = refusedExit;
} else {
    const ran = Bun.spawnSync(
        ['/bin/sh', '-c', translated, 'tart', folder, ...process.argv.slice(2)],
        { stdio: ['inherit', 'inherit', 'inherit'] },
    );
    if (ran.exitCode !== refusedExit) {
        mirrored(folder);
    }
    process.exitCode = ran.exitCode;
}
