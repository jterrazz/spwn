import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const desktop = join(import.meta.dir, '../../../../desktop');

// value: the line of the process of the desktop that names the gestures of a machine's life, and each name in it.
const lifeLine = /^pub const LIFE: \[&str; \d+\] = \[(?<names>.*)\];$/mu;
const quoted = /"(?<name>[^"]+)"/gu;

// value: the value under a path of keys of an object read from JSON; nothing where a key leads to no object.
function field(read: unknown, ...path: readonly string[]): unknown {
    let at = read;
    for (const key of path) {
        at = typeof at === 'object' && at !== null ? Reflect.get(at, key) : undefined;
    }
    return at;
}

function list(read: unknown): readonly unknown[] {
    return Array.isArray(read) ? read : [];
}

describe('gestures', () => {
    // invariant: the process lets through, by hand, exactly the gestures a machine's place offers in any state, since
    // the place is no page of a part and declares no act: a gesture added to the place and not to `LIFE` would be
    // refused by the process, and one in `LIFE` that no place offers would let a call through that no button makes. The
    // places are read from the recording, which the engine answers word for word: `dev` running, `lab` stopped. Beside
    // them, the calls the window adds, one list of `life-beyond-oracle.txt` that the oracle's own test reads too (plan
    // amendment 147), the two switches each card of a machine's home presses among them (amendment 145 (a), D9).
    test('testTheProcessLetsThroughTheGesturesOfAMachinesPlace', () => {
        // Given - the line LIFE of the desktop's process, and the places of dev and lab the recording answers
        const line = lifeLine.exec(readFileSync(join(desktop, 'native/src/next.rs'), 'utf8'));
        const life = [...(line?.groups?.names ?? '').matchAll(quoted)].map(
            (one) => one.groups?.name ?? '',
        );
        const beyond = readFileSync(join(desktop, 'native/src/life-beyond-oracle.txt'), 'utf8')
            .split('\n')
            .filter((name) => name !== '');
        const recording = readFileSync(join(desktop, 'specs/pages/engine.json'), 'utf8');
        const recorded = list(JSON.parse(recording));
        const places = recorded.filter(
            (one) =>
                field(one, 'call') === 'pages.read' &&
                ['machine/dev', 'machine/lab'].includes(String(field(one, 'input', 'page'))),
        );

        // When - the gestures each place offers are gathered
        const actions = places.flatMap((one) =>
            list(field(one, 'told', 'answer', 'document', 'actions')),
        );
        const offered = [...new Set(actions.map((action) => String(field(action, 'call'))))];

        // Then - both places are recorded, and LIFE lets through exactly what they offer
        expect(places.map((one) => field(one, 'input', 'page'))).toStrictEqual([
            'machine/dev',
            'machine/lab',
        ]);
        expect(life.toSorted()).toStrictEqual([...offered, ...beyond].toSorted());
    });
});
