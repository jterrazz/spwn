import { writeFileSync } from 'node:fs';
import { hostname } from 'node:os';
import { join } from 'node:path';

import { packageData } from '../../../case/own.ts';
import { attest } from '../../../double/src/attest.ts';
import type { Said } from '../../../double/src/attest.ts';
import { guest, guestMarker } from '../../../double/src/bin.ts';
import { settled } from '../../../double/src/settle.ts';

// invariant: only the harness's throwaway Linux container, pinned by its host key. Every call shares
// the same temporary home until the harness removes the container.

function remote(command: string, stdin = ''): Said {
    const scratch = process.env.SPWN_TEST_SSH;
    const port = process.env.SPWN_TEST_PORT;
    if (
        process.platform !== 'linux' ||
        !guest(guestMarker) ||
        scratch === undefined ||
        port === undefined
    ) {
        throw new Error('run make systems-real on a marked Linux guest');
    }
    const result = Bun.spawnSync(
        [
            '/usr/bin/ssh',
            '-F',
            '/dev/null',
            '-o',
            'BatchMode=yes',
            '-o',
            'StrictHostKeyChecking=yes',
            '-o',
            'GlobalKnownHostsFile=/dev/null',
            '-o',
            `UserKnownHostsFile=${scratch}/known_hosts`,
            '-i',
            join(scratch, 'ts.pem'),
            '-p',
            port,
            'guest@127.0.0.1',
            command,
        ],
        { stdin: Buffer.from(stdin) },
    );
    return {
        exit: result.exitCode,
        stderr: result.stderr.toString(),
        stdout: result.stdout.toString(),
    };
}

function read(command: string): string {
    const answer = remote(command);
    if (answer.exit !== 0 || answer.stdout.trim() === '') {
        throw new Error(`guest refused ${command}: ${answer.stderr}`);
    }
    return answer.stdout.trim();
}

describe('git.guest', () => {
    afterEach(settled);

    test('real git agrees with every run of the identity case', () => {
        // Given - an empty home on the Ubuntu guest
        const home = read('mktemp -d');
        const release = read('. /etc/os-release && echo "$PRETTY_NAME"');
        const runner = Bun.spawnSync(['git', 'rev-parse', 'HEAD']).stdout.toString().trim();
        const path = 'programs/git/cases/replace-all.spec.yaml';

        // When - git is asked the case in order, preserving literal tildes in the paths
        const done = attest(
            packageData(),
            path,
            (program, words, stdin) => {
                const args = words
                    .map((word) => `'${word.replaceAll("'", String.raw`'\''`)}'`)
                    .join(' ');
                return remote(`cd '${home}' && HOME='${home}' LC_ALL=C ${program} ${args}`, stdin);
            },
            {
                at: read('date -u +%Y-%m-%dT%H:%M:%SZ'),
                host: hostname(),
                image: 'ubuntu:24.04',
                release,
                runner,
            },
        );

        // Then - only the matching case earns a row
        expect(release).toStartWith('Ubuntu 24.04');
        expect(runner).toMatch(/^[a-f0-9]{40}$/u);
        expect(done.findings).toStrictEqual([]);
        writeFileSync('.artifacts/attest/ubuntu-24.04.yaml', done.row);
    }, 30_000);
});
