import { chmodSync, lstatSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { code, context, inPlaces, realSystem } from './installed.ts';
import type { Folders } from './installed.ts';

// value: a file laid at its mode whatever the process's mask.
function laid(at: string, data: string, mode: number): void {
    writeFileSync(at, data, { mode });
    chmodSync(at, mode);
}

// value: an ssh folder at 0777 holding its known hosts at 0666 and its configuration at 0644, a link in it to a loose
// file at 0666 beside it, and a link to the folder itself, in a folder of the chain's own on the real file system,
// each name then tightened through the engine's own door over the real kernel: what each answered, and the modes left
// on the folder, both files and the loose file, read with no link followed.
export async function tightenedOnTheRealKernel(
    folders: Folders,
): Promise<readonly [readonly string[], readonly number[]]> {
    return await inPlaces(folders, async (places) => {
        const home = places.place();
        const root = join(home, 'root');
        mkdirSync(join(root, 'ssh'), { recursive: true });
        chmodSync(join(root, 'ssh'), 0o777);
        laid(join(root, 'ssh/known_hosts'), 'hosts\n', 0o666);
        laid(join(root, 'ssh/config'), 'Host *\n', 0o644);
        laid(join(root, 'loose'), 'loose\n', 0o666);
        symlinkSync(join(root, 'loose'), join(root, 'ssh/included'));
        symlinkSync(join(root, 'ssh'), join(root, 'through'));
        const told = await realSystem().opened(join(home, 'state'), home);
        if ('refused' in told) {
            throw new Error(told.refused);
        }
        const files = await told.local.files(root);
        const said: string[] = [];
        for (const name of [
            'ssh',
            'ssh/known_hosts',
            'ssh/config',
            'ssh/included',
            'gone',
            'through/config',
        ]) {
            said.push(
                await code(async () => {
                    await files.tighten(context, name);
                }),
            );
        }
        const modes = ['ssh', 'ssh/known_hosts', 'ssh/config', 'loose'].map(
            (name) => lstatSync(join(root, name)).mode % 0o1_0000,
        );
        return [said, modes] as const;
    });
}
