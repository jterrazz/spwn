import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { Known } from '../../../internal/application/facts.ts';

// value: a guest whose command never ends until it is stopped, recorded as `system`, given `within` ms to answer, and
// the number of times it was asked.
function silent(
    system: string,
    within: number,
): { readonly known: Known; readonly asking: () => number } {
    let asking = 0;
    const known = new Known({
        recorded: async () => await Promise.resolve(system),
        run: async (context) => {
            asking += 1;
            return await new Promise((_resolve, reject) => {
                if (context.signal.aborted) {
                    reject(new Error('stopped'));
                }
                context.signal.addEventListener('abort', () => {
                    reject(new Error('stopped'));
                });
            });
        },
        shelf: inProcess,
        within,
    });
    return { asking: () => asking, known };
}

// value: a context its asker leaves at once.
function left(): Context {
    const leaving = new AbortController();
    leaving.abort();
    return { signal: leaving.signal, values: new Map() };
}

describe('silent', () => {
    test('a guest silent in its time is asked once for its start, every asking after is handed what it keeps, and it is asked again once seen stopped', async () => {
        // Given - a Mac guest whose command never ends until it is stopped, recorded as a Mac, given 20 ms to answer
        const { asking, known } = silent('macos', 20);

        // When - parts that adapt read it three times, it is seen stopped, then read again
        const read: string[] = [];
        for (let time = 0; time < 3; time += 1) {
            const seen = await known.seen(background(), 'mac', true);
            read.push(seen.system);
        }
        const once = asking();
        known.stopped('mac');
        const again = await known.of(background(), 'mac');
        read.push(again.system);

        // Then - it was asked once for its first start, once for its next, and each read says its record's system
        expect([once, asking(), read]).toStrictEqual([1, 2, ['macos', 'macos', 'macos', 'macos']]);
    });

    test('a read its asker leaves before the guest answers keeps nothing, and the next asking asks the guest again', async () => {
        // Given - a Linux guest whose command never ends until it is stopped, given a minute to answer
        const { asking, known } = silent('linux', 60_000);

        // When - two askers each ask it and leave at once
        const first = await known.of(left(), 'dev');
        const second = await known.of(left(), 'dev');

        // Then - the guest was asked by each asker, nothing kept from the one that left, and each says its record
        expect([asking(), first.system, second.system]).toStrictEqual([2, 'linux', 'linux']);
    });
});
