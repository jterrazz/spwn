import { chmodSync, existsSync, mkdirSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import {
    code,
    context,
    pipes,
    Places,
    realSystem,
} from '../../../__tests__/environment/installed.ts';
import { notAFile, outside } from '../../../contract/errors.ts';
import type { Identity, State } from '../../../contract/local.ts';
import { temporaryFolder } from '../../../internal/infrastructure/local/__tests__/support/temporary.ts';

const places = new Places(temporaryFolder);

afterEach(() => {
    places.end();
});

// value: the device and inode of what is at path, as the system says them.
function identified(path: string): Identity {
    const stat = statSync(path, { bigint: true });
    return { dev: stat.dev, ino: stat.ino };
}

// value: the length and the two times of what is at path, as the system says them.
function stated(path: string): State {
    const stat = statSync(path, { bigint: true });
    return { bytes: stat.mtimeNs, file: stat.ctimeNs, size: Number(stat.size) };
}

describe('installs', () => {
    test('testAProgramInstalledIsReadThroughItsLinksAndNeverRun', async () => {
        // Given - a program in a folder of mode 0750, at mode 0775, which marks a file if it runs, and a link to it
        const root = places.place();
        const ran = join(root, 'ran');
        const cellar = join(root, 'Cellar', 'tart');
        mkdirSync(dirname(cellar), { mode: 0o755 });
        chmodSync(dirname(cellar), 0o750);
        writeFileSync(cellar, `#!/bin/sh\n: > '${ran}'\n`, { mode: 0o600 });
        chmodSync(cellar, 0o775);
        const place = join(root, 'tart');
        symlinkSync(cellar, place);
        const short = join(root, 'short');
        writeFileSync(short, new Uint8Array([0x7f]), { mode: 0o700 });
        symlinkSync(join(root, 'gone'), join(root, 'dangling'));
        const { installs } = realSystem();

        // When - each is read
        const installed = await installs.installed(context, place);
        const one = await installs.installed(context, short);
        const nothing = await Promise.all(
            [join(root, 'nothing'), join(root, 'dangling')].map(
                async (path) => await installs.installed(context, path),
            ),
        );
        const refused = await Promise.all(
            [join(root, 'Cellar'), 'tart', `${root}/./tart`].map(
                async (path) => await code(async () => await installs.installed(context, path)),
            ),
        );

        // Then - the program through its link; one byte; nothing there; a folder no file; outside; nothing ran
        expect(installed).toStrictEqual({
            file: identified(cellar),
            folder: identified(dirname(cellar)),
            folderOwner: 'self',
            folderPermissions: 0o750,
            head: new TextEncoder().encode('#!/b'),
            owner: 'self',
            path: cellar,
            permissions: 0o775,
            state: stated(cellar),
        });
        expect([
            identified(cellar).ino === identified(dirname(cellar)).ino,
            one?.head,
            nothing,
            refused,
            existsSync(ran),
        ]).toStrictEqual([
            false,
            new Uint8Array([0x7f]),
            [undefined, undefined],
            [notAFile.code, outside.code, outside.code],
            false,
        ]);
    });

    test('a pipe, an empty file and the root’s own programs are read as they are, and a pipe is never waited on', async () => {
        // Given - a pipe nobody writes, an empty program, and the system's `sh`
        const root = places.place();
        pipes(join(root, 'pipe'));
        writeFileSync(join(root, 'empty'), '', { mode: 0o755 });
        const { installs } = realSystem();

        // When - each is read
        const pipe = await code(async () => await installs.installed(context, join(root, 'pipe')));
        const empty = await installs.installed(context, join(root, 'empty'));
        const shell = await installs.installed(context, '/bin/sh');

        // Then - a pipe is no file, an empty file has no first bytes, and `sh` is root's
        expect([pipe, empty?.head, shell?.owner]).toStrictEqual([
            notAFile.code,
            new Uint8Array([]),
            'root',
        ]);
    });
});
