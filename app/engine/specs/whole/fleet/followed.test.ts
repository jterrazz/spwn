import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { endedWithin, inTree, unmade } from '../__setup__/homes.ts';
import type { Place } from '../__setup__/homes.ts';
import { openedOver, said, started } from './__setup__/fleet.ts';
import { applied, publicKey, realHome, sharing } from './__setup__/homed.ts';

const file = '.ssh/authorized_keys';
const [one, two] = [publicKey(1), publicKey(2)];
const his = [publicKey(7), `from="10.0.0.1" ${publicKey(8)}`, '# his own words'];

const mended = `command="/opt/démarrer" ${publicKey(9)}`;

// value: each way a file of keys stops being one Spwn may change, as a person or another program makes it so, from the
// home; the line of his it adds, as he reads it once the file is mended; and the sentences it takes, one when not said.
const states: readonly (readonly [name: string, made: string, added?: string, rounds?: number])[] =
    [
        ['a comment in Latin-1', String.raw`printf '# caf\351\n' >> ${file}`, '# café'],
        [
            'Latin-1 beside an option in UTF-8',
            String.raw`printf '%s\n' '${mended}' >> ${file}; printf '# caf\351\n' >> ${file}`,
            mended,
        ],
        [
            'a read-only file in Latin-1',
            String.raw`printf '# caf\351\n' >> ${file}; chmod 400 ${file}`,
            '# café',
        ],
        ['UTF-16', `iconv -f UTF-8 -t UTF-16 < ${file} > new && cat new > ${file} && rm new`],
        ['a NUL', String.raw`printf '# a\000b\n' >> ${file}`, '# ab'],
        [
            'a NUL beside Latin-1, read-only',
            String.raw`printf '# a\000b\351\n' >> ${file}; chmod 400 ${file}`,
            '# abé',
            2,
        ],
        [
            'a copy a repair left',
            String.raw`printf '# caf\351\n' >> ${file}; echo cut > ${file}.spwn-copy; chmod 400 ${file}.spwn-copy`,
            '# café',
        ],
        ['a link', `mv ${file} kept && ln -s ../kept ${file}`],
        ['a link of the folder', 'mv .ssh dot && ln -s dot .ssh && mkdir .ssh.spwn-copy'],
        ['a repair of the folder cut before its copy took its name', 'mv .ssh .ssh.spwn-copy'],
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

// value: the lines a refusal names, their accents typed again in UTF-8, and no other line touched.
function retyped(home: string, lines: readonly number[]): number {
    const at = join(home, file);
    const text = readFileSync(at, 'latin1').split('\n');
    const typed = text.map((line, index) =>
        Buffer.from(line, lines.includes(index + 1) ? 'utf8' : 'latin1'),
    );
    writeFileSync(
        at,
        Buffer.concat(typed.flatMap((line) => [line, Buffer.from('\n')]).slice(0, -1)),
    );
    return 0;
}

// value: the command of a linked folder run again after a run cut once the link was gone, its copy whole beside it.
function cut(home: string, command: string): number {
    return ran(home, 'mv .ssh .ssh.spwn-copy') + ran(home, command);
}

// value: what a refusal tells a person to do, done: the command it names, run twice as a person who doubts runs it; the
// marker line it says is missing after the block's start, put back after the line of the block; or the lines it names,
// typed again.
function followed(home: string, answer: string): number {
    const command = /run `(?<command>[^`]+)`, then ask again/u.exec(answer)?.groups?.command;
    const marker = /the line `(?<line>[^`]+)` is missing after it/u.exec(answer)?.groups?.line;
    const lines = /letters of lines? (?<lines>[\d, ]+) alone/u.exec(answer)?.groups?.lines;
    if (command !== undefined) {
        const twice = ran(home, command) + ran(home, command);
        return command.includes('cp -RpL') ? twice + cut(home, command) : twice;
    }
    if (marker !== undefined) {
        return ran(
            home,
            `awk -v m='${marker}' '{ print } />>> spwn/ { getline; print; print m }' ${file} > new && cat new > ${file} && rm new`,
        );
    }
    return lines === undefined ? 99 : retyped(home, lines.split(', ').map(Number));
}

// value: the next file applied, each refusal followed as it is said, three at most: the exits of what was followed.
function mending(place: Place, home: string): readonly number[] {
    const exits: number[] = [];
    for (let round = 0; round < 3; round += 1) {
        const [, done] = applied(place, 'next');
        if (done.exit === 0) {
            return exits;
        }
        exits.push(followed(home, done.stderr));
    }
    return [...exits, 98];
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
            for (const [name, made, added, rounds = 1] of states) {
                ran(home, 'chmod -R u+rwx .ssh; rm -rf .ssh .ssh.spwn-copy kept dot');
                said(place, ['settings', 'unset', 'authorized-key', '--on', 'dev', '--yes']);
                mkdirSync(join(home, '.ssh'), { mode: 0o700 });
                writeFileSync(join(home, file), `${his.join('\n')}\n`, { mode: 0o600 });
                const [, laid] = applied(place, 'first');
                const broken = ran(home, made);
                const exits = mending(place, home);
                const lines = new Set(readFileSync(join(home, file), 'utf8').split('\n'));
                const kept = [...his, ...(added === undefined ? [] : [added])];
                ends.push([
                    name,
                    [laid.exit, broken, exits.length - rounds, ...new Set(exits)],
                    kept.filter((line) => !lines.has(line)),
                    [lines.has(one), lines.has(two)],
                    [...readdirSync(home), ...readdirSync(join(home, '.ssh'))].filter((left) =>
                        left.endsWith('.spwn-copy'),
                    ),
                ]);
            }
            rmSync(join(home, 'kept'), { force: true });
        } finally {
            await engine.stdin.end();
            await endedWithin(engine);
        }

        // Then - each was refused, mended by its own words, and written, with no line of his gone
        expect(ends).toStrictEqual(
            states.map(([name]) => [name, [0, 0, 0, 0], [], [false, true], []]),
        );
    }, 180_000);

    test('a linked folder with an entry nobody can copy is left whole, says what to look at, and is mended once that is gone', async () => {
        // Given - his keys in a folder reached by a link, beside a link that leads nowhere
        const { engine, place } = await openedOver('linux');
        const seen: unknown[] = [];
        try {
            const home = realHome(place);
            sharing(place, { first: { 'authorized-key': one }, next: { 'authorized-key': two } });
            await started(place);
            mkdirSync(join(home, 'dot'), { mode: 0o700 });
            writeFileSync(join(home, 'dot', 'authorized_keys'), `${his.join('\n')}\n`, {
                mode: 0o600,
            });
            ran(home, 'ln -s dot .ssh && ln -s /nowhere dot/gone');

            // When - the sentence is followed as it is, then once the entry is taken away
            const [, refused] = applied(place, 'next');
            const command = /run `(?<command>[^`]+)`/u.exec(refused.stderr)?.groups?.command ?? '';
            seen.push(
                refused.stderr.includes('look at that entry, a link that leads nowhere'),
                ran(home, command) !== 0,
                readdirSync(home).filter((name) => name.endsWith('.spwn-copy')),
                ran(home, '[ -L .ssh ] && rm dot/gone'),
                ran(home, command),
                applied(place, 'next')[1].exit,
            );
            const lines = readFileSync(join(home, file), 'utf8').split('\n');
            seen.push(his.filter((line) => !lines.includes(line)));
        } finally {
            await engine.stdin.end();
            await endedWithin(engine);
        }

        // Then - it failed and changed nothing, then mended the folder with every line of his
        expect(seen).toStrictEqual([true, true, [], 0, 0, 0, []]);
    }, 120_000);
});
