import { chmodSync, mkdirSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { cleaned, copying, names, text } from '../../../__tests__/machine/copying.ts';
import type { Copying } from '../../../__tests__/machine/copying.ts';
import { sh } from '../../../__tests__/machine/shell.adapter.ts';
import { sweeper } from '../../../internal/domain/leftovers.ts';
import { reader, writer } from '../../../internal/domain/scripts.ts';

const context = background();

// value: the ids of two copies the engine wrote down for a machine, and how the folder one lays beside a name is called.
const [one, other] = ['d'.repeat(24), 'e'.repeat(24)];
const dead = `.spwn-copy.${one}`;

// value: what a proof changes in the scripts its machines run, each word by another; none runs them as written.
type Changes = readonly (readonly [from: string, to: string])[];

const noPerl: Changes = [['perl -e', 'false']];
const noSum: Changes = [
    ['sha256sum', 'false'],
    ['shasum -a 256', 'false'],
];
// value: a machine that trades no names in one step, killed once what was there is aside.
const between: Changes = [...noPerl, ['    mv -- "$t/new" "$p" || back', 'kill -9 $$']];

function changed(word: string, changes: Changes): string {
    let said = word;
    for (const [from, to] of changes) {
        said = said.replaceAll(from, () => to);
    }
    return said;
}

// value: machines answered by the system's own `sh`, whose scripts a proof changes as it goes.
async function machines(now: { changes: Changes }): Promise<Copying> {
    return await copying((home) => {
        const shell = sh(home, home);
        return {
            ...shell,
            run: async (asked, words, input) => {
                const { changes } = now;
                const swept = words[2] === sweeper;
                if (swept && changes === between) {
                    throw new Error('no route to it');
                }
                return await shell.run(
                    asked,
                    words.map((word) => changed(word, changes)),
                    input,
                );
            },
        };
    });
}

async function copied(c: Copying, source: string, destination: string, overwrite = true) {
    try {
        const input = { destination, overwrite: overwrite ? 'true' : '', source };
        const done = await c.copier.copy(context, input);
        return done.note ?? 'copied';
    } catch (error) {
        return String(error);
    }
}

function build(c: Copying): string {
    return c.homes.get('build') ?? '';
}

function lay(at: string, files: Readonly<Record<string, string>>): void {
    mkdirSync(at, { recursive: true });
    for (const [name, data] of Object.entries(files)) {
        writeFileSync(join(at, name), data);
    }
}

function bitsOf(at: string): string {
    return (statSync(at).mode % 0o1000).toString(8);
}

function allBits(at: string): readonly string[] {
    return [at, join(at, 'assets'), join(at, 'empty')].map(bitsOf);
}

afterAll(cleaned);

describe('cut', () => {
    test('what a killed copy left is swept by the next one there, never one still at work or that is not known', async () => {
        // Given - the folder of a copy whose process is gone, of a copy still at work, and of one nobody here wrote down
        const c = await copying('real');
        const at = build(c);
        const work = Bun.spawn(['sh', '-c', 'read -r line', 'sh', other], { stdin: 'pipe' });
        await c.copies.add(context, 'build', one);
        await c.copies.add(context, 'build', other);
        const others = [`.spwn-copy.${other}`, `.spwn-copy.${'f'.repeat(24)}`];
        for (const [name, by] of [
            [dead, '4194999'],
            [others[0] ?? '', String(work.pid)],
            [others[1] ?? '', '4194999'],
        ] as const) {
            lay(join(at, name), { by, came: 'part' });
        }

        // When - a file is copied beside them
        const said = await copied(c, `${c.mac}/Documents/report.pdf`, 'build:report.pdf');
        const left = names(at);
        work.kill();
        await work.exited;

        // Then - it landed, the dead one alone is gone, and each other is said by its path
        expect([said, left]).toStrictEqual([
            [
                `a copy is still at work in ${join(at, others[0] ?? '')}`,
                `${join(at, others[1] ?? '')} is of a copy Spwn does not know to have ended here: it is left; remove it once no copy is at work there`,
            ].join('; '),
            [...others, 'report.pdf'].toSorted(),
        ]);
    });

    test('a folder whose replacement was cut between two renames is back at its name at the next copy, which says so', async () => {
        // Given - a folder whose replacement is killed once it is aside, in a machine nothing reaches after
        const now = { changes: between };
        const c = await machines(now);
        const at = build(c);
        lay(join(at, 'site'), { mine: 'mine' });
        const cut = await copied(c, `${c.mac}/Projects/site`, 'build:.');
        const lost = names(at).includes('site');

        // When - the same copy is asked again, never to replace, then to replace
        now.changes = noPerl;
        const kept = await copied(c, `${c.mac}/Projects/site`, 'build:.', false);
        const back = [names(at), text(join(at, 'site/mine'))];
        const next = await copied(c, `${c.mac}/Projects/site`, 'build:.');

        // Then - the name had gone and what may remain was said; it came back, was said, and is replaced when asked
        expect([lost, back, next, names(at)]).toStrictEqual([
            false,
            [['site'], 'mine'],
            'copied',
            ['site'],
        ]);
        expect(cut).toContain('a part of it may remain beside build:');
        expect(kept).toMatch(
            /machine\.exists: build:~\/site; an earlier copy was cut .* is back$/u,
        );
        expect(text(join(at, 'site/index.html'))).toBe('<p>site</p>\n');
    });

    test('what was aside is never taken away when its name is taken since: it is kept, and said by its path', async () => {
        // Given - what a cut copy had aside, at a name something else has now
        const c = await copying('real');
        const at = build(c);
        await c.copies.add(context, 'build', one);
        lay(join(at, dead, 'old'), { mine: 'mine' });
        lay(join(at, dead), { name: 'site', new: 'part' });
        lay(join(at, 'site'), { theirs: 'theirs' });

        // When - a file is copied beside it
        const said = await copied(c, `${c.mac}/Documents/report.pdf`, 'build:.');

        // Then - both are there, and the copy says where the one aside is
        expect([names(join(at, 'site')), text(join(at, dead, 'old/mine'))]).toStrictEqual([
            ['theirs'],
            'mine',
        ]);
        expect(said).toContain(`was replacing at ${join(at, dead, 'old')}: move it`);
    });

    test('a copy killed on its way leaves nothing once it answered, its own failure said first', async () => {
        // Given - a machine whose copy is killed once the bytes came
        const c = await machines({ changes: [['n=$(size "$t/came")', 'kill -9 $$']] });

        // When - a file is copied there
        const said = await copied(c, `${c.mac}/Documents/report.pdf`, 'build:.');

        // Then - it failed as itself, with nothing said to remain and nothing there
        expect([names(build(c)), said.includes('remain')]).toStrictEqual([[], false]);
        expect(said).toContain('machine.host-failed: build: the command was cut');
    });

    test('a copy cancelled once its bytes were all sent is stopped in the machine, and never lands', async () => {
        // Given - a machine that takes a second to sum what came, and is no longer heard once it has it all
        const heard = Promise.withResolvers<never>();
        const c = await copying((home) => {
            const shell = sh(home, home);
            return {
                ...shell,
                run: async (asked, words, input) => {
                    if (words[2] !== writer) {
                        return await shell.run(asked, words, input);
                    }
                    const slow = words.map((word) =>
                        changed(word, [
                            ['summed "$t/came"', ': >"$t/all"; sleep 1; summed "$t/came"'],
                        ]),
                    );
                    const going = shell.run(asked, slow, input);
                    return await Promise.race([going, heard.promise]);
                },
            };
        });

        // When - the copy is cancelled there
        const going = copied(c, `${c.mac}/Documents/report.pdf`, 'build:.');
        const at = build(c);
        while (!names(at).some((name) => names(join(at, name)).includes('all'))) {
            await Bun.sleep(5);
        }
        heard.reject(new Error('the command was cut'));
        const said = await going;

        // Then - it answered once nothing of it was there
        expect([names(at), said]).toStrictEqual([
            [],
            'FailureError: machine.unreached: build: the command was cut',
        ]);
    });

    test('the archive of a folder read goes when its copy is killed, and one a copy written down left with it', async () => {
        // Given - an archive nobody here wrote down, one of a copy that ended, and a machine that kills its packer
        const c = await machines({ changes: [['&& f=$(facts "$t/archive")', '&& kill -9 $$']] });
        const scratch = join(build(c), '..', 'guest-scratch');
        lay(join(build(c), 'site'), { mine: 'mine' });
        await c.copies.add(context, 'build', one);
        for (const id of [one, other]) {
            lay(join(scratch, `spwn-copy.${id}`), { archive: '' });
        }

        // When - a folder is read
        const said = await copied(c, 'build:site', `${c.mac}/Downloads`);

        // Then - it failed, and the archive still read is alone there
        expect([names(scratch), names(join(c.mac, 'Downloads'))]).toStrictEqual([
            [`spwn-copy.${other}`],
            [],
        ]);
        expect(said).toContain('machine.host-failed: build:site: the command was cut');
        expect(said).toContain(`spwn-copy.${other} is of a copy Spwn does not know`);
    });

    test('a file of a machine changed in place at the same size while it is read is refused, and the one here stays', async () => {
        // Given - a file of two parts, one byte of the second changed once the first was read, its size and date kept
        let film = '';
        const c = await copying((home) => {
            const shell = sh(home, home);
            film = join(home, 'film');
            return {
                ...shell,
                run: async (asked, words, input) => {
                    if (words[2] === reader && words.at(-1) === '1') {
                        const { atimeMs, mtimeMs } = statSync(film);
                        writeFileSync(film, new Uint8Array(600_000).fill(1, 599_999));
                        utimesSync(film, atimeMs / 1000, mtimeMs / 1000);
                    }
                    return await shell.run(asked, words, input);
                },
            };
        });
        writeFileSync(join(build(c), 'film'), new Uint8Array(600_000));
        writeFileSync(join(c.mac, 'Downloads/film'), 'mine');

        // When - it is copied over an older one
        const said = await copied(c, 'build:film', `${c.mac}/Downloads`);

        // Then - it is refused, and the older one is there alone
        const down = join(c.mac, 'Downloads');
        expect([names(down), text(join(down, 'film'))]).toStrictEqual([['film'], 'mine']);
        expect(said).toContain('machine.source-changed');
    });

    test('a folder is replaced whole where no two names trade places in one step', async () => {
        // Given - a machine with no perl, a folder at the name
        const c = await machines({ changes: noPerl });
        lay(join(build(c), 'site'), { mine: 'mine' });

        // When - it is replaced
        const said = await copied(c, `${c.mac}/Projects/site`, 'build:.');

        // Then - what came is there alone
        const at = build(c);
        expect([said, names(at), names(join(at, 'site'))]).toStrictEqual([
            'copied',
            ['site'],
            ['assets', 'empty', 'index.html'],
        ]);
    });

    test('a copy with a machine that makes no sum goes, and says that its size alone was checked', async () => {
        // Given - a machine with no program that sums
        const c = await machines({ changes: noSum });
        lay(join(build(c), 'site'), { mine: 'mine' });

        // When - a file goes there and comes back, and a folder comes
        const said = [
            await copied(c, `${c.mac}/Documents/report.pdf`, 'build:.'),
            await copied(c, 'build:report.pdf', `${c.mac}/Downloads`),
            await copied(c, 'build:site', `${c.mac}/Downloads`),
        ];

        // Then - each says it, and landed
        const alone =
            'the copy was checked by its size alone: the machine has no program that sums its bytes';
        expect([said, names(join(c.mac, 'Downloads'))]).toStrictEqual([
            [alone, alone, alone],
            ['report.pdf', 'site'],
        ]);
    });

    test('a folder closed to all but its owner stays so both ways, the ones it holds too', async () => {
        // Given - a folder at 0700 that holds one at 0750, on this Mac
        const c = await copying('real');
        const folder = join(c.mac, 'Projects/site');
        chmodSync(folder, 0o700);
        chmodSync(join(folder, 'assets'), 0o750);

        // When - it goes to a machine, then comes back
        const said = [
            await copied(c, folder, 'build:.'),
            await copied(c, 'build:site', `${c.mac}/Downloads`),
        ];

        // Then - each has the bits it had
        const at = [join(build(c), 'site'), join(c.mac, 'Downloads/site')];
        expect([said, at.map(allBits)]).toStrictEqual([
            ['copied', 'copied'],
            [
                ['700', '750', '755'],
                ['700', '750', '755'],
            ],
        ]);
    });
});
