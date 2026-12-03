import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const desktop = join(import.meta.dir, '../../desktop');

// value: the line of the process of the desktop that names the gestures of a machine's life, and each name in it.
const lifeLine = /^pub const LIFE: \[&str; \d+\] = \[(?<names>.*)\];$/mu;
const quoted = /"(?<name>[^"]+)"/gu;

type Recorded = {
    readonly call: string;
    readonly input: { readonly page?: string };
    readonly told: {
        readonly answer?: {
            readonly document?: { readonly actions?: readonly { readonly call: string }[] };
        };
    };
};

describe('gestures', () => {
    // invariant: the process lets through, by hand, exactly the gestures a machine's place offers in any state, since
    // the place is no page of a part and declares no act: a gesture added to the place and not to `LIFE` would be
    // refused by the process, and one in `LIFE` that no place offers would let a call through that no button makes. The
    // places are read from the recording, which the engine answers word for word: `dev` running, `lab` stopped.
    test('testTheProcessLetsThroughTheGesturesOfAMachinesPlace', () => {
        // Given - the line LIFE of the desktop's process, and the places of dev and lab the recording answers
        const line = lifeLine.exec(readFileSync(join(desktop, 'native/src/next.rs'), 'utf8'));
        const life = [...(line?.groups?.names ?? '').matchAll(quoted)].map(
            (one) => one.groups?.name ?? '',
        );
        const recorded = JSON.parse(
            readFileSync(join(desktop, 'specs/pages/engine.json'), 'utf8'),
        ) as readonly Recorded[];
        const places = recorded.filter(
            (one) =>
                one.call === 'pages.read' &&
                ['machine/dev', 'machine/lab'].includes(one.input.page ?? ''),
        );

        // When - the gestures each place offers are gathered
        const offered = [
            ...new Set(
                places.flatMap((one) =>
                    (one.told.answer?.document?.actions ?? []).map((action) => action.call),
                ),
            ),
        ];

        // Then - both places are recorded, and LIFE lets through exactly what they offer
        expect(places.map((one) => one.input.page)).toStrictEqual(['machine/dev', 'machine/lab']);
        expect(life.toSorted()).toStrictEqual(offered.toSorted());
    });
});
