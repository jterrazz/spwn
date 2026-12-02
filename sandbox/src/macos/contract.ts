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

// value: what the VM's keychains are, read so a failed read is never taken for an unchanged one: the search list
// every program sees, and the user's own, each with the code `security` ended with.
function keychains(): { readonly searched: string; readonly user: string } {
    const read = (argv: readonly string[]): string => {
        const done = Bun.spawnSync([...argv]);
        return `${String(done.exitCode)}:${done.stdout.toString()}`;
    };
    return {
        searched: read(['/usr/bin/security', 'list-keychains']),
        user: read(['/usr/bin/security', 'list-keychains', '-d', 'user']),
    };
}

// value: the prefix of every label the contract tier makes, which the sweep of `make mac-real` boots out; the token
// that follows it is drawn at random, never a pid a later process may hold.
export const labelPrefix = 'com.spwn.test.';
const token = `${labelPrefix}${crypto.randomUUID().replaceAll('-', '').slice(0, 12)}`;

// value: the launchd domain of the VM's user: `gui/<uid>` with a login session, `user/<uid>` over ssh, where the gui
// domain answers 125.
export function launchdDomain(): string {
    const uid = String(process.getuid?.() ?? -1);
    const gui = Bun.spawnSync(['/bin/launchctl', 'print', `gui/${uid}`], { stdout: 'ignore' });
    return gui.exitCode === 125 ? `user/${uid}` : `gui/${uid}`;
}

// invariant: the contract convention, one test at a time: a folder of the test's own under /private/tmp, a keychain
// file in it never in the search list, a launchd label in the VM user's domain; all of it removed after the test
// however it ended, and the keychains the VM searches held to what they were before it, read each time.
export function contracted(): {
    readonly folder: (name: string) => string;
    readonly keychain: () => string;
    readonly label: () => string;
} {
    let own = '';
    let count = 0;
    const domain = launchdDomain();
    let before = keychains();
    beforeEach(() => {
        own = mkdtempSync('/private/tmp/spwn-m-');
        count += 1;
        before = keychains();
    });
    afterEach(() => {
        Bun.spawnSync(['/bin/launchctl', 'bootout', `${domain}/${token}.${String(count)}`]);
        Bun.spawnSync(['/usr/bin/security', 'delete-keychain', join(own, 'test.keychain-db')]);
        rmSync(own, { force: true, recursive: true });
        expect(before.searched).toMatch(/^0:\s+"\//u);
        expect(keychains()).toStrictEqual(before);
    });
    return {
        folder: (name) => mkdtempSync(join(own, `${name}-`)),
        keychain: () => {
            const file = join(own, 'test.keychain-db');
            const secret = crypto.randomUUID();
            Bun.spawnSync(['/usr/bin/security', 'create-keychain', '-p', secret, file]);
            return file;
        },
        label: () => `${token}.${String(count)}`,
    };
}
