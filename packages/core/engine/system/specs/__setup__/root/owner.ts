import { chmodSync, copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { userInfo } from 'node:os';
import { join } from 'node:path';

import type { Folders } from '../installed.ts';

const mac = process.platform === 'darwin';

// value: the account the cell of the real root tests declares for their plans: its sudo asks its password for any
// command, as the owner's Mac does. The password is a throwaway's, in a cell that goes with its test.
export const declaredOwner = {
    name: 'owner',
    password: 'spwn-throwaway-owner',
    sudoers: 'owner ALL=(ALL) ALL\n',
} as const;

// value: the account a plan runs as, and a folder every account reads holding the programs it runs, the program sudo
// asks through, which answers the password and notes each question, and the guard `make door` built. On Linux the
// cell runs the test as root and the plan as the declared owner; on the macOS VM the contract's own user runs the
// test and its sudo runs the plan as root, since that user's `sudo -v` asks a password it was never given.
export class Owner {
    readonly asked: string;
    readonly askpass: string;
    readonly folder: string;
    readonly name: string;

    constructor(folders: Folders) {
        this.name = mac ? userInfo().username : declaredOwner.name;
        this.folder = folders.folder('owner');
        chmodSync(this.folder, 0o755);
        this.asked = join(this.folder, 'asked');
        writeFileSync(this.asked, '');
        chmodSync(this.asked, 0o666);
        this.askpass = this.script(
            'askpass',
            `printf '%s\\n' "$1" >> '${this.asked}'\nprintf '%s\\n' '${declaredOwner.password}'\n`,
        );
        const system = mac ? 'darwin-arm64' : 'linux-arm64';
        const guard = join(this.folder, 'spwn-supervise');
        copyFileSync(
            join(import.meta.dir, '../../../../../../../.artifacts/door', `${system}.supervise`),
            guard,
        );
        chmodSync(guard, 0o755);
    }

    // value: a shell script laid in the folder every account reads, run by its path.
    script(name: string, body: string): string {
        const program = join(this.folder, name);
        writeFileSync(program, `#!/bin/sh\n${body}`);
        chmodSync(program, 0o755);
        return program;
    }

    // value: a program compiled from a fixture into the folder every account reads, beside the guard.
    compiled(fixture: string, name: string): string {
        const program = join(this.folder, name);
        const ran = Bun.spawnSync(
            [process.execPath, 'build', '--compile', `--outfile=${program}`, fixture],
            { cwd: this.folder, env: { ...process.env, TMPDIR: this.folder } },
        );
        if (ran.exitCode !== 0) {
            throw new Error(`${name} could not be compiled: ${ran.stderr.toString()}`);
        }
        chmodSync(program, 0o755);
        return program;
    }

    // value: the words that run a program as the plan's account: by sudo as the declared owner on Linux, as root on macOS.
    as(...argv: readonly string[]): readonly string[] {
        return ['/usr/bin/sudo', '-n', ...(mac ? [] : ['-u', this.name]), '--', ...argv];
    }

    // value: how many times the owner was asked.
    asks(): number {
        return existsSync(this.asked)
            ? readFileSync(this.asked, 'utf8')
                  .split('\n')
                  .filter((line) => line !== '').length
            : 0;
    }
}
