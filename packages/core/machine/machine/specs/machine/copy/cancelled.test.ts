import { mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { cleaned, copying, names, text } from '../../../__tests__/machine/copying.ts';
import type { Copying } from '../../../__tests__/machine/copying.ts';
import { Host } from '../../../__tests__/machine/host.adapter.ts';
import { sh } from '../../../__tests__/machine/shell.adapter.ts';
import { Copier } from '../../../internal/application/copy.ts';
import { halting } from '../../../internal/application/halted.ts';
import { Machines } from '../../../internal/application/machines.ts';
import { sweeper } from '../../../internal/domain/leftovers.ts';
import { unshared } from '../../../internal/domain/machine.ts';
import { reader } from '../../../internal/domain/scripts.ts';

type Changes = readonly (readonly [from: string, to: string])[];

// value: a machine whose scripts say `now` in its home at the point given, and wait there a second.
function pausing(before: string): Changes {
    return [[before, `: >"$HOME/now"; sleep 1\n${before}`]];
}

// value: a machine that writes in its home what a folder holds each time it is put on the disk.
const flushing: Changes = [
    ['sync -f "$1" 2>/dev/null || sync;', '{ echo flushed; ls -a "$1"; } >>"$HOME/disk";'],
];

// value: the places a copy with nothing before it looks at.
const looked: ReadonlyMap<string, string | undefined> = new Map();

async function guestsOf(changes: Changes, ended = (_: readonly string[]) => {}): Promise<Copying> {
    return await copying((root) => {
        const shell = sh(root, root);
        return {
            ...shell,
            run: async (context, words, input) => {
                const changed = words.map((word) => {
                    let said = word;
                    for (const [from, to] of changes) {
                        said = said.replaceAll(from, () => to);
                    }
                    return said;
                });
                const said = await shell.run(context, changed, input);
                ended(words);
                return said;
            },
        };
    });
}

async function copied(c: Copying, context: Context, source: string, destination: string) {
    try {
        const done = await c.copier.copy(context, { destination, overwrite: 'true', source });
        return done.note ?? 'copied';
    } catch (error) {
        return error instanceof Error ? error.message : '';
    }
}

async function until(at: string): Promise<void> {
    for (let beat = 0; beat < 200 && !names(at).includes('now'); beat += 1) {
        await Bun.sleep(20);
    }
}

function home(c: Copying): string {
    return c.homes.get('build') ?? '';
}

// value: a file that comes slowly, a byte at a time.
async function* slow(): AsyncGenerator<Uint8Array> {
    for (let beat = 0; beat < 300; beat += 1) {
        await Bun.sleep(5);
        yield new Uint8Array(1);
    }
}

// value: a file in so many parts, each its own bytes.
async function* parted(count: number): AsyncGenerator<Uint8Array> {
    for (let at = 0; at < count; at += 1) {
        await Bun.sleep(1);
        yield new Uint8Array(1024);
    }
}

// value: this Mac, whose person leaves at the very moment what was copied stands whole on it.
function leftOnceLanded(c: Copying, leave: () => void): void {
    const pour = c.files.pour.bind(c.files);
    const unpack = c.files.unpack.bind(c.files);
    Object.assign(c.files, {
        pour: async (...asked: Parameters<typeof pour>) => {
            await pour(...asked);
            leave();
        },
        unpack: async (...asked: Parameters<typeof unpack>) => {
            await unpack(...asked);
            leave();
        },
    });
}

// value: what the machine held at its last flush, by name.
function onDisk(c: Copying): string {
    return (
        text(join(home(c), 'disk'))
            .split('flushed\n')
            .at(-1) ?? ''
    );
}

afterAll(cleaned);

// invariant: a copy its person cancelled never replaces what was there after they left; one that had begun to take its
// place ends, and is told as done.
describe('cancelled', () => {
    test('a copy into a machine cancelled before it takes its place leaves the old file and nothing beside it', async () => {
        // Given - a file there, and a copy over it that waits once its bytes came
        const c = await guestsOf(pausing('summed "$t/came"'));
        writeFileSync(join(home(c), 'report.pdf'), 'the old one\n');
        const [context, cancel] = withCancel(background());
        const copy = copied(c, context, `${c.mac}/Documents/report.pdf`, 'build:report.pdf');
        await until(home(c));

        // When - the person cancels
        cancel();
        const said = await copy;
        const at = home(c);
        const { here } = await c.copies.of(background(), 'build');

        // Then - it is told as cancelled, the old file is whole, and no mark nor folder of it stays
        expect(said).toStartWith('machine.copy-cancelled: build:report.pdf');
        expect([names(at), text(join(at, 'report.pdf')), here]).toStrictEqual([
            ['now', 'report.pdf'],
            'the old one\n',
            [],
        ]);
    });

    test('a copy cancelled once names move goes to its end, and says that it is done', async () => {
        // Given - a folder there, and a copy over it that waits as it takes the name
        const c = await guestsOf(pausing('if [ "$3" = keep ]; then\n  o='));
        mkdirSync(join(home(c), 'site'));
        const [context, cancel] = withCancel(background());
        const copy = copied(c, context, `${c.mac}/Projects/site`, 'build:.');
        await until(home(c));

        // When - the person cancels
        cancel();
        const said = await copy;
        const at = home(c);

        // Then - the new folder is there whole, and it is said
        expect(said).toBe('it had already taken its place when it was cancelled, so it is done');
        expect(text(join(at, 'site/index.html'))).toBe('<p>site</p>\n');
        expect(names(at)).toStrictEqual(['now', 'site']);
    });

    test.each([
        ['report.pdf', 'Downloads/report.pdf'],
        ['site', 'Downloads'],
    ])(
        'a copy of %s out of a machine cancelled as it came leaves this Mac as it was',
        async (from, to) => {
            // Given - a file and a folder there, and what holds their names on this Mac
            const [context, cancel] = withCancel(background());
            const c = await guestsOf([], (words) => {
                if (words[2] === reader) {
                    cancel();
                }
            });
            mkdirSync(join(home(c), 'site'));
            mkdirSync(join(c.mac, 'Downloads/site'));
            writeFileSync(join(home(c), 'site/index.html'), 'new');
            writeFileSync(join(home(c), 'report.pdf'), 'new');
            writeFileSync(join(c.mac, 'Downloads/site/index.html'), 'old');
            writeFileSync(join(c.mac, 'Downloads/report.pdf'), 'old');

            // When - its bytes came, and the person cancelled
            const said = await copied(c, context, `build:${from}`, `${c.mac}/${to}`);

            // Then - what was there is whole, with nothing beside it
            expect(said).toStartWith('machine.copy-cancelled: ');
            expect([
                names(join(c.mac, 'Downloads')),
                text(join(c.mac, 'Downloads/site/index.html')),
                text(join(c.mac, 'Downloads/report.pdf')),
            ]).toStrictEqual([['report.pdf', 'site'], 'old', 'old']);
        },
    );

    test.each(['site', 'report.pdf'])(
        'a copy of %s cancelled as it stands beside the folder it replaces takes no place',
        async (name) => {
            // Given - a folder of that name on this Mac, and a person who cancels once the new one came whole
            const [context, cancel] = withCancel(background());
            const c = await guestsOf([]);
            mkdirSync(join(home(c), 'site'));
            writeFileSync(join(home(c), 'site/index.html'), 'new');
            writeFileSync(join(home(c), 'report.pdf'), 'new');
            mkdirSync(join(c.mac, 'Downloads', name));
            writeFileSync(join(c.mac, 'Downloads', name, 'index.html'), 'old');
            leftOnceLanded(c, cancel);

            // When - it is copied over the folder
            const said = await copied(c, context, `build:${name}`, `${c.mac}/Downloads`);

            // Then - the old one is whole, with nothing beside it
            expect(said).toStartWith('machine.copy-cancelled: ');
            expect([
                names(join(c.mac, 'Downloads')),
                text(join(c.mac, 'Downloads', name, 'index.html')),
            ]).toStrictEqual([[name], 'old']);
        },
    );

    test('what a machine is sent ends as the person cancels, and what it answers is heard', async () => {
        // Given - a machine that reads its input to its end, and a file that comes slowly
        const [context, cancel] = withCancel(background());
        const shell = {
            close: async () => {
                await Promise.resolve();
            },
            run: async (
                _: Context,
                words: readonly string[],
                input?: AsyncIterable<Uint8Array> | Uint8Array,
            ) => {
                let exit = 0;
                if (words[2] !== sweeper) {
                    for await (const one of input ?? []) {
                        exit += Number(one instanceof Uint8Array);
                        cancel();
                    }
                }
                return { errors: '', exit, output: new Uint8Array() };
            },
        };
        const mark = { ended: [], gone: shell.close, id: '0'.repeat(24), looked, others: [] };

        // When - the person cancels at its first part
        const to = { machine: 'build', path: 'report.pdf' };
        const said = await halting(context, { mark, shell }, to, { input: slow(), words: ['sh'] });

        // Then - no other part was sent
        expect(said.exit).toBe(1);
    });

    test('a part sent to a machine is let go before the copy ends', async () => {
        // Given - a machine that takes a hundred parts and says how many are still held at the last
        const kept: WeakRef<Uint8Array>[] = [];
        const shell = {
            close: async () => {
                await Promise.resolve();
            },
            run: async (
                _: Context,
                _words: readonly string[],
                input?: AsyncIterable<Uint8Array> | Uint8Array,
            ) => {
                for await (const one of input ?? []) {
                    kept.push(new WeakRef(one instanceof Uint8Array ? one : new Uint8Array()));
                }
                Bun.gc(true);
                const exit = kept.filter((one) => one.deref() !== undefined).length;
                return { errors: '', exit, output: new Uint8Array() };
            },
        };
        const mark = { ended: [], gone: shell.close, id: '0'.repeat(24), looked, others: [] };

        // When - they are sent
        const to = { machine: 'build', path: 'report.pdf' };
        const input = parted(100);
        const said = await halting(background(), { mark, shell }, to, { input, words: ['sh'] });

        // Then - next to none was
        expect(kept).toHaveLength(100);
        expect(said.exit).toBeLessThan(10);
    });

    test('what a copy took away is off the disk before the copy is done', async () => {
        // Given - a machine that says what it puts on the disk
        const c = await guestsOf(flushing);

        // When - a folder is copied in, then out
        const context = background();
        const said = [
            await copied(c, context, `${c.mac}/Projects/site`, 'build:.'),
            onDisk(c),
            await copied(c, context, 'build:site', `${c.mac}/Downloads`),
        ];
        const flushed = text(join(home(c), 'disk')).split('flushed\n');

        // Then - its last flush holds what landed and no folder of a copy
        expect([said[0], said[2]]).toStrictEqual(['copied', 'copied']);
        expect(said[1]).toContain('site');
        expect(said[1]).not.toContain('.spwn-copy');
        expect(flushed.length).toBeGreaterThan(2);
    });

    test('a link in a folder of a machine refuses it in one sentence', async () => {
        // Given - a folder that holds a link
        const c = await copying('real');
        mkdirSync(join(home(c), 'site'));
        symlinkSync('/etc/hosts', join(home(c), 'site/hosts'));

        // When - it is copied out
        let refused: unknown;
        try {
            const input = {
                destination: `${c.mac}/Downloads`,
                overwrite: '',
                source: 'build:site',
            };
            await c.copier.copy(background(), input);
        } catch (error) {
            refused = error;
        }

        // Then - its kind is said once, with the machine, the folder and the link
        expect(String(refused).split('machine.bad-path')).toHaveLength(2);
        expect(String(refused)).toContain('build:site');
        expect(String(refused)).toContain('hosts');
    });

    test('a machine that stopped as a copy dialed it is told as stopped, and first', async () => {
        // Given - a machine that stops as it is dialed
        const c = await copying('real');
        const host = new Host({ name: 'build', state: 'running' });
        const guests = {
            ...c.guests,
            dial: async (context: Context) => {
                await host.stop(context, 'build');
                throw new Error('no route to it');
            },
        };
        const { home: mac, marks, project } = c.copier;
        const machines = new Machines({ host, pages: [], unshared });
        const copier = new Copier({ guests, home: mac, machines, marks, project });
        const input = {
            destination: 'build:a',
            overwrite: '',
            source: `${c.mac}/Documents/report.pdf`,
        };

        // Then - the refusal is of a machine that is not running
        const refused = await copier.copy(background(), input).catch(String);
        expect(refused).toStartWith('FailureError: machine.not-running: build');
    });
});
