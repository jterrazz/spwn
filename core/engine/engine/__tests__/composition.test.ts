import { fileURLToPath } from 'node:url';

import { forgetRoot, rootOnThisMac } from '../composition.ts';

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
                    'forgetRoot',
                    'guards',
                    'guestHomes',
                    'heard',
                    'hereAlone',
                    'home',
                    'keptIn',
                    'keyAsked',
                    'loginOf',
                    'over',
                    'rootOnThisMac',
                    'rooted',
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

    test('testTheEngineRunsNoSudoWhileNoPlanRunsOnThisMac', () => {
        // Given - no face names the program that asks the owner, so no plan with an admin step runs on This Mac

        // Then - the engine has no ticket of sudo to give back, and hands its start nothing to run for it
        expect([rootOnThisMac(''), forgetRoot('')]).toStrictEqual([false, undefined]);
    });

    test('where a face names the program that asks the owner, a plan with an admin step runs on This Mac, and the engine hands its start what gives the rights back', () => {
        // Given - a face that names the program

        // Then - a plan may run, so a killed child may have left a ticket, and the start is handed how to give it back
        expect([
            rootOnThisMac('/Applications/Spwn.app/ask'),
            typeof forgetRoot('/Applications/Spwn.app/ask'),
        ]).toStrictEqual([true, 'function']);
    });
});
