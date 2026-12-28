import { existsSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { cleaned, copying, names, text } from '../../../__tests__/machine/copying.ts';
import type { Copying } from '../../../__tests__/machine/copying.ts';
import { sh } from '../../../__tests__/machine/shell.adapter.ts';
import { sweeper } from '../../../internal/domain/leftovers.ts';

const context = background();

type Changes = readonly (readonly [from: string, to: string])[];

// value: what tells the processes of a machine, gone: as two machines, which see no process of each other.
const apart: Changes = [
    ['/proc/$1/cmdline', '/nowhere'],
    ['ps -ww', 'false'],
];
// value: a copy that waits in the machine, once its bytes came, for `go` in the home it runs in.
const waiting: Changes = [
    ['n=$(size "$t/came")', 'while [ ! -e "$HOME/go" ]; do sleep 0.05; done; n=$(size "$t/came")'],
];
// value: a machine with no perl, its copy killed once what was there is aside, and nothing of it swept after.
const cut: Changes = [
    ['perl -e', 'false'],
    ['    mv -- "$t/new" "$p" || back', 'kill -9 $$'],
];

function changed(word: string, changes: Changes): string {
    let said = word;
    for (const [from, to] of changes) {
        said = said.replaceAll(from, () => to);
    }
    return said;
}

// value: two machines of one name for themselves, `build` and `lab`, that share the folder `shared` of their homes, the
// scripts of each changed as a proof says.
async function sharing(now: { build: Changes; lab: Changes }): Promise<Copying> {
    const c = await copying((home) => {
        const shell = sh(home, home);
        const which = home.endsWith('build') ? 'build' : 'lab';
        return {
            ...shell,
            run: async (asked, words, input) => {
                const changes = now[which];
                if (words[2] === sweeper && changes === cut) {
                    throw new Error('no route to it');
                }
                const said = words.map((word) => changed(word, changes));
                return await shell.run(asked, said, input);
            },
        };
    });
    const [build = '', lab = ''] = ['build', 'lab'].map((name) => c.homes.get(name));
    mkdirSync(join(build, 'shared'));
    symlinkSync(join(build, 'shared'), join(lab, 'shared'));
    return c;
}

async function copied(c: Copying, source: string, destination: string): Promise<string> {
    try {
        const done = await c.copier.copy(context, { destination, overwrite: 'true', source });
        return done.note ?? 'copied';
    } catch (error) {
        return String(error);
    }
}

function sharedOf(c: Copying): string {
    return join(c.homes.get('build') ?? '', 'shared');
}

afterAll(cleaned);

describe('shared', () => {
    test('two machines of one name that copy into one folder they share never take what the other is laying', async () => {
        // Given - a copy at work in one, its bytes all there, which the other cannot see running
        const now = { build: [...apart, ...waiting], lab: apart };
        const c = await sharing(now);
        const at = sharedOf(c);
        const going = copied(c, `${c.mac}/Documents/report.pdf`, 'build:shared/first.pdf');
        while (!names(at).some((name) => existsSync(join(at, name, 'came')))) {
            await Bun.sleep(5);
        }

        // When - the other copies there, then the first goes on
        const second = await copied(c, `${c.mac}/Documents/report.pdf`, 'lab:shared/second.pdf');
        writeFileSync(join(c.homes.get('build') ?? '', 'go'), '');
        const first = await going;

        // Then - both landed whole, and nothing is left
        expect([first, second, names(at)]).toStrictEqual([
            'copied',
            'copied',
            ['first.pdf', 'second.pdf'],
        ]);
        expect(text(join(at, 'first.pdf'))).toBe('the report\n');
    });

    test('what a cut copy of one left in the folder is left by the other, which says its path, and swept by its own', async () => {
        // Given - a folder whose replacement was cut in one while it was aside, with no way to it after
        const now: { build: Changes; lab: Changes } = { build: cut, lab: apart };
        const c = await sharing(now);
        const at = sharedOf(c);
        mkdirSync(join(at, 'site'));
        writeFileSync(join(at, 'site/mine'), 'mine');
        const lost = await copied(c, `${c.mac}/Projects/site`, 'build:shared');
        const [left = ''] = names(at);

        // When - the other copies there, then the first again
        const others = await copied(c, `${c.mac}/Documents/report.pdf`, 'lab:shared');
        const kept = text(join(at, left, 'old/mine'));
        now.build = [];
        const own = await copied(c, `${c.mac}/Documents/report.pdf`, 'build:shared/other.pdf');

        // Then - the other left it and said it, and its own put back what was there
        expect(lost).toContain(`in a folder \`${left}\``);
        expect(others).toContain(
            `${left} is of a copy Spwn does not know to have ended here: it is left, with what was at`,
        );
        expect(own).toMatch(
            /an earlier copy was cut as it replaced .*\/site, and what was there is back$/u,
        );
        expect([kept, text(join(at, 'site/mine')), names(at)]).toStrictEqual([
            'mine',
            'mine',
            ['other.pdf', 'report.pdf', 'site'],
        ]);
    });

    test('a read of a name a cut copy has aside, or of what is below it, says where it is kept', async () => {
        // Given - a folder a copy that was cut has aside
        const c = await sharing({ build: cut, lab: [] });
        const at = sharedOf(c);
        mkdirSync(join(at, 'site'));
        writeFileSync(join(at, 'site/mine'), 'mine');
        await copied(c, `${c.mac}/Projects/site`, 'build:shared');
        const [left = ''] = names(at);

        // When - it is read, a file of it too, and a name that never was
        const said = [
            await copied(c, 'build:shared/site', `${c.mac}/Downloads`),
            await copied(c, 'lab:shared/site/mine', `${c.mac}/Downloads`),
            await copied(c, 'build:shared/none', `${c.mac}/Downloads`),
        ];

        // Then - the first two say where what was there is
        const path = new RegExp(
            `nothing is there.*keeps what was at \\S*/site in \\S*/${left}/old$`,
            'u',
        );
        expect(said[0]).toMatch(path);
        expect(said[1]).toMatch(path);
        expect(said[2]).not.toContain('keeps');
    });

    test('a file copied into a folder a cut copy has aside lands in it, back at its name', async () => {
        // Given - a folder a copy that was cut has aside
        const now: { build: Changes; lab: Changes } = { build: cut, lab: [] };
        const c = await sharing(now);
        const at = sharedOf(c);
        mkdirSync(join(at, 'site'));
        writeFileSync(join(at, 'site/mine'), 'mine');
        await copied(c, `${c.mac}/Projects/site`, 'build:shared');
        now.build = [];

        // When - a file is copied into it, and one into a folder that never was
        const said = await copied(
            c,
            `${c.mac}/Documents/report.pdf`,
            'build:shared/site/report.pdf',
        );
        const none = await copied(
            c,
            `${c.mac}/Documents/report.pdf`,
            'build:shared/none/report.pdf',
        );

        // Then - the folder holds both, and the other is refused with its reason
        expect([names(at), names(join(at, 'site'))]).toStrictEqual([
            ['site'],
            ['mine', 'report.pdf'],
        ]);
        expect(said).toContain('what was there is back');
        expect(none).toMatch(/machine\.host-failed: build: no folder \S*\/none/u);
    });
});
