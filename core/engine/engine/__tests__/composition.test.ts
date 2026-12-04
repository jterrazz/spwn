import { fileURLToPath } from 'node:url';

import { forgetRoot, rootOnThisMac } from '../composition.ts';

const told = fileURLToPath(new URL('__fixtures__/told.ts', import.meta.url));

describe('composition', () => {
    test('the program reads its home from the environment, and the adapter answers nothing else', () => {
        // Given - a process run with a home and other variables a program could be steered by
        const run = Bun.spawnSync([process.execPath, told], {
            env: { HOME: '/tmp/home', SPWN_SYSTEM: 'emulated', XDG_STATE_HOME: '/tmp/elsewhere' },
        });

        // Then - the composition exports its composition, its channels and guards, the doors of a Mac, the configuration file of a project read through its door, the far Macs that report their needs, the root seam, the notice of an act that ended, the refusal of a home the old program stands in, the home read as given, the terminal a program run at it is handed, the terminal's PATH the doctor is sent, and the declaration a face asks this Mac's device key by
        expect([run.exitCode, JSON.parse(run.stdout.toString())]).toStrictEqual([
            0,
            {
                exported: [
                    'atTheTerminal',
                    'channels',
                    'compose',
                    'devicesOf',
                    'errTaken',
                    'fileConfiguration',
                    'followed',
                    'forgetRoot',
                    'guards',
                    'hereAlone',
                    'home',
                    'keptIn',
                    'keyAsked',
                    'loginOf',
                    'oldInstall',
                    'oldPlaces',
                    'oldStands',
                    'over',
                    'rootOnThisMac',
                    'rooted',
                    'sheetOf',
                    'sources',
                    'terminalPath',
                    'told',
                ],
                home: '/tmp/home',
            },
        ]);
    });

    test('testTheEngineRunsNoSudoWhileNoPlanRunsOnThisMac', () => {
        // Given - no face draws the question of a plan, so no plan with an admin step runs on This Mac

        // Then - the engine has no ticket of sudo to give back, and hands its start nothing to run for it
        expect([rootOnThisMac, forgetRoot]).toStrictEqual([false, undefined]);
    });
});
