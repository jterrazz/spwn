import { rmSync } from 'node:fs';
import { join } from 'node:path';

import { leaf } from '../../../../../../kernel/configuration/place.ts';
import type { Disk } from '../../../__setup__/disk.ts';
import { fetching, unpacking } from '../../../__setup__/release.adapter.ts';
import { Runner } from '../../../__setup__/runner.adapter.ts';
import type { Program } from '../../../__setup__/runner.adapter.ts';
import { disk } from '../../__setup__/disk.adapter.ts';
import { hex, hosting, macho, none, ownTart, program, sealed } from '../../__setup__/told.ts';

// value: the archive a release is served as, the release it is, a machine kept beside, and the program it lays.
export const archive = new Uint8Array([0x1f, 0x8b, 0x08, 0x00, 0xff, 0xfe, 0x80]);
export const release = { digest: hex(archive), url: 'https://example.test/tart.tar.gz' };
export const guest = 'vms/vms/dev/config.json';
export const body = 'a program\n';
// value: what the release lays in its app beside its program.
const rest = [
    'Info.plist',
    'Resources/Assets.car',
    'Resources/UPW Tart.icns',
    '_CodeSignature/CodeResources',
    'embedded.provisionprofile',
];
// value: the programs a placing runs, in order.
export const placing = ['/bin/ps', '/usr/bin/curl', '/usr/bin/tar', '/usr/bin/tar', '/bin/ps'];

// value: a Mac whose engine placed its tart once and holds one machine, the runs it lists and what its `curl` serves.
export async function mac(
    given: {
        readonly curl?: Program;
        readonly fetched?: Uint8Array;
        readonly ps?: Program;
        readonly runs?: () => string;
    } = {},
) {
    const folder = sealed(await disk(leaf)).lay('tart/LICENSE', 'theirs\n', 0o644);
    for (const name of rest) {
        folder.lay(`tart/tart.app/Contents/${name}`, 'theirs\n', 0o644);
    }
    folder.lay(guest, '{"os":"linux"}', 0o600);
    const at = join(folder.root, program);
    const ps: Program = {
        answers: () => ({ errors: '', exit: 0, output: given.runs?.() ?? '/sbin/launchd\n' }),
    };
    const runner = new Runner({
        [at]: { answers: none },
        '/bin/ps': given.ps ?? ps,
        '/usr/bin/curl': given.curl ?? fetching(given.fetched ?? archive),
        '/usr/bin/tar': unpacking(body),
    });
    const installs = {
        installed: async () => {
            const { bytes, there } = folder.holds(program);
            const head = there && bytes.length > 0 ? macho : new Uint8Array();
            return await Promise.resolve(there ? { ...ownTart(), head, path: at } : undefined);
        },
    };
    const opening = {
        data: folder.root,
        files: folder.files,
        folder: async () => await Promise.resolve(folder.files),
        hosting,
        installs,
        runner,
    };
    return { at, folder, opening, runner };
}

// value: the programs a runner was asked, what a file of the Mac says, and the program taken from its place.
export const programsOf = (runner: Runner) => runner.asked().map((one) => one.program);
export const textOf = (folder: Disk, name: string) =>
    new TextDecoder().decode(folder.holds(name).bytes);

export const taken = (folder: Disk): void => {
    rmSync(join(folder.root, program));
};
