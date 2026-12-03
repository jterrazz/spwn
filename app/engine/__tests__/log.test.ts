import { join } from 'node:path';

import { Log, logged } from '../log.ts';
import { write } from '../serve.ts';
import { cleared, local, short } from './__setup__/ground.ts';
import { logCases } from './__setup__/logs.ts';

afterEach(() => {
    cleared();
});

describe('log', () => {
    // invariant: the log the engine writes in its own folder is read as the port `Log` says: a folder held as the
    // engine holds it, its log opened as the engine opens it, and each line written by the engine's own writer.
    logCases('testTheLogOfTheEnginesFolderKeepsThePort', async () => {
        const home = short();
        const state = join(home, '.local', 'state', 'spwn-next');
        const system = await local(home, state);
        const folder = await system.held(state);
        if (typeof folder === 'string') {
            throw new TypeError(folder);
        }
        const file = await logged(folder);
        if (!('written' in file)) {
            throw file;
        }
        return {
            log: new Log({ every: 10, folder, wait: system.wait }),
            write: async (from, says) => {
                write(file, system.now(), { about: from, says });
                await file.written();
            },
        };
    });
});
