import { fileURLToPath } from 'node:url';

const told = fileURLToPath(new URL('__fixtures__/told.ts', import.meta.url));

describe('composition', () => {
    test('the program reads its home from the environment, and the adapter answers nothing else', () => {
        // Given - a process run with a home and other variables a program could be steered by
        const run = Bun.spawnSync([process.execPath, told], {
            env: { HOME: '/tmp/home', SPWN_SYSTEM: 'emulated', XDG_STATE_HOME: '/tmp/elsewhere' },
        });

        // Then - the composition exports its composition, its channels and guards, the doors of a Mac, the configuration file of a project read through its door, the far Macs that report their needs, the root seam, the notice of an act that ended, the home read as given, the terminal a program run at it is handed, the terminal's PATH the doctor is sent, the calls that say a refused read as the brick that refused it, and the declaration a face asks this Mac's device key by
        expect([run.exitCode, JSON.parse(run.stdout.toString())]).toStrictEqual([
            0,
            {
                exported: [
                    'atTheTerminal',
                    'channels',
                    'compose',
                    'devicesOf',
                    'dumpOf',
                    'errTaken',
                    'fieldOf',
                    'fileConfiguration',
                    'followed',
                    'guards',
                    'guestHomes',
                    'heard',
                    'hereAlone',
                    'home',
                    'keptIn',
                    'keyAsked',
                    'loginOf',
                    'over',
                    'rooted',
                    'seals',
                    'settable',
                    'sheetOf',
                    'sources',
                    'terminalPath',
                    'told',
                ],
                home: '/tmp/home',
            },
        ]);
    });
});
