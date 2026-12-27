import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { background, readingWithin } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { Known } from '../../../internal/application/facts.ts';

// value: a guest whose command never ends until it is stopped, recorded as `system`, given `within` ms to answer, the
// number of times it was asked, and the time each run was handed as a reading.
function silent(
    system: string,
    within: number,
): {
    readonly known: Known;
    readonly asking: () => number;
    readonly given: readonly (number | undefined)[];
} {
    let asking = 0;
    const given: (number | undefined)[] = [];
    const known = new Known({
        recorded: async () => await Promise.resolve(system),
        run: async (context) => {
            asking += 1;
            given.push(readingWithin(context));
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
    return { asking: () => asking, given, known };
}

// value: a context its asker leaves at once.
function left(): Context {
    const leaving = new AbortController();
    leaving.abort();
    return { signal: leaving.signal, values: new Map() };
}

describe('silent', () => {
    test("a guest is asked as a reading of its time, and a read it does not answer keeps nothing: every asking asks it again, its silence being the machine's one fact, which refuses it at once", async () => {
        // Given - a Mac guest whose command never ends until it is stopped, recorded as a Mac, given 20 ms to answer
        const { asking, given, known } = silent('macos', 20);

        // When - parts that adapt read it three times
        const read: string[] = [];
        for (let time = 0; time < 3; time += 1) {
            const seen = await known.seen(background(), 'mac', true);
            read.push(seen.system);
        }

        // Then - it was asked at each reading, each run handed the reading's 20 ms, and each read says its record's system
        expect([asking(), given, read]).toStrictEqual([
            3,
            [20, 20, 20],
            ['macos', 'macos', 'macos'],
        ]);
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
