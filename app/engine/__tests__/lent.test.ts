import { Operations } from '../operations.ts';
import { asker, found, reading } from './__setup__/lasting.ts';
import { engine, gate, making, open, replacing, sorted } from './__setup__/staged.ts';

const macos = '{"image":"macos"}';

// value: an update of macos whose new copy is being made, and a make of dev from macos beside it.
function ground() {
    const registry = new Operations({ now: () => 0 });
    const copy = gate();
    const make = gate();
    const ran: string[] = [];
    const calls = engine(
        [replacing(copy, ran), making({ claim: open, make }, ran, true)],
        registry,
    );
    const update = async (): Promise<unknown> =>
        await found(calls, 'images.update').invoke(asker([], reading), macos);
    const create = async (): Promise<unknown> =>
        await found(calls, 'machines.create').invoke(
            asker([], reading),
            '{"name":"dev","image":"macos"}',
        );
    return { copy, create, make, ran, registry, update };
}

// invariant: an update lends the image it replaces while its new copy is made, and nothing else.
describe('lent', () => {
    test('a machine is made from the old image while its new copy is, and the swap waits for that make', async () => {
        // Given - an update whose copy is held at its gate
        const { copy, create, make, ran, update } = ground();
        const updated = update();
        await copy.reached;

        // When - a machine is made from the image, and the copy ends while the make holds
        const made = create();
        await make.reached;
        copy.letGo();
        await Bun.sleep(20);
        const during = [...ran];
        make.letGo();

        // Then - the swap ran only once the make had ended
        expect([await made, await updated, during, ran.at(-1)]).toStrictEqual([
            'dev',
            'macos',
            ['read macos', 'copy macos', 'claim dev', 'make dev'],
            'swap macos',
        ]);
    });

    test('a second update of the same image begins only once the first has swapped', async () => {
        // Given - two updates asked at once, the first copy held at its gate
        const { copy, ran, registry, update } = ground();
        const both = Promise.all([update(), update()]);
        await copy.reached;
        await Bun.sleep(20);
        const during = [...ran];

        // When - the first copy ends
        copy.letGo();
        await both;

        // Then - the second read what the first left, and neither waited for the other's key for good
        expect([during, ran, sorted(registry)]).toStrictEqual([
            ['read macos', 'copy macos'],
            ['read macos', 'copy macos', 'swap macos', 'read macos', 'copy macos', 'swap macos'],
            ['images.update done', 'images.update done'],
        ]);
    });
});
