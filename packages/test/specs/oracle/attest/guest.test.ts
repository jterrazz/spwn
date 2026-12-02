import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { hostname, tmpdir } from 'node:os';
import { join } from 'node:path';

import { attest } from '../../../double/src/attest.ts';
import type { Ask } from '../../../double/src/attest.ts';
import { settled } from '../../../double/src/settle.ts';
import { guest, guestMarker } from '../../../double/src/world.ts';
import { packageData } from '../../__setup__/data.ts';

// value: where a run on a guest is asked for and answered: `ask.txt` holds a case a line, `rows.yaml` and
// `transcript.txt` are what the real run said; none outside a guest asked.

const folder = join(import.meta.dir, '..', '..', '..', '..', '..', '.artifacts', 'attest');

const paths = {
    ask: join(folder, 'ask.txt'),
    rows: join(folder, 'rows.yaml'),
    said: join(folder, 'transcript.txt'),
};

// value: the run's own moment, UTC to the second, as the guest's clock says it, and the commit of the checkout the run
// is made from, which `git` of the guest reads; a run is stamped by what it was, never by what it was told.

function moment(): string {
    return Bun.spawnSync(['/bin/date', '-u', '+%Y-%m-%dT%H:%M:%SZ']).stdout.toString().trim();
}

function commit(): string {
    return Bun.spawnSync(['git', 'rev-parse', 'HEAD'], {
        cwd: join(folder, '..', '..'),
    })
        .stdout.toString()
        .trim();
}

function release(): string {
    const said = Bun.spawnSync(['/usr/bin/sw_vers', '-productVersion']);
    return `macOS ${said.stdout.toString().trim()}`;
}

function asking(home: string): Ask {
    return (program, words, stdin) => {
        const found = Bun.which(program, { PATH: '/usr/bin:/bin:/usr/sbin:/sbin' });
        const said = Bun.spawnSync([found ?? program, ...words], {
            cwd: home,
            env: { HOME: home, LC_ALL: 'C', PATH: '/usr/bin:/bin:/usr/sbin:/sbin' },
            stdin: Buffer.from(stdin),
        });
        return {
            exit: said.exitCode ?? -1,
            stderr: said.stderr.toString().replaceAll(home, '$WORKDIR'),
            stdout: said.stdout.toString().replaceAll(home, '$WORKDIR'),
        };
    };
}

// invariant: a real run is made on a marked guest alone, from the case files of the package, each command in a folder
// of its own that is its home, with no sudo and nothing of the guest's own home; a case a real run disagreed with is
// said, with what the guest printed, and has no row; the case file is never rewritten.

describe('guest', () => {
    afterEach(settled);

    test('the cases asked for are run on this guest and each one that agrees leaves its row', () => {
        // Given - a guest marked as the throwaway one, and a request for cases
        const asked = guest(guestMarker) && existsSync(paths.ask);
        const lines = asked
            ? readFileSync(paths.ask, 'utf8')
                  .split('\n')
                  .filter((line) => line !== '')
            : [];
        const cases = lines;
        const home = mkdtempSync(join(tmpdir(), 'attest-'));
        const marks = {
            at: asked ? moment() : '',
            host: hostname(),
            image: asked
                ? `base-macos ${readFileSync(guestMarker, 'utf8').split(' ')[0] ?? ''}`
                : '',
            release: asked ? release() : '',
            runner: asked ? commit() : '',
        };
        const done = cases.map((path) => attest(packageData(), path, asking(home), marks));
        rmSync(home, { force: true, recursive: true });
        if (asked) {
            mkdirSync(folder, { recursive: true });
            writeFileSync(paths.rows, done.map((each) => each.row).join(''));
            writeFileSync(paths.said, done.flatMap((each) => each.findings).join('\n'));
        }

        // Then - every case asked for was attested, none disagreed
        expect(done.flatMap((each) => each.findings)).toStrictEqual([]);
    });
});
