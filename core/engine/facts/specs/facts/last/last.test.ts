import { background } from '../../../../../kernel/confirmation/context.ts';
import { drawing } from '../__setup__/chance.ts';
import { settled } from '../__setup__/clock.ts';
import { Desk, failing, slow } from '../__setup__/desk.ts';

const context = background();

// value: a read of the engine's own over what the proof says is true of each cup, held back while `held`.
class Cupboard {
    failure: Error | undefined;
    held = false;
    reads = 0;
    readonly truth = new Map([['red', 'whole']]);
    readonly word: (key: string) => Promise<string>;
    readonly #waits: (() => void)[] = [];

    constructor(desk: Desk, after: readonly string[] = ['cups.*'], name = 'cups.cracked') {
        const last = desk.last({
            fresh: { after, most: 60 },
            name,
            read: async (_context, key) => {
                this.reads += 1;
                const said = this.truth.get(key) ?? '';
                if (this.held) {
                    await new Promise<void>((resolve) => {
                        this.#waits.push(resolve);
                    });
                }
                if (this.failure !== undefined) {
                    throw this.failure;
                }
                return said;
            },
        });
        this.word = async (key) => await last(context, key);
    }

    async release(): Promise<void> {
        for (const go of this.#waits.splice(0)) {
            go();
        }
        await settled();
    }
}

describe('last', () => {
    test('hands the word it has while a new one is read, and says when that differs', async () => {
        // Given - a word read once, then an act that changes the truth, and a slow read
        const desk = new Desk();
        const cupboard = new Cupboard(desk);
        await cupboard.word('red');
        cupboard.held = true;
        desk.act(() => {
            cupboard.truth.set('red', 'cracked');
        });

        // When - it is asked while it is read again, then after
        const during = await cupboard.word('red');
        await cupboard.release();
        const later = await cupboard.word('red');

        // Then - nobody waited, and what changed was told once
        expect([during, later, cupboard.reads]).toStrictEqual(['whole', 'cracked', 2]);
        expect(desk.changed).toStrictEqual([
            { first: true, name: 'cups.cracked', own: true },
            { first: false, name: 'cups.cracked', own: true },
        ]);
    });

    test('keeps the word through a read that fails, and says the failure of a first one', async () => {
        // Given - one cup read well, then every read failing
        const desk = new Desk();
        const cupboard = new Cupboard(desk);
        await cupboard.word('red');
        cupboard.failure = slow.of('the cupboard');
        desk.act(() => undefined);
        await cupboard.word('red');
        await settled();

        // Then - it still says its word, and a cup never read says why
        const red = await cupboard.word('red');
        const blue = await failing(cupboard.word('blue'));
        expect(red).toBe('whole');
        expect(blue).toContain('the cupboard');
    });

    test('reads nothing while its word is young and no act touched it', async () => {
        // Given - a word, asked again within its minute, after an act on something else
        const desk = new Desk();
        const cupboard = new Cupboard(desk);
        await cupboard.word('red');
        desk.acting('plates.wash')();
        await desk.clock.pass(59_000);
        await cupboard.word('red');
        const young = cupboard.reads;
        await desk.clock.pass(2000);
        await cupboard.word('red');

        // Then - it is read again past its minute alone
        expect([young, cupboard.reads]).toStrictEqual([1, 2]);
    });

    test('has the answer of a call that names it read again', async () => {
        // Given - a list that stands on the word, looked at
        const desk = new Desk({ fresh: { after: ['cups.cracked'], most: 60 } });
        const cupboard = new Cupboard(desk);
        await cupboard.word('red');
        const watched = desk.watch();
        await desk.clock.pass(200);
        const { reads } = desk;
        cupboard.truth.set('red', 'cracked');
        desk.act(() => undefined);
        await cupboard.word('red');
        await desk.clock.pass(200);

        // Then - it was read once more, when the word changed
        expect(desk.reads - reads).toBe(1);
        watched.leave();
        await watched.ended;
    });

    test('a read that keeps what it found has the answer that names it read again', async () => {
        // Given - a list that names `cups.count`, which is no act, looked at
        const desk = new Desk({ fresh: { after: ['cups.count'], most: 60 } });
        const watched = desk.watch();
        await desk.clock.pass(200);
        await desk.count();
        await desk.clock.pass(200);

        // Then - it was read once more
        expect(desk.reads).toBe(2);
        watched.leave();
        await watched.ended;
    });

    // invariant: a need stands on several words, each read behind whoever asks. Whatever crosses, it ends on the truth,
    // never leaves while the truth holds it, and is told nothing twice.
    test.each(Array.from({ length: 200 }, (_, seed) => seed + 1))(
        'a need that stands on three words ends on the truth and never flickers, seed %d',
        async (seed) => {
            // Given - three words over reads held back, one of which is always cracked, and who tells the need
            const draw = drawing(seed);
            const desk = new Desk();
            const cupboards = ['red', 'blue', 'green'].map((key) => {
                const one = new Cupboard(desk, [`${key}.*`], `${key}.cracked`);
                one.truth.set('it', key === 'red' ? 'cracked' : 'whole');
                return one;
            });
            const need = async (): Promise<string> => {
                const words = cupboards.map(async (one) => await one.word('it'));
                const said = await Promise.all(words);
                return said.join(' ');
            };
            const told = [await need()];
            const tell = async (): Promise<void> => {
                const said = await need();
                if (said !== told.at(-1)) {
                    told.push(said);
                }
            };
            for (let step = 0; step < 60; step += 1) {
                const at = draw(3);
                const held = draw(2) === 0;
                const failure = draw(4) === 0 ? slow.of('it') : undefined;
                const ended = desk.acting(`${['red', 'blue', 'green'][at] ?? ''}.wash`);
                for (const one of cupboards.slice(at, at + 1)) {
                    Object.assign(one, { failure, held });
                    one.truth.set('it', at === 0 || draw(2) === 0 ? 'cracked' : 'whole');
                }
                ended();
                await tell();
                await cupboards[draw(3)]?.release();
            }

            // When - every read is let go and answers, and the need is read after each change
            for (const one of cupboards) {
                one.held = false;
                one.failure = undefined;
            }
            for (let turn = 0; turn < 4; turn += 1) {
                for (const one of cupboards) {
                    await one.release();
                }
                await desk.clock.pass(61_000);
                await tell();
                await settled();
            }
            await tell();

            // Then - the last thing told is the truth, and the cup that was cracked all along was never said whole
            expect(told.at(-1)).toBe(cupboards.map((one) => one.truth.get('it')).join(' '));
            expect(told.filter((said) => !said.startsWith('cracked'))).toStrictEqual([]);
        },
    );
});
