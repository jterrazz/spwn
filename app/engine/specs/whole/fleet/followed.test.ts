import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { endedWithin, inTree, unmade } from '../__setup__/homes.ts';
import { openedOver, said, started } from './__setup__/fleet.ts';
import { applied, publicKey, realHome, sharing } from './__setup__/homed.ts';

const file = '.ssh/authorized_keys';
const [one, two] = [publicKey(1), publicKey(2)];
const his = [publicKey(7), `from="10.0.0.1" ${publicKey(8)}`, '# his own words'];

// value: each way a file of keys stops being one Spwn may change, as a person or another program makes it so, from the
// home; and the line of his it adds, as he reads it once the file is mended.
const states: readonly (readonly [name: string, made: string, added?: string])[] = [
    ['a comment in Latin-1', String.raw`printf '# caf\351\n' >> ${file}`, '# café'],
    ['a NUL', String.raw`printf '# a\000b\n' >> ${file}`, '# ab'],
    ['a link', `mv ${file} kept && ln -s ../kept ${file}`],
    ['a link of the folder', 'mv .ssh dot && ln -s dot .ssh'],
    ['a second name', `ln ${file} kept`],
    ['a folder others write', 'chmod 777 .ssh'],
    ['a folder its group writes', 'chmod 770 .ssh'],
    ['a folder shut to its user', 'chmod 500 .ssh'],
    ['a marker deleted', `sed '/<<< spwn/d' ${file} > new && cat new > ${file} && rm new`],
    ['a file shut to its user', `chmod 000 ${file}`],
];

// value: a command run from the home, as a person types it there.
function ran(home: string, command: string): number {
    const env = { HOME: home, PATH: '/usr/bin:/bin' };
    return inTree(['/bin/sh', '-c', `cd "$HOME" || exit 9; ${command}`], env).exit;
}

// value: what a refusal tells a person to do, as a command: the one it names, or the marker line it says is missing
// after the block's start, put back after the line of the block.
function told(answer: string): string {
    const marker = /the line `(?<line>[^`]+)` is missing after it/u.exec(answer)?.groups?.line;
    return marker === undefined
        ? (/run `(?<command>[^`]+)`, then ask again/u.exec(answer)?.groups?.command ?? 'exit 99')
        : `awk -v m='${marker}' '{ print } />>> spwn/ { getline; print; print m }' ${file} > new && cat new > ${file} && rm new`;
}

describe('followed', () => {
    afterAll(unmade);

    test('each way out of a file of keys, followed word for word, keeps every line of his and lets the next apply write', async () => {
        // Given - his keys around a block Spwn wrote, then each state in turn, its sentence followed as it is said
        const { engine, place } = await openedOver('linux');
        const ends: unknown[] = [];
        try {
            const home = realHome(place);
            sharing(place, { first: { 'authorized-key': one }, next: { 'authorized-key': two } });
            await started(place);
            for (const [name, made, added] of states) {
                ran(home, 'chmod -R u+rwx .ssh; rm -rf .ssh kept dot');
                said(place, ['settings', 'unset', 'authorized-key', '--on', 'dev', '--yes']);
                mkdirSync(join(home, '.ssh'), { mode: 0o700 });
                writeFileSync(join(home, file), `${his.join('\n')}\n`, { mode: 0o600 });
                const [, laid] = applied(place, 'first');
                const broken = ran(home, made);
                const [planned, refused] = applied(place, 'next');
                const followed = ran(home, told(refused.stderr));
                const [, written] = applied(place, 'next');
                const lines = new Set(readFileSync(join(home, file), 'utf8').split('\n'));
                const kept = [...his, ...(added === undefined ? [] : [added])];
                ends.push([
                    name,
                    [laid.exit, broken, planned.exit, refused.exit === 0, followed, written.exit],
                    kept.filter((line) => !lines.has(line)),
                    [lines.has(one), lines.has(two)],
                ]);
            }
            rmSync(join(home, 'kept'), { force: true });
        } finally {
            await engine.stdin.end();
            await endedWithin(engine);
        }

        // Then - each was refused by its plan, mended by its own words, and written, with no line of his gone
        expect(ends).toStrictEqual(
            states.map(([name]) => [name, [0, 0, 0, false, 0, 0], [], [false, true]]),
        );
    }, 180_000);
});
