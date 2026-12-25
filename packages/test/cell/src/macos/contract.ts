import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

import { marker, markerForm } from '../linux/cell.ts';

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

const read = (argv: readonly string[]): string => {
    const done = Bun.spawnSync([...argv]);
    return `${String(done.exitCode)}:${done.stdout.toString()}`;
};

// value: what the VM's keychains are, read so a failed read is never taken for an unchanged one: the search list
// every program sees, and the user's own, each with the code `security` ended with.
function keychains(): { readonly searched: string; readonly user: string } {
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

// value: what a contract chain is handed: a folder of its own, a keychain file, a launchd label, a run of a program of
// the VM with its whole answer; and the sweep its end runs.
export interface Contracted {
    readonly folder: (name: string) => string;
    readonly keychain: () => string;
    readonly label: () => string;
    readonly run: (argv: readonly string[]) => {
        readonly exitCode: number;
        readonly stderr: string;
        readonly stdout: string;
    };
    readonly sweep: () => void;
}

let chains = 0;

// invariant: the contract convention, one chain at a time: a folder of the chain's own under /private/tmp, a keychain
// file in it never in the search list, a launchd label in the VM user's domain; the sweep removes all of them however
// the chain ended, and refuses the chain when the keychains the VM searches are not what they were before it.
export function contracted(): Contracted {
    const own = mkdtempSync('/private/tmp/spwn-m-');
    chains += 1;
    const label = `${token}.${String(chains)}`;
    const domain = launchdDomain();
    const before = keychains();
    const keychain = join(own, 'test.keychain-db');
    return {
        folder: (name) => mkdtempSync(join(own, `${name}-`)),
        keychain: () => {
            if (!existsSync(keychain)) {
                const secret = crypto.randomUUID();
                Bun.spawnSync(['/usr/bin/security', 'create-keychain', '-p', secret, keychain]);
            }
            return keychain;
        },
        label: () => label,
        run: (argv) => {
            const done = Bun.spawnSync([...argv]);
            return {
                exitCode: done.exitCode ?? -1,
                stderr: done.stderr.toString(),
                stdout: done.stdout.toString(),
            };
        },
        sweep: () => {
            Bun.spawnSync(['/bin/launchctl', 'bootout', `${domain}/${label}`]);
            Bun.spawnSync(['/usr/bin/security', 'delete-keychain', keychain]);
            rmSync(own, { force: true, recursive: true });
            const after = keychains();
            if (
                !/^0:\s+"\//u.test(before.searched) ||
                after.searched !== before.searched ||
                after.user !== before.user
            ) {
                throw new Error(
                    `refused: the keychains the VM searches changed under a contract chain, or could not be read: ${JSON.stringify({ after, before })}`,
                );
            }
        },
    };
}
