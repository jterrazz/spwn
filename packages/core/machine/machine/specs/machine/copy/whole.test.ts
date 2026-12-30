import { chmodSync, mkdirSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { bytesOf, cleaned, copying, names, spread } from '../../../__tests__/machine/copying.ts';
import type { Copying } from '../../../__tests__/machine/copying.ts';
import { sh } from '../../../__tests__/machine/shell.adapter.ts';
import type { Shell } from '../../../internal/application/gateway/guest.ts';
import { noFile } from '../../../internal/domain/copy.ts';

const context = background();
const part = 512 * 1024;

// value: files no reading as text keeps: every value of a byte, words that are not UTF-8, nothing at all, one that ends
// on a part's end and one a byte past it, under names with spaces, accents and a line's end.
const kinds: Readonly<Record<string, Uint8Array>> = {
    'every value.bin': Uint8Array.from({ length: 256 }, (_, at) => at),
    'non-UTF-8 \u00E9t\u00E9.jpg': new Uint8Array([
        0xff, 0xd8, 0xff, 0xe0, 0xc3, 0x28, 0xed, 0xa0, 0x80,
    ]),
    'nothing\nat all': new Uint8Array(),
    'part.bin': spread(part),
    'past a part.bin': spread(part + 1),
};

async function copied(c: Copying, source: string, destination: string, overwrite = false) {
    return await c.copier.copy(context, {
        destination,
        overwrite: overwrite ? 'true' : '',
        source,
    });
}

async function refusal(act: () => Promise<unknown>): Promise<string> {
    try {
        await act();
    } catch (error) {
        return `${held(error)?.mode.code ?? 'not a failure'}: ${String(error)}`;
    }
    return 'none';
}

function homeOf(c: Copying, name: string): string {
    return c.homes.get(name) ?? '';
}

function same(at: string, bytes: Uint8Array): boolean {
    return Buffer.from(bytesOf(at)).equals(bytes);
}

function textOf(at: string): string {
    return Buffer.from(bytesOf(at)).toString();
}

function bitsOf(at: string): string {
    return (statSync(at).mode % 0o1000).toString(8);
}

// value: a file of this Mac written, and said to have been at the second given.
function filmed(c: Copying, bytes: Uint8Array, at: number): void {
    const film = join(c.mac, 'Documents/film');
    writeFileSync(film, bytes);
    utimesSync(film, at, at);
}

// value: the shells of machines whose words, input or answers a proof changes on their way.
function between(
    change: (shell: Shell, ...asked: Parameters<Shell['run']>) => ReturnType<Shell['run']>,
): (home: string) => ReturnType<typeof sh> {
    return (home) => {
        const shell = sh(home, home);
        return { ...shell, run: async (...asked) => await change(shell, ...asked) };
    };
}

// value: a script as a machine with no program that makes a sum runs it.
function unsummed(word: string): string {
    return word.replaceAll(/sha256sum|shasum -a 256/gu, 'false');
}

async function gathered(input: AsyncIterable<Uint8Array> | Uint8Array): Promise<Buffer> {
    if (input instanceof Uint8Array) {
        return Buffer.from(input);
    }
    const parts: Uint8Array[] = [];
    for await (const one of input) {
        parts.push(one);
    }
    return Buffer.concat(parts);
}

afterAll(cleaned);

// invariant: a copy is the same bytes at both ends, or it is refused with nothing under the final name.
describe('whole', () => {
    test.each(['real', 'sshd'] as const)(
        'every kind of file crosses byte for byte both ways and between machines, alone and in a folder (%s)',
        async (answered) => {
            // Given - a folder of the home that holds one file of each kind
            const c = await copying(answered);
            const box = join(c.mac, 'Projects/a box');
            mkdirSync(join(box, 'inner \u00E9'), { recursive: true });
            for (const [name, bytes] of Object.entries(kinds)) {
                writeFileSync(join(box, name), bytes);
                writeFileSync(join(box, 'inner \u00E9', name), bytes);
            }

            // When - each file, then the folder, goes to a machine, to another one, and back
            for (const name of Object.keys(kinds)) {
                await copied(c, `${box}/${name}`, 'build:~/');
                await copied(c, `build:~/${name}`, 'lab:~/');
                await copied(c, `lab:~/${name}`, `${c.mac}/Downloads`);
            }
            await copied(c, box, 'build:~/');
            await copied(c, 'build:~/a box', 'lab:~/');
            await copied(c, 'lab:~/a box', `${c.mac}/Downloads`);

            // Then - every one is what it was, and nothing was left beside them
            const back = join(c.mac, 'Downloads');
            const altered = [back, join(back, 'a box'), join(back, 'a box/inner \u00E9')].flatMap(
                (folder) =>
                    Object.entries(kinds)
                        .filter(([name, bytes]) => !same(join(folder, name), bytes))
                        .map(([name]) => join(folder, name)),
            );
            const all = [...Object.keys(kinds), 'a box'].toSorted();
            const left = [back, homeOf(c, 'build'), homeOf(c, 'lab')].map((at) => names(at));
            expect([altered, left]).toStrictEqual([[], [all, all, all]]);
        },
        30_000,
    );

    test('a file keeps its bits of permission, without what lets another account write or run it as its owner, and one replaced keeps its own', async () => {
        // Given - a program, a private file and one everybody may write, alone and in a folder
        const c = await copying('real');
        const tools = join(c.mac, 'Projects/tools');
        const modes = { everybody: 0o4777, private: 0o600, program: 0o755, sealed: 0o444 };
        mkdirSync(tools);
        for (const [name, mode] of Object.entries(modes)) {
            writeFileSync(join(tools, name), name);
            chmodSync(join(tools, name), mode);
        }

        // When - each goes to a machine and comes back, alone and in the folder, and the private one over a program
        for (const name of Object.keys(modes)) {
            await copied(c, `${tools}/${name}`, 'build:~/');
            await copied(c, `build:~/${name}`, `${c.mac}/Downloads`);
        }
        await copied(c, tools, 'build:~/');
        await copied(c, 'build:~/tools', `${c.mac}/Downloads`);
        await copied(c, `${tools}/private`, 'build:~/program', true);
        await copied(c, 'build:~/private', `${c.mac}/Downloads/program`, true);

        // Then - the bits are the same everywhere, and what was replaced kept the ones it had
        const kept = ['755', '600', '755', '444'];
        const build = homeOf(c, 'build');
        const back = `${c.mac}/Downloads`;
        const bits = [build, `${build}/tools`, back, `${back}/tools`].map((at) =>
            Object.keys(modes).map((name) => bitsOf(`${at}/${name}`)),
        );
        expect(bits).toStrictEqual([kept, kept, kept, kept]);
    });

    test('a file and a folder of a machine lose on another one what lets another account write or run them', async () => {
        // Given - a file everybody may write, that runs as its owner, alone and in a folder of a machine
        const c = await copying('real');
        const build = homeOf(c, 'build');
        mkdirSync(join(build, 'tools'));
        for (const at of [join(build, 'open'), join(build, 'tools/open')]) {
            writeFileSync(at, 'open');
            chmodSync(at, 0o4777);
        }

        // When - both go to another machine
        await copied(c, 'build:~/open', 'lab:~/');
        await copied(c, 'build:~/tools', 'lab:~/');

        // Then - both may be run by all, and written by their owner alone
        const lab = homeOf(c, 'lab');
        expect([join(lab, 'open'), join(lab, 'tools/open')].map(bitsOf)).toStrictEqual([
            '755',
            '755',
        ]);
    });

    test('a copy to a machine whose bytes are cut or altered on their way writes nothing, and leaves the one there', async () => {
        // Given - a machine that is handed all but the last byte and the sum, or one byte changed, and holds an older file
        const said: unknown[] = [];
        for (const harm of ['cut', 'altered']) {
            const c = await copying(
                between(async (shell, asked, words, input) => {
                    if (input === undefined) {
                        return await shell.run(asked, words);
                    }
                    const whole = await gathered(input);
                    whole[0] = harm === 'altered' ? 1 : (whole[0] ?? 0);
                    const sent = harm === 'cut' ? whole.subarray(0, -65) : whole;
                    return await shell.run(asked, words, new Uint8Array(sent));
                }),
            );
            writeFileSync(join(c.mac, 'Documents/film'), spread(9000));
            writeFileSync(join(homeOf(c, 'build'), 'old'), 'old');

            // When - a file and a folder are copied there, new and over the old one
            for (const [source, destination] of [
                ['Documents/film', 'build:~/film'],
                ['Documents/film', 'build:~/old'],
                ['Projects/site', 'build:~/site'],
                ['Projects/site', 'build:~/old'],
            ] as const) {
                const why = await refusal(
                    async () => await copied(c, `${c.mac}/${source}`, destination, true),
                );
                const wrong = /bytes that came are not|only \d+ of \d+ bytes came/u.exec(why)?.[0];
                said.push(wrong?.replaceAll(/\d+/gu, 'n'));
            }
            said.push(names(homeOf(c, 'build')), textOf(`${homeOf(c, 'build')}/old`));
        }

        // Then - each is refused by what was wrong, no new name appears, and the old file is whole
        const cut = 'only n of n bytes came';
        const altered = 'bytes that came are not';
        expect(said).toStrictEqual([
            ...Array.from({ length: 4 }, () => cut),
            ['old'],
            'old',
            ...Array.from({ length: 4 }, () => altered),
            ['old'],
            'old',
        ]);
    });

    test('a file of a machine cut, altered or gone as it is read is said to have changed, and leaves the one here', async () => {
        // Given - a machine whose second read of a file ends early, answers another byte or finds none, and one that has
        // Given - no program to make a sum
        const said: unknown[] = [];
        for (const harm of ['cut', 'altered', 'gone', 'cut unsummed']) {
            const c = await copying(
                between(async (shell, asked, words, input) => {
                    const own = harm === 'cut unsummed' ? words.map(unsummed) : words;
                    const answer = await shell.run(asked, own, input);
                    if (words.at(-1) !== '1' || answer.output.length < 2) {
                        return answer;
                    }
                    if (harm === 'gone') {
                        return { ...answer, exit: noFile, output: new Uint8Array() };
                    }
                    const output = new Uint8Array(answer.output);
                    output[0] = (output[0] ?? 0) === 1 ? 2 : 1;
                    return {
                        ...answer,
                        output: harm === 'altered' ? output : answer.output.subarray(0, -1),
                    };
                }),
            );
            writeFileSync(join(homeOf(c, 'build'), 'film'), spread(part + 9000));
            writeFileSync(join(c.mac, 'Downloads/old'), 'old');

            // When - it is copied to a new name, then over the old file
            for (const name of ['film', 'old']) {
                const why = await refusal(
                    async () => await copied(c, 'build:~/film', `${c.mac}/Downloads/${name}`, true),
                );
                said.push(/^machine\.[a-z-]+|not a failure/u.exec(why)?.[0]);
            }
            said.push(names(join(c.mac, 'Downloads')), textOf(`${c.mac}/Downloads/old`));
        }

        // Then - it is refused as a file that changed, no failure of the host, and the folder holds the old file alone
        const each = ['machine.source-changed', 'machine.source-changed', ['old'], 'old'];
        expect(said).toStrictEqual([...each, ...each, ...each, ...each]);
    });

    test('a file of this Mac that changes once its copy began is said to have changed, and nothing lands', async () => {
        // Given - a machine, and a file another program writes to as the machine is handed it, at its size and 0.6 ms
        // Given - after its last write, within one millisecond
        const c = await copying(
            between(async (shell, asked, words, input) => {
                if (input !== undefined) {
                    filmed(c, spread(9001).subarray(1), 1_700_000_000.0008);
                }
                return await shell.run(asked, words, input);
            }),
        );
        filmed(c, spread(9000), 1_700_000_000.0002);

        // When - it is copied there
        const why = await refusal(
            async () => await copied(c, `${c.mac}/Documents/film`, 'build:~/film'),
        );

        // Then - it is told as a file that changed, and the machine holds nothing of it
        expect(why).toMatch(/^machine\.source-changed: .*Documents\/film/u);
        expect(names(homeOf(c, 'build'))).toStrictEqual([]);
    });

    test('a name that takes the place while a copy lands is never replaced nor filled', async () => {
        // Given - a machine where a folder, then a file, takes the name once the copy looked and found nothing
        const said: unknown[] = [];
        for (const [source, made] of [
            ['Documents/report.pdf', 'mkdir'],
            ['Projects/site', 'mkdir'],
            ['Documents/report.pdf', 'echo theirs >'],
            ['Projects/site', 'echo theirs >'],
        ] as const) {
            const c = await copying(
                between(async (shell, asked, words, input) => {
                    const raced = words.map((word) =>
                        word.replace('cat >"$t/came"', () => `${made} "$p"; cat >"$t/came"`),
                    );
                    return await shell.run(asked, raced, input);
                }),
            );

            // When - the copy is made without --overwrite
            const why = await refusal(
                async () => await copied(c, `${c.mac}/${source}`, 'build:~/taken'),
            );
            const at = join(homeOf(c, 'build'), 'taken');
            said.push([
                why.split(':')[0],
                names(homeOf(c, 'build')),
                names(at),
                bytesOf(at).length,
            ]);
        }

        // Then - it is refused, and what took the name is as it was made
        expect(said).toStrictEqual([
            ['machine.exists', ['taken'], [], 0],
            ['machine.exists', ['taken'], [], 0],
            ['machine.exists', ['taken'], [], 7],
            ['machine.exists', ['taken'], [], 7],
        ]);
    });
});
