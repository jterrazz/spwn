import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { cleaned, copying, names, text } from '../../../__tests__/machine/copying.ts';
import type { Copying } from '../../../__tests__/machine/copying.ts';
import { sh } from '../../../__tests__/machine/shell.adapter.ts';
import type { Said } from '../../../internal/application/gateway/guest.ts';
import { sweeper } from '../../../internal/domain/leftovers.ts';
import { reader, writer } from '../../../internal/domain/scripts.ts';

// value: a machine whose connection falls silent for good: every command that runs in it ends there, and each one
// asked after, until it is `back`, and all is well from then on; `closed` counts how many times each connection was let
// go of.
class Dying {
    readonly closed: number[] = [];
    back = false;
    readonly #gone = new AbortController();

    die = (): void => {
        this.#gone.abort();
    };

    get dead(): boolean {
        return this.#gone.signal.aborted && !this.back;
    }

    async silence(): Promise<Said> {
        const { promise, reject } = Promise.withResolvers<Said>();
        const end = (): void => {
            reject(new Error('it stopped answering'));
        };
        this.#gone.signal.addEventListener('abort', end, { once: true });
        if (this.dead) {
            end();
        }
        return await promise;
    }
}

type Moments = {
    readonly read?: () => void;
    readonly swept?: (home: string) => void;
    readonly written?: (home: string, id: string) => void;
};

// value: the machines of a copy, the ones of `dying` lost for good when it says so, and what happens at each moment.
async function lost(dying: Dying, moments: Moments): Promise<Copying> {
    return await copying((home) => {
        const shell = sh(home, home);
        const at = dying.closed.push(0) - 1;
        return {
            asked: shell.asked,
            close: async () => {
                dying.closed[at] = (dying.closed[at] ?? 0) + 1;
                await shell.close();
            },
            run: async (context, words, input) => {
                if (dying.back) {
                    return await shell.run(context, words, input);
                }
                if (words[2] === writer && moments.written !== undefined) {
                    moments.written(home, words[10] ?? '');
                    return await dying.silence();
                }
                if (words[2] === reader && moments.read !== undefined) {
                    moments.read();
                }
                if (words[2] === sweeper && moments.swept !== undefined) {
                    const swept = dying.dead ? undefined : await shell.run(context, words, input);
                    moments.swept(home);
                    return swept ?? (await dying.silence());
                }
                return dying.dead ? await dying.silence() : await shell.run(context, words, input);
            },
        };
    });
}

function half(home: string, id: string): void {
    mkdirSync(join(home, `.spwn-copy.${id}`));
    writeFileSync(join(home, `.spwn-copy.${id}`, 'came'), 'the re');
}

async function said(c: Copying, context: Context, source: string, destination: string) {
    try {
        await c.copier.copy(context, { destination, overwrite: 'true', source });
        return 'copied';
    } catch (error) {
        return error instanceof Error ? error.message : '';
    }
}

function count(all: string, word: string): number {
    return all.split(word).length - 1;
}

// value: when a machine is lost as its copy is cancelled: once the person left, before they did, or once it had
// answered that nothing was left there.
const orders: Readonly<Record<string, (dying: Dying, cancel: () => void) => Moments>> = {
    'after the cancel': (dying, cancel) => ({
        written: (home, id) => {
            half(home, id);
            cancel();
            dying.die();
        },
    }),
    'before the cancel': (dying, cancel) => ({
        swept: cancel,
        written: (home, id) => {
            half(home, id);
            dying.die();
        },
    }),
    'once it was swept': (dying, cancel) => {
        let own = '';
        return {
            swept: (home) => {
                if (!dying.dead) {
                    half(home, own);
                    dying.die();
                }
            },
            written: (_, id) => {
                own = id;
                cancel();
            },
        };
    },
};

afterAll(cleaned);

// invariant: a copy whose machine is lost as its person cancels ends once, in one sentence that is true of both: nobody
// knows whether it took its place, and what may remain there is said, and removed by the next copy.
describe('lost', () => {
    test.each(Object.keys(orders))(
        'a copy into a machine lost %s is told as unknown, once, and the next copy cleans after it',
        async (order) => {
            // Given - a file there, and a copy over it whose machine is lost beside the cancel
            const [context, cancel] = withCancel(background());
            const dying = new Dying();
            const c = await lost(dying, orders[order]?.(dying, cancel) ?? {});
            const home = c.homes.get('build') ?? '';
            writeFileSync(join(home, 'report.pdf'), 'the old one\n');

            // When - it ends, then the machine is back and the same file is copied again
            const [source, destination] = [`${c.mac}/Documents/report.pdf`, 'build:report.pdf'];
            const told = await said(c, context, source, destination);
            const kept = text(join(home, 'report.pdf'));
            const closed = [...dying.closed];
            dying.back = true;
            const next = await said(c, background(), source, destination);

            // Then - one sentence says it, the old file was whole, and the connection was let go of once
            expect(told).toStartWith('machine.copy-unknown: build:report.pdf; ');
            expect([count(told, 'machine.'), count(told, 'may remain')]).toStrictEqual([1, 1]);
            expect([kept, closed]).toStrictEqual(['the old one\n', [1]]);
            expect([next, names(home), text(join(home, 'report.pdf'))]).toStrictEqual([
                'copied',
                ['report.pdf'],
                'the report\n',
            ]);
        },
    );

    test('a copy out of a machine lost as its person cancels is told as cancelled, and this Mac is as it was', async () => {
        // Given - a file of that name on this Mac, and a machine lost as its file is read and the copy cancelled
        const [context, cancel] = withCancel(background());
        const dying = new Dying();
        const c = await lost(dying, {
            read: () => {
                cancel();
                dying.die();
            },
        });
        writeFileSync(join(c.homes.get('build') ?? '', 'report.pdf'), 'new');
        writeFileSync(join(c.mac, 'Downloads/report.pdf'), 'old');

        // When - it is copied over it
        const told = await said(c, context, 'build:report.pdf', `${c.mac}/Downloads/report.pdf`);

        // Then - one sentence says it, and nothing stands beside the old file
        expect(told).toStartWith('machine.copy-cancelled: ');
        expect(count(told, 'machine.')).toBe(1);
        expect([names(join(c.mac, 'Downloads')), dying.closed]).toStrictEqual([
            ['report.pdf'],
            [1],
        ]);
        expect(text(join(c.mac, 'Downloads/report.pdf'))).toBe('old');
    });
});
