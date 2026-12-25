import { existsSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

import { launchdDomain } from '../../../cell/src/macos/contract.ts';
import { integration } from '../contract.specification.ts';

const searchList = (): string =>
    Bun.spawnSync(['/usr/bin/security', 'list-keychains']).stdout.toString();

const service = (label: string): number =>
    Bun.spawnSync(['/bin/launchctl', 'print', `${launchdDomain()}/${label}`], {
        stderr: 'ignore',
        stdout: 'ignore',
    }).exitCode ?? -1;

// value: a launchd job that only waits, under the label given, loadable in a login session and in the background one
// an ssh session is, whose user domain refuses any other job with an I/O error.
const job = (label: string): string =>
    [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
        '<plist version="1.0"><dict>',
        `<key>Label</key><string>${label}</string>`,
        '<key>LimitLoadToSessionType</key><array><string>Aqua</string><string>Background</string></array>',
        '<key>ProgramArguments</key><array><string>/bin/sleep</string><string>600</string></array>',
        '</dict></plist>',
        '',
    ].join('\n');

// invariant: a contract chain gets a folder of its own, a keychain file that is never in the search list, and a
// launchd label under the run's token that it may boot in; once the chain ended, none of them is left.
describe('keychain', () => {
    test('a keychain stays out of the search list and a job is booted in under the run token', async () => {
        // Given - a folder, a keychain file, and a job booted in under the contract's label
        const result = await integration.call(({ vm }) => {
            const taken = vm.folder('held');
            const keychain = vm.keychain();
            const plist = join(taken, `${vm.label()}.plist`);
            writeFileSync(plist, job(vm.label()));
            return {
                bootstrapped: vm.run(['/bin/launchctl', 'bootstrap', launchdDomain(), plist])
                    .exitCode,
                kept: existsSync(keychain),
                labelled: /^com\.spwn\.test\.[0-9a-f]{12}\.[0-9]+$/u.test(vm.label()),
                own: basename(dirname(taken)).startsWith('spwn-m-'),
                running: service(vm.label()),
                searched: searchList().includes(keychain),
            };
        });

        // Then - the folder is the contract's own, the keychain is a file nobody searches, the job runs in the domain
        expect(result.value).toStrictEqual({
            bootstrapped: 0,
            kept: true,
            labelled: true,
            own: true,
            running: 0,
            searched: false,
        });
    });

    test('what a chain took is removed once it ended, its job booted out', async () => {
        // Given - the folder and the label a chain took, a job booted in under the label
        const result = await integration.call(({ vm }) => {
            const taken = vm.folder('held');
            const plist = join(taken, `${vm.label()}.plist`);
            writeFileSync(plist, job(vm.label()));
            vm.run(['/bin/launchctl', 'bootstrap', launchdDomain(), plist]);
            return { label: vm.label(), taken };
        });

        // Then - the folder is gone, and the domain knows the label no more
        expect([existsSync(result.value.taken), service(result.value.label) === 0]).toStrictEqual([
            false,
            false,
        ]);
    });
});
