import { cell, contract } from '../service.ts';

const told = async (act: () => Promise<unknown>): Promise<string> =>
    await act().then(
        () => 'started',
        (error: unknown) => (error instanceof Error ? error.message : String(error)),
    );

// invariant: a service of a real tier never starts on a host that cannot hold it, and says where it runs instead;
// a specification never declares both, since no host holds both.
describe('service', () => {
    test('a cell chain started outside a cell, and a contract chain started off the macOS VM, are refused with the target that runs each', async () => {
        // Given - a cell and a contract, each started on this host, which is neither a cell nor the marked VM
        const started = [
            await told(async () => await cell().start({})),
            await told(async () => await contract().start({})),
        ];

        // Then - each start is refused, naming the target that routes it
        expect(started).toStrictEqual([
            'refused: a chain of a cell specification runs in a cell the router entered, and this process stands in none: run it by `make real` on a marked Linux guest; `make test` routes it there',
            'refused: a chain of a contract specification runs in the marked macOS VM, and this host is not it: run it by `make mac-real` there; `make test` routes it there',
        ]);
    });

    test('a specification that declares a cell and a contract is refused as it is declared', async () => {
        // Given - one specification with both services, loaded
        const loaded = await import('./__fixtures__/both.specification.ts').then(
            () => 'declared',
            (error: unknown) => (error instanceof Error ? error.message : String(error)),
        );

        // Then - it is refused before any chain
        expect(loaded).toBe(
            'refused: a specification declares a cell() and a contract(): no host holds both, so declare each in a specification of its own',
        );
    });
});
