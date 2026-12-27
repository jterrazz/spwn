import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import type { Grounds } from '../../program.ts';
import type { Carried } from '../../shelved.ts';
import { local, real, short } from './ground.ts';

// value: the folders of one proof, laid under a short folder of its own: a home, the state the door is opened for,
// the program's data and a project, beside the store the program carries, if any.
export type Laid = { readonly above: string; readonly grounds: Grounds };

export async function laidOut(store?: Carried): Promise<Laid> {
    const above = short();
    const home = join(above, 'home');
    const data = join(home, '.local/share/spwn-next');
    const project = join(above, 'project');
    for (const folder of [home, data, project, join(data, 'sources')]) {
        mkdirSync(folder, { mode: 0o700, recursive: true });
    }
    const system = await local(home, join(home, '.local/state/spwn-next'));
    const git = Bun.which('git') ?? '/usr/bin/git';
    return {
        above,
        grounds: {
            clock: () => new Date('2026-12-03T09:00:00Z'),
            data,
            files: async (root) => await system.files(root),
            home,
            path: dirname(git),
            programs: real.programs,
            project,
            ...(store === undefined ? {} : { store }),
        },
    };
}

export function lay(at: string, text: string): void {
    mkdirSync(dirname(at), { recursive: true });
    writeFileSync(at, text);
}
