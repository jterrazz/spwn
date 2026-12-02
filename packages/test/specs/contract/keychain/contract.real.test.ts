import { existsSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

import { launchdDomain, real } from '../../../cell/src/index.ts';

const searchList = (): string =>
    Bun.spawnSync(['/usr/bin/security', 'list-keychains']).stdout.toString();

const service = (label: string): number =>
    Bun.spawnSync(['/bin/launchctl', 'print', `${launchdDomain()}/${label}`], {
        stdout: 'ignore',
        stderr: 'ignore',
    }).exitCode;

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

// invariant: a test that declares the macOS contract tier gets a folder of its own, a keychain file that is never in
// the search list, and a launchd label under the run's token that it may boot in; the next test finds none of them.
let taken = '';
let booted = '';

real.describe('contract', { on: ['macos'] }, (cell) => {
    test('a keychain stays out of the search list and a job is booted in under the run token', () => {
        // Given - a folder, a keychain file, and a job booted in under the contract's label
        taken = cell.folder('held');
        const keychain = cell.keychain();
        booted = cell.label();
        const plist = join(taken, `${booted}.plist`);
        writeFileSync(plist, job(booted));
        const bootstrapped = Bun.spawnSync([
            '/bin/launchctl',
            'bootstrap',
            launchdDomain(),
            plist,
        ]).exitCode;

        // Then - the folder is the contract's own, the keychain is a file nobody searches, the job runs in the domain
        expect(basename(dirname(taken))).toMatch(/^spwn-m-/u);
        expect(existsSync(keychain)).toBe(true);
        expect(searchList()).not.toContain(keychain);
        expect(booted).toMatch(/^com\.spwn\.test\.[0-9a-f]{12}\.[0-9]+$/u);
        expect([bootstrapped, service(booted)]).toStrictEqual([0, 0]);
    });

    test('what the previous test took is removed once it ended, its job booted out', () => {
        // Given - the folder and the label the previous test took

        // Then - the folder is gone, and the domain knows the label no more
        expect([taken, booted]).not.toContain('');
        expect(existsSync(taken)).toBe(false);
        expect(service(booted)).not.toBe(0);
    });
});
