import { asLook } from '../../../../../kernel/confirmation/context.ts';
import { context } from '../../../__tests__/environment/plan.ts';
import { Recorded, thrown } from '../../../__tests__/environment/runner.adapter.ts';
import { file, judging } from '../../../__tests__/typed/clone/objects.ts';
import { found } from '../../../__tests__/typed/repository.ts';
import { clone, errForeign } from '../../../composition.ts';
import type { Judge, Standing } from '../../../composition.ts';
import type { Ran } from '../../../contract/local.ts';

const look = asLook(context);

const at = '/work/fleet';
const [first, second] = ['a'.repeat(40), 'b'.repeat(40)];
const main = 'refs/heads/main';

const git = `${at}/.git/`;
const above = 'refs/heads';
const whole = /^[0-9a-f]{40}$/u;

// value: the files of a clone that say its HEAD, by their path below its `.git`, each write a mark of its own as on a
// disk whose clock tells any two apart, or, `undated`, a mark of its words alone; git reads them when it runs, and
// `moves` are made as the step of their number begins, a step one read of those files or one end of a run of git.
class Moving {
    readonly moves = new Map<number, () => void>();
    readonly git = new Recorded({ git: () => this.#answer() });
    said: string | undefined;
    steps = 0;
    readonly told: Record<string, Standing> = {};
    readonly unread = new Set<string>();
    #marks = 0;
    readonly #files = new Map<string, { readonly mark: string; readonly words: string }>();

    readonly #undated: boolean;

    constructor(words: Readonly<Record<string, string>>, undated = false) {
        this.#undated = undated;
        this.#files.set(above, { mark: '', words: '' });
        this.lay(words);
    }

    lay(words: Readonly<Record<string, string | undefined>>): void {
        for (const [path, said] of Object.entries(words)) {
            this.write(path, said);
        }
    }

    write(path: string, words: string | undefined): void {
        this.#marks += 1;
        const mark = this.#undated ? `of ${words ?? ''}` : String(this.#marks);
        if (path.startsWith(`${above}/`)) {
            this.#files.set(above, { mark: this.#undated ? '' : mark, words: '' });
        }
        if (words === undefined) {
            this.#files.delete(path);
        } else {
            this.#files.set(path, { mark, words });
        }
    }

    // value: the commit git says of the HEAD as its files stand.
    commit(): string {
        const words = this.#files.get('HEAD')?.words.trim() ?? '';
        if (whole.test(words)) {
            return words;
        }
        const ref = words.slice('ref: '.length);
        const packed = this.#files.get('packed-refs')?.words.split('\n') ?? [];
        const line = packed.find((one) => one.endsWith(` ${ref}`));
        return (this.#files.get(ref)?.words ?? line ?? '').slice(0, 40);
    }

    judge(): Judge {
        const sound = judging(this.told);
        return {
            ...sound,
            settled: async (path) => {
                const held = this.#read(path);
                return await Promise.resolve(this.unread.has(path) ? undefined : held?.mark);
            },
            stand: async (path) => {
                if (path === `${git}${above}` || !path.startsWith(`${git}${above}/`)) {
                    return await sound.stand(path);
                }
                const held = this.#read(path);
                const stands = held !== undefined || this.unread.has(path);
                return await Promise.resolve(stands ? file : undefined);
            },
            text: async (path) => await Promise.resolve(this.#read(path)?.words),
        };
    }

    #step(): void {
        this.moves.get(this.steps)?.();
        this.steps += 1;
    }

    #read(path: string): undefined | { readonly mark: string; readonly words: string } {
        this.#step();
        return this.#files.get(path.slice(git.length));
    }

    #answer(): Ran {
        this.#step();
        const output = `${this.said ?? this.commit()}\n`;
        this.#step();
        return { errors: '', exit: 0, output };
    }
}

// value: the runs of git a clone was asked.
function runs({ git: asked }: Moving): number {
    return asked.asked().length;
}

const onMain = `ref: ${main}\n`;
const onOther = 'ref: refs/heads/other\n';
const packed = `${first} ${main}\n${second} refs/heads/other\n`;
const loose = { HEAD: onMain, [main]: `${first}\n`, 'refs/heads/other': `${second}\n` };

function typedOf(files: Moving): ReturnType<typeof clone> {
    return clone(files.git, found, '/home', files.judge());
}

// value: each way a clone stands, and a move of its HEAD from the first commit to the second, and back.
const ways = [
    ['a commit', { HEAD: `${first}\n` }, { HEAD: `${second}\n` }, { HEAD: `${first}\n` }],
    ['a branch it leaves', loose, { HEAD: onOther }, { HEAD: onMain }],
    ['a branch that moves', loose, { [main]: `${second}\n` }, { [main]: `${first}\n` }],
    [
        'a packed branch it leaves',
        { HEAD: onMain, 'packed-refs': packed },
        { HEAD: onOther },
        { HEAD: onMain },
    ],
    [
        'a packed branch that moves',
        { HEAD: onMain, 'packed-refs': packed },
        { [main]: `${second}\n` },
        { [main]: undefined },
    ],
    [
        'a packed branch packed again',
        { HEAD: onMain, 'packed-refs': packed },
        { 'packed-refs': `${second} ${main}\n` },
        { 'packed-refs': packed },
    ],
] as const;

describe('headed', () => {
    test.each(ways)('a look asks git once for a HEAD on %s', async (_name, words) => {
        // Given - a clone that stands so
        const files = new Moving(words);
        const typed = typedOf(files);

        // When - two looks read its HEAD
        const read = [await typed.head(look, at), await typed.head(look, at)];

        // Then - git ran once
        expect([read, runs(files)]).toStrictEqual([[first, first], 1]);
    });

    // invariant: a person's yes is given to the commit a plan read, so a plan, its mark and the act each ask git.
    test('what is not a look asks git again though a look kept the commit', async () => {
        // Given - a clone whose HEAD a look read
        const files = new Moving(loose);
        const typed = typedOf(files);
        await typed.head(look, at);

        // When - it is read twice for a plan, then by a look
        await typed.head(context, at);
        await typed.head(context, at);
        const asked = runs(files);
        await typed.head(look, at);

        // Then - git ran for each but the look
        expect([asked, runs(files)]).toStrictEqual([3, 3]);
    });

    // invariant: a HEAD that moves while it is read, wherever the move falls, there and back or for good, never leaves a
    // look the commit of another moment.
    test.each(ways)(
        'a HEAD on %s that moves at any step of a read is said right by the next',
        async (_name, words, there, back) => {
            // Given - how many steps a read of that HEAD takes
            const still = new Moving(words);
            await typedOf(still).head(look, at);
            const steps = Array.from({ length: still.steps + 1 }, (_one, step) => step);

            // When - it leaves at each step, and comes back at each later one, or never
            const wrong: string[] = [];
            for (const from of steps) {
                for (const to of [...steps.filter((step) => step > from), Infinity]) {
                    const files = new Moving(words);
                    const typed = typedOf(files);
                    files.moves.set(from, () => {
                        files.lay(there);
                    });
                    files.moves.set(to, () => {
                        files.lay(back);
                    });
                    await typed.head(look, at);
                    files.moves.clear();
                    if ((await typed.head(look, at)) !== files.commit()) {
                        wrong.push(`${String(from)} to ${String(to)}`);
                    }
                }
            }

            // Then - the next look says the commit git says
            expect(steps.length).toBeGreaterThan(4);
            expect(wrong).toStrictEqual([]);
        },
    );

    // invariant: where no date tells a move, what the files said once git answered still does: a commit said of a HEAD
    // that had moved by then is not kept for the one that comes back.
    test.each(ways)(
        'a HEAD on %s that moved as git answered is not kept, on a disk that dates nothing',
        async (_name, words, there, back) => {
            // Given - a clone on such a disk, whose HEAD leaves at a step of the read
            const still = new Moving(words, true);
            await typedOf(still).head(look, at);
            const wrong: number[] = [];
            for (let from = 0; from <= still.steps; from += 1) {
                const files = new Moving(words, true);
                const typed = typedOf(files);
                files.moves.set(from, () => {
                    files.lay(there);
                });

                // When - it comes back once the read ended
                await typed.head(look, at);
                files.moves.clear();
                files.lay(back);
                if ((await typed.head(look, at)) !== first) {
                    wrong.push(from);
                }
            }

            // Then - the next look says the commit it came back to
            expect(wrong).toStrictEqual([]);
        },
    );

    test.each(ways)('a HEAD on %s is asked again once it moved', async (_name, words, there) => {
        // Given - a clone whose HEAD a look read
        const files = new Moving(words);
        const typed = typedOf(files);
        await typed.head(look, at);

        // When - it moves
        files.lay(there);

        // Then - the next look says so
        const said = await typed.head(look, at);
        expect(said).toBe(second);
    });

    test.each([
        ['a path that climbs', { ...loose, HEAD: 'ref: refs/../../secret\n' }],
        ['a branch that names another', { ...loose, [main]: onOther }],
        ['a branch neither a file nor packed', { HEAD: onMain }],
    ])('a HEAD on %s is asked of git each time', async (_name, words) => {
        // Given - a clone whose HEAD its files do not say plainly
        const files = new Moving(words);
        files.said = first;
        const typed = typedOf(files);

        // When - two looks read it
        await typed.head(look, at);
        await typed.head(look, at);

        // Then - git ran twice
        expect(runs(files)).toBe(2);
    });

    test.each(['HEAD', main, 'packed-refs', 'refs/heads'])(
        'a HEAD is asked of git each time while %s changed of late or is a link',
        async (path) => {
            // Given - a clone on a branch, packed when the file of the branch is not the one in doubt
            const files = new Moving({
                HEAD: onMain,
                'packed-refs': packed,
                ...(path === 'HEAD' ? { [main]: `${first}\n` } : {}),
            });
            files.unread.add(`${at}/.git/${path}`);
            const typed = typedOf(files);

            // When - two looks read it
            await typed.head(look, at);
            await typed.head(look, at);

            // Then - git ran twice
            expect(runs(files)).toBe(2);
        },
    );

    test('a commit git says that the branch does not name is not kept', async () => {
        // Given - a clone on a branch, where git says another commit than its file
        const files = new Moving(loose);
        files.said = second;
        const typed = typedOf(files);
        await typed.head(look, at);

        // When - git says the branch's own
        files.said = undefined;
        const said = await typed.head(look, at);

        // Then - it was asked again
        expect(said).toBe(first);
    });

    // invariant: what was kept of a HEAD opens its clone to nobody: the clone is judged before each answer.
    test('a HEAD kept is refused once its clone is written by others, and git is not run', async () => {
        // Given - a clone whose HEAD a look read, then whose configuration others may write
        const files = new Moving(loose);
        const typed = typedOf(files);
        await typed.head(look, at);
        files.told[`${at}/.git/config`] = { ...file, mode: 0o666 };

        // When - a look reads it again
        const refused = await thrown(async () => await typed.head(look, at));

        // Then - it is refused as a clone that is not its user's alone
        expect([refused, runs(files)]).toStrictEqual([errForeign, 1]);
    });
});
