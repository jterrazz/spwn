import { bind } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';
import { phased } from '@spwn/core/kernel/call/phased';

import { Operations } from '../operations.ts';
import { asker, found, reading } from './__setup__/lasting.ts';
import { engine, gate, lasts } from './__setup__/staged.ts';
import type { Gate } from './__setup__/staged.ts';

// value: a fetch that holds at its gate, then fails as the registry did not answer.
function failing(at: Gate): Handler {
    return bind(
        { ...lasts, example: 'images update', name: 'images.update', summary: 'Fetch.' },
        async () => {
            await at.through();
            throw new Error('the registry did not answer');
        },
    );
}

// value: a make that says why the fetch it followed failed, none when it did not.
function told(ran: string[]): Handler {
    return bind(
        { ...lasts, example: 'machines create', name: 'machines.create', summary: 'Make.' },
        async (context, input) => {
            const failed = await phased(context).fetched(input.image);
            ran.push(`${input.name}: ${failed instanceof Error ? failed.message : 'none'}`);
            return input.name;
        },
    );
}

// invariant: a make that follows a fetch is told why that fetch failed, whether it started it or followed it in the
// registry (long-actions-e-results.md, REFUSE 3): a failed fetch is never read as a bare missing image.
describe('fetches', () => {
    test('two makes that follow one fetch that fails are each told why it failed', async () => {
        // Given - a fetch of macos that holds at its gate, then fails
        const registry = new Operations({ now: () => 0 });
        const fetch = gate();
        const ran: string[] = [];
        const calls = engine([failing(fetch), told(ran)], registry);
        const create = found(calls, 'machines.create');

        // When - dev, then lab, are made from macos, and the fetch is let go
        const dev = create.invoke(asker([], reading), '{"name":"dev","image":"macos"}');
        await fetch.reached;
        const lab = create.invoke(asker([], reading), '{"name":"lab","image":"macos"}');
        await Bun.sleep(20);
        fetch.letGo();

        // Then - dev, which started the fetch, has its failure; lab, which followed it, how its operation ended
        expect([await dev, await lab, ran.toSorted()]).toStrictEqual([
            'dev',
            'lab',
            [
                'dev: call.undeclared-failure: images.update: the registry did not answer',
                'lab: Fetching macos ended failed (call.undeclared-failure)',
            ],
        ]);
    });

    test('a make in an engine that serves no fetch is told the fetch failed, never that it ended well', async () => {
        // Given - an engine that serves the make alone
        const registry = new Operations({ now: () => 0 });
        const ran: string[] = [];
        const create = found(engine([told(ran)], registry), 'machines.create');

        // When - dev is made from macos
        const dev = await create.invoke(asker([], reading), '{"name":"dev","image":"macos"}');

        // Then - the make reads why nothing was fetched
        expect([dev, ran]).toStrictEqual([
            'dev',
            ['dev: images.update is no call of this engine, so macos was not fetched'],
        ]);
    });
});
