import {
    chmodSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { hostname, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

import { packageData } from '../../../../case/own.ts';
import type { Standing } from '../../../../double/src/asked.ts';
import type { Ask, Marks } from '../../../../double/src/attest.ts';
import { attesting } from '../../../../double/src/attesting.ts';
import type { Ground, Home } from '../../../../double/src/attesting.ts';
import { guestMarker, guestNamed } from '../../../../double/src/bin.ts';

// value: where a real run is asked for and answered: `ask.txt` holds a case a line, `rows.yaml` the rows of the cases
// that agreed, and `findings.txt` what the others printed.
const root = resolve(import.meta.dir, '..', '..', '..', '..', '..', '..');
const folder = join(root, '.artifacts', 'attest');
const answers = ['rows.yaml', 'findings.txt'];
const path = '/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin';

function said(command: readonly string[]): string {
    return Bun.spawnSync([...command], { cwd: root })
        .stdout.toString()
        .trim();
}

function text(file: string): string | undefined {
    return existsSync(file) ? readFileSync(file, 'utf8') : undefined;
}

function released(): string {
    return process.platform === 'darwin'
        ? `macOS ${said(['/usr/bin/sw_vers', '-productVersion'])}`
        : (/^PRETTY_NAME="(?<name>[^"]*)"$/mu.exec(text('/etc/os-release') ?? '')?.groups?.name ??
              '');
}

function systemHere(): string | undefined {
    if (process.platform === 'darwin') {
        return 'macos';
    }
    return released().startsWith('Ubuntu 24.04') ? 'ubuntu-24.04' : undefined;
}

function standing(): Standing {
    return {
        administrator: process.getuid?.() === 0,
        committed:
            Bun.spawnSync(['git', 'diff', '--quiet', 'HEAD', '--', 'packages/test'], { cwd: root })
                .exitCode === 0 &&
            said(['git', 'ls-files', '--others', '--exclude-standard', 'packages/test']) === '',
        has: (program) => Bun.which(program, { PATH: path }) !== null,
        left: answers.filter((file) => existsSync(join(folder, file))),
        listens: false,
        made: undefined,
        marker: text(guestMarker),
        request: text(join(folder, 'ask.txt')),
        system: systemHere(),
    };
}

function marks(): Marks {
    return {
        at: said(['/bin/date', '-u', '+%Y-%m-%dT%H:%M:%SZ']),
        host: hostname(),
        image: guestNamed(text(guestMarker) ?? '') ?? '',
        release: released(),
        runner: said(['git', 'rev-parse', 'HEAD']),
    };
}

function asking(home: string, variables: readonly string[]): Ask {
    const own = variables.map((one) => {
        const at = one.indexOf('=');
        return [one.slice(0, at), one.slice(at + 1).replaceAll('$WORKDIR', home)] as const;
    });
    const env = { LC_ALL: 'C', ...Object.fromEntries(own), HOME: home, PATH: path };
    return (program, words, stdin) => {
        const run = Bun.spawnSync([Bun.which(program, { PATH: path }) ?? program, ...words], {
            cwd: home,
            env,
            stdin: Buffer.from(stdin),
        });
        return {
            exit: run.exitCode,
            stderr: run.stderr.toString().replaceAll(home, '$WORKDIR'),
            stdout: run.stdout.toString().replaceAll(home, '$WORKDIR'),
        };
    };
}

function homeOf({ env, files }: Ground): Home {
    const home = mkdtempSync(join(tmpdir(), 'attest-'));
    chmodSync(home, 0o700);
    for (const [file, bytes] of Object.entries(files)) {
        mkdirSync(dirname(join(home, file)), { recursive: true });
        writeFileSync(join(home, file), bytes);
    }
    return {
        ask: asking(home, env),
        remove: () => {
            rmSync(home, { force: true, recursive: true });
        },
    };
}

const done = attesting(packageData(), standing(), { home: homeOf, marks });
for (const line of [...done.missing.map((one) => `refused: ${one}`), ...done.findings]) {
    process.stderr.write(`${line}\n`);
}
if (done.missing.length === 0) {
    writeFileSync(join(folder, 'rows.yaml'), done.rows);
    writeFileSync(join(folder, 'findings.txt'), done.findings.join('\n'));
}
process.exitCode = done.missing.length + done.findings.length === 0 ? 0 : 1;
