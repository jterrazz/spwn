import { background } from '../../../../../kernel/confirmation/context.ts';
import { Desk } from '../../../__tests__/facts/desk.ts';

// value: a word made of two parts, each read by a program of its own, and which acts touch which.
class Shelf {
    readonly ran: string[] = [];
    readonly truth: Record<string, string> = { cup: 'dirty', plate: 'whole' };
    readonly #kept: Record<string, string> = {};
    readonly #last;

    constructor(desk: Desk) {
        this.#last = desk.last({
            fresh: { after: ['shelves.*'], most: 60 },
            name: 'shelf.found',
            read: async (_context, _key, acts) => {
                for (const part of acts === undefined ? ['cup', 'plate'] : ['cup']) {
                    this.ran.push(part);
                    this.#kept[part] = this.truth[part] ?? '';
                }
                return await Promise.resolve({ said: Object.values(this.#kept).join(' ') });
            },
            settledBy: ['cups.wash'],
        });
    }

    async word(key: string): Promise<string> {
        const word = await this.#last(background(), key);
        return 'failure' in word ? word.failure.message : word.said.said;
    }
}

describe('settled', () => {
    // invariant: an act that settles a part of what was read never has the whole read again, and nobody is handed what it
    // ended once it answered.
    test('an act has its part alone read again before it answers, on its machine alone', async () => {
        // Given - what was read of two machines
        const desk = new Desk();
        const shelf = new Shelf(desk);
        await shelf.word('dev\n1');
        await shelf.word('lab\n2');
        shelf.ran.length = 0;

        // When - an act on one of them ends well
        const ended = desk.acting('cups.wash');
        shelf.truth.cup = 'clean';
        await desk.settle('cups.wash', '\n1');
        const before = [...shelf.ran];
        ended(true);
        const said = [await shelf.word('dev\n1'), await shelf.word('lab\n2')];

        // Then - its part alone was read, once, and the other machine is left as it was
        expect([before, shelf.ran, said]).toStrictEqual([
            ['cup'],
            ['cup'],
            ['clean whole', 'dirty whole'],
        ]);
    });

    test('what was to be read whole still is, by its age as by another act', async () => {
        // Given - a word read once
        const desk = new Desk();
        const shelf = new Shelf(desk);
        await shelf.word('dev\n1');

        // When - an act that changes all of it began, then one that settles a part ended
        desk.acting('shelves.move')();
        await desk.settle('cups.wash', '\n1');
        const both = shelf.ran.splice(0);
        await desk.clock.pass(50_000);
        await desk.settle('cups.wash', '\n1');
        const part = shelf.ran.splice(0);
        await desk.clock.pass(11_000);
        await shelf.word('dev\n1');

        // Then - the whole is read for the first, and once its first read is old, whatever its part's date
        expect([both, part]).toStrictEqual([['cup', 'plate', 'cup', 'plate'], ['cup']]);
        expect(shelf.ran).toStrictEqual(['cup', 'plate']);
    });
});
