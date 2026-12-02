import { randomBytes } from 'node:crypto';
import {
    chmodSync,
    copyFileSync,
    existsSync,
    mkdtempSync,
    readFileSync,
    writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

// value: a program of the system run for the premise, by its path from the root, the words shown when it fails
// without the secret it may be handed; a failure that says the premise could not be laid and why.
function must(shown: string, argv: readonly string[], input?: string): string {
    const ran = Bun.spawnSync([...argv], {
        stderr: 'pipe',
        stdin: input === undefined ? 'ignore' : Buffer.from(input),
        stdout: 'pipe',
    });
    if (ran.exitCode !== 0) {
        throw new Error(
            `the premise of the real root tests could not be laid: ${shown} exited ${String(ran.exitCode)}: ${ran.stderr.toString()}`,
        );
    }
    return ran.stdout.toString();
}

function root(shown: string, ...argv: readonly string[]): void {
    must(`sudo ${shown}`, ['/usr/bin/sudo', '-n', ...argv]);
}

const mac = process.platform === 'darwin';

// value: a number of a user no account of this Mac holds.
function freeUid(): string {
    const held = new Set(
        must('dscl . -list /Users UniqueID', ['/usr/bin/dscl', '.', '-list', '/Users', 'UniqueID'])
            .split('\n')
            .map((line) => line.trim().split(/\s+/u)[1]),
    );
    for (let uid = 7300; uid < 7400; uid += 1) {
        if (!held.has(String(uid))) {
            return String(uid);
        }
    }
    throw new Error(
        'the premise of the real root tests could not be laid: no free uid in 7300-7399',
    );
}

// value: an account of the system made with a password: by dscl on a Mac, by useradd and chpasswd on Linux.
function made(name: string, password: string): void {
    if (mac) {
        const record = `/Users/${name}`;
        root('dscl create', '/usr/bin/dscl', '.', '-create', record);
        for (const [key, value] of [
            ['UserShell', '/usr/bin/false'],
            ['UniqueID', freeUid()],
            ['PrimaryGroupID', '20'],
            ['NFSHomeDirectory', '/var/empty'],
            ['IsHidden', '1'],
        ] as const) {
            root(`dscl create ${key}`, '/usr/bin/dscl', '.', '-create', record, key, value);
        }
        root('dscl passwd', '/usr/bin/dscl', '.', '-passwd', record, password);
        return;
    }
    root(
        'useradd',
        '/usr/sbin/useradd',
        '--no-create-home',
        '--home-dir',
        '/nonexistent',
        '--shell',
        '/usr/sbin/nologin',
        name,
    );
    must('sudo chpasswd', ['/usr/bin/sudo', '-n', '/usr/sbin/chpasswd'], `${name}:${password}\n`);
}

// value: a throwaway account of this marked guest that holds a password and the one rule `ALL=(ALL) ALL`, so its sudo
// asks the password for `-v` as the owner's Mac does; a folder every account reads, holding the programs it runs and
// the program sudo asks through, which answers the password and notes each question. Laid by sudo of the user the
// suite runs as, which must run anything asking nothing: a guest where it cannot fails the test and says why. `end`
// takes all of it away.
export class Sudoer {
    readonly asked: string;
    readonly askpass: string;
    readonly folder: string;
    readonly name: string;
    readonly #rule: string;

    constructor() {
        root(
            '-n /usr/bin/true (the user the suite runs as must run sudo asking nothing)',
            '/usr/bin/true',
        );
        this.name = `spwnsu${randomBytes(3).toString('hex')}`;
        this.folder = mkdtempSync('/var/tmp/spwn-sudoer-');
        chmodSync(this.folder, 0o755);
        this.asked = join(this.folder, 'asked');
        writeFileSync(this.asked, '');
        chmodSync(this.asked, 0o666);
        const password = randomBytes(12).toString('hex');
        this.askpass = join(this.folder, 'askpass');
        writeFileSync(
            this.askpass,
            `#!/bin/sh\nprintf '%s\\n' "$1" >> '${this.asked}'\nprintf '%s\\n' '${password}'\n`,
        );
        chmodSync(this.askpass, 0o755);
        this.#rule = `/etc/sudoers.d/spwn-sudoer-${this.name}`;
        made(this.name, password);
        const rule = join(this.folder, 'rule');
        writeFileSync(rule, `${this.name} ALL=(ALL) ALL\n`);
        root(
            'install the rule',
            '/usr/bin/install',
            '-o',
            '0',
            '-g',
            '0',
            '-m',
            '0440',
            rule,
            this.#rule,
        );
    }

    // value: a program compiled from a fixture into the folder every account reads.
    compiled(fixture: string, name: string): string {
        const program = join(this.folder, name);
        must(`bun build --compile ${name}`, [
            process.execPath,
            'build',
            '--compile',
            `--outfile=${program}`,
            fixture,
        ]);
        chmodSync(program, 0o755);
        return program;
    }

    // value: the guard `make door` built for this system, laid beside the programs of the folder as the child of a
    // plan finds it, whose digest a program compiled from the same tree carries.
    guarded(): string {
        const system = mac ? 'darwin-arm64' : 'linux-arm64';
        const built = join(
            import.meta.dir,
            '../../../../../../../.artifacts/door',
            `${system}.supervise`,
        );
        const guard = join(this.folder, 'spwn-supervise');
        copyFileSync(built, guard);
        chmodSync(guard, 0o755);
        return guard;
    }

    // value: the words that run a program as this account, by sudo of the suite's user, which asks nothing.
    as(...argv: readonly string[]): readonly string[] {
        return ['/usr/bin/sudo', '-n', '-u', this.name, '--', ...argv];
    }

    // value: how many times the owner was asked.
    asks(): number {
        return existsSync(this.asked)
            ? readFileSync(this.asked, 'utf8')
                  .split('\n')
                  .filter((line) => line !== '').length
            : 0;
    }

    // invariant: every part is taken away even when one cannot be, and what could not be is said after.
    end(): void {
        const failures: string[] = [];
        const tried = (act: () => void): void => {
            try {
                act();
            } catch (error) {
                failures.push(error instanceof Error ? error.message : String(error));
            }
        };
        tried(() => {
            root('remove the rule', '/bin/rm', '-f', this.#rule);
        });
        tried(() => {
            if (mac) {
                root('dscl delete', '/usr/bin/dscl', '.', '-delete', `/Users/${this.name}`);
            } else {
                root('userdel', '/usr/sbin/userdel', this.name);
            }
        });
        tried(() => {
            root(
                'remove the tickets',
                '/bin/rm',
                '-rf',
                `/run/sudo/ts/${this.name}`,
                `/var/db/sudo/ts/${this.name}`,
                `/var/run/sudo/ts/${this.name}`,
            );
        });
        tried(() => {
            root('remove the folder', '/bin/rm', '-rf', this.folder);
        });
        if (failures.length > 0) {
            throw new Error(failures.join('\n'));
        }
    }
}
