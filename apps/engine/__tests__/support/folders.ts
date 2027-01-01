import { judgeOf, realKernel } from '@spwn/core/engine/system';
import type { Judge } from '@spwn/core/engine/system';
import { inProcess } from '@spwn/core/kernel/record/process';
import { chmodSync, lstatSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { program } from '../../program.ts';
import type { Beside } from '../../program.ts';
import { short } from './ground.ts';
import { laidOut, lay } from './laid.ts';

// value: the judge of the real kernel, whose process no proof here ends.
export const judge = judgeOf(
    realKernel((code) => {
        throw new Error(`the proof asked to end with ${String(code)}`);
    }),
);

type Opened = { readonly above: string; readonly beside: Beside; readonly data: string };

// value: the program over an empty home and an empty folder of the owner, judging folders by the judge handed.
export async function judged(by: Judge = judge): Promise<Opened> {
    const { above, grounds } = await laidOut();
    const channels = [grounds.data, join(above, 'home', '.local/share/spwn')];
    const beside = program({ ...grounds, channels, judged: by }).beside({ shelf: inProcess() });
    return { above, beside, data: grounds.data };
}

// value: a folder of files, each made its user's alone to write, whatever the mask of the computer that lays them.
export function folderOf(files: Readonly<Record<string, string>>, name = 'fleet'): string {
    const root = join(short(), name);
    mkdirSync(root, { recursive: true });
    for (const [path, text] of Object.entries(files)) {
        lay(join(root, path), text);
    }
    for (const one of ['', ...readdirSync(root, { recursive: true, encoding: 'utf8' })]) {
        const at = join(root, one);
        chmodSync(at, lstatSync(at).isDirectory() ? 0o755 : 0o644);
    }
    return root;
}
