import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

import { marker, markerForm } from '../linux/box.ts';

// value: the macOS VM the contract tier runs in: the marker in R's words, and a kernel that says it is virtual.
export function markedMacos(): boolean {
    if (process.platform !== 'darwin' || !existsSync(marker)) {
        return false;
    }
    const virtual = Bun.spawnSync(['/usr/sbin/sysctl', '-n', 'kern.hv_vmm_present'])
        .stdout.toString()
        .trim();
    return virtual === '1' && markerForm.test(readFileSync(marker, 'utf8').trimEnd());
}

const said = (argv: readonly string[]): string => Bun.spawnSync([...argv]).stdout.toString();
const listed = () => said(['/usr/bin/security', 'list-keychains', '-d', 'user']);
const fallback = () => said(['/usr/bin/security', 'default-keychain']);

// value: the run's token in every label, so the sweep of `make mac-real` boots out what a killed run left.
const token = `com.spwn.test.${process.pid}`;

// invariant: the contract convention, one test at a time: a folder of the test's own under /private/tmp, a keychain
// file in it never in the search list, a launchd label in the VM user's domain; all of it removed after the test
// however it ended, and the search list and the default keychain held to what they were before it.
export function contracted(): {
    readonly folder: (name: string) => string;
    readonly keychain: () => string;
    readonly label: () => string;
} {
    let own = '';
    let count = 0;
    const domain = `gui/${process.getuid?.() ?? -1}`;
    let before = { fallback: '', listed: '' };
    beforeEach(() => {
        own = mkdtempSync('/private/tmp/spwn-m-');
        count += 1;
        before = { fallback: fallback(), listed: listed() };
    });
    afterEach(() => {
        Bun.spawnSync(['/bin/launchctl', 'bootout', `${domain}/${token}.${count}`]);
        Bun.spawnSync(['/usr/bin/security', 'delete-keychain', join(own, 'test.keychain-db')]);
        rmSync(own, { force: true, recursive: true });
        expect({ fallback: fallback(), listed: listed() }).toStrictEqual(before);
    });
    return {
        folder: (name) => mkdtempSync(join(own, `${name}-`)),
        keychain: () => {
            const file = join(own, 'test.keychain-db');
            const secret = crypto.randomUUID();
            Bun.spawnSync(['/usr/bin/security', 'create-keychain', '-p', secret, file]);
            return file;
        },
        label: () => `${token}.${count}`,
    };
}
