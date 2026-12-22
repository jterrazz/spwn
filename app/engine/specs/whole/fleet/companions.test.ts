import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { endedWithin, homed, inTree, unmade } from '../__setup__/homes.ts';
import {
    cloned,
    dataOf,
    digestOf,
    doesOf,
    openedOver,
    outcome,
    said,
    started,
} from './__setup__/fleet.ts';

afterAll(async () => {
    await unmade();
});

const script = 'plugins/kit/scripts/install.sh';
const body = 'set -eu\n# kit-proof\necho one > "$HOME/.kit"\n';

// value: a source whose one plugin is a folder: its manifest, and beside it the script it runs.
const written: Readonly<Record<string, string>> = {
    'plugins/kit/plugin.yaml': `kind: plugin
summary: 'A kit a script installs.'
app:
    install:
        script:
            - from: scripts/install.sh
              installed-if: { path: ~/.kit }
`,
    [script]: body,
};

// value: what a plan says of a script its plugin names and its source no longer holds.
const unread = `${JSON.stringify({
    error: {
        code: 'plugins.unfit',
        type: 'refused',
        subject: '@fleet/kit: cannot read installer "scripts/install.sh" from the plugin',
        when: 'the file of the plugin does not fit the plugin API, so nothing of it is installed',
        repair: 'correct the reported problem in the plugin manifest, then run `plugins plan <plugin> --on <machine>` again on the same machine',
    },
})}\n`;

// value: what an install says when the plan its digest names is no longer the one of now.
function changed(seen: string): string {
    return `the plan is no longer the one you read: the Library, the machine's records or its lists changed since, so nothing ran: ${seen}\n  repair: read the plan again with \`spwn-next plugins plan\`, then install with the digest it answers\n`;
}

function kit(): string {
    const folder = join(homed(), 'kit');
    for (const [path, text] of Object.entries(written)) {
        mkdirSync(join(folder, path, '..'), { recursive: true });
        writeFileSync(join(folder, path), text);
    }
    return folder;
}

// value: every change of the clone kept in one more commit of its owner.
function committed(clone: string): void {
    const ran = inTree(
        [
            '/bin/sh',
            '-c',
            'umask 022 && cd "$1" && /usr/bin/git add -A && exec /usr/bin/git -c user.name=a -c user.email=a@a commit -q -m next',
            'sh',
            clone,
        ],
        { HOME: join(clone, '..', '..'), PATH: '/usr/bin:/bin' },
    );
    if (ran.exit !== 0) {
        throw new Error(ran.stderr);
    }
}

describe('companions', () => {
    // invariant: a plugin written as its folder is planned with the script beside its manifest, installed by it, and
    // copied with it; a script changed in a later commit is another plan, and one missing is refused.
    test('a shared plugin written as a folder is planned, copied and installed with its script, and a missing script is refused', async () => {
        // Given - an Ubuntu, and a source followed as a clone; the kit's script alone runs for real, in a home
        const { engine, place } = await openedOver('linux');
        const made = await started(place);
        const home = homed();
        const shell = join(place.machines, 'programs/sh');
        writeFileSync(
            shell,
            `case "$2" in *kit-proof*) HOME='${home}' PATH=/usr/bin:/bin exec /bin/sh "$@" ;; esac\n${readFileSync(shell, 'utf8')}`,
        );
        const clone = cloned(homed(), kit());
        const added = said(place, ['sources', 'add', 'fleet', '--clone', clone]);
        const plan = (name: string) =>
            said(place, ['plugins', 'plan', name, '--on', 'dev', '--json']);

        // When - it is planned, copied, and the copy planned; the script changes; the first plan is asked for
        const shared = plan('@fleet/kit');
        const copied = said(place, ['library', 'copy', '@fleet/kit', 'my-kit', '--json']);
        const mine = plan('my-kit');
        writeFileSync(join(clone, script), body.replace('one', 'two'));
        committed(clone);
        const updated = said(place, ['sources', 'update', 'fleet', '--json']);
        const install = [
            'plugins',
            'install',
            '@fleet/kit',
            '--on',
            'dev',
            '--confirm',
            '@fleet/kit',
        ];
        const stale = said(place, [...install, '--seen', digestOf(shared.stdout)]);
        const installed = said(place, [...install, '--seen', digestOf(plan('@fleet/kit').stdout)]);
        rmSync(join(clone, script));
        committed(clone);
        const moved = said(place, ['sources', 'update', 'fleet']);
        const missing = plan('@fleet/kit');
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - each plan shows the script, the copy holds it, the changed one needed a new plan, and none is refused
        const path = String(dataOf(copied.stdout, 'path'));
        expect([made, ended, outcome(added)]).toStrictEqual([[true, true], 0, [0, '']]);
        expect(
            [shared, mine].map((one) => doesOf(one.stdout).join('\n').includes('echo one')),
        ).toStrictEqual([true, true]);
        expect([
            path.endsWith('/plugins/my-kit/plugin.yaml'),
            readFileSync(join(path, '../scripts/install.sh'), 'utf8'),
        ]).toStrictEqual([true, body]);
        expect([
            JSON.stringify(dataOf(updated.stdout, 'sources')).includes(`"changed":["${script}"]`),
            outcome(stale),
            outcome(installed),
            readFileSync(join(home, '.kit'), 'utf8'),
        ]).toStrictEqual([true, [2, changed(digestOf(shared.stdout))], [0, ''], 'two\n']);
        expect([moved.exit, outcome(missing)]).toStrictEqual([0, [2, unread]]);
    }, 240_000);
});
