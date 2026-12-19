import { place } from '../../../composition.ts';

const deleting =
    '{"kind":"call","asks":{"kind":"name","input":"name"},"call":"machines.delete","label":"Delete","target":"lab","weight":"danger"}';

describe('place', () => {
    test.each([
        [
            'stopped',
            `[{"kind":"call","asks":{"kind":"none"},"call":"machines.start","label":"Start","target":"lab","weight":"primary"},${deleting}]`,
        ],
        [
            'running',
            `[{"kind":"call","asks":{"kind":"none"},"call":"machines.ssh","label":"Open terminal","target":"lab","weight":"primary"},{"kind":"call","asks":{"kind":"yes"},"call":"machines.stop","label":"Stop","target":"lab","weight":"plain"},${deleting}]`,
        ],
        ['starting', `[${deleting}]`],
    ])('testThePlaceOfAMachineOffersTheGesturesOfItsState: %s', (state, want) => {
        // Given - a machine read in that state
        const detail = { id: 'lab', name: 'Lab Box', pages: [], state };

        // When - its place is folded from what was read
        const document = place(detail);

        // Then - the gestures of its state, each made on its id and asking what it asks; it says its name and state
        expect([JSON.stringify(document.actions), document.says]).toStrictEqual([
            want,
            `Lab Box · ${state}`,
        ]);
    });

    test.each([
        ['running', ['machines.exec:Run a command:lab'], ['Open terminal', 'Stop', 'Delete']],
        ['stopped', [], ['Start', 'Delete']],
        ['starting', [], ['Delete']],
    ])(
        'a machine that runs opens its terminal from its head, as the demo draws it, and is reached by one command in its body: %s',
        (state, want, head) => {
            // Given - a machine read in that state
            const detail = { id: 'lab', name: 'Lab Box', pages: [], state };

            // When - its place is folded from what was read
            const document = place(detail);

            // Then - a running machine offers one command in its body, and its terminal first in its head (D24)
            const offered = document.blocks.flatMap((block) =>
                block.kind === 'table'
                    ? block.rows.flatMap((row) =>
                          row.flatMap((cell) =>
                              cell.kind === 'action' && cell.action?.kind === 'call'
                                  ? [
                                        `${cell.action.call}:${cell.action.label}:${cell.action.target ?? ''}`,
                                    ]
                                  : [],
                          ),
                      )
                    : [],
            );
            expect(offered).toStrictEqual(want);
            expect(
                (document.actions ?? []).map((one) => (one.kind === 'call' ? one.label : '')),
            ).toStrictEqual(head);
        },
    );

    test.each([
        ['running', 'Running'],
        ['stopped', 'Stopped'],
        ['starting', 'Starting'],
    ])(
        'a machine home opens on its tiles and closes on its facts, as the demo draws it: %s',
        (state, figure) => {
            // Given - a machine read in that state
            const detail = { id: 'lab', name: 'Lab Box', pages: [], state };

            // When - its place is folded from what was read
            const document = place(detail);

            // Then - its first block is the tiles, the first its state, and its last the facts it was read with
            const [first] = document.blocks;
            const last = document.blocks.at(-1);
            expect(first?.kind === 'tiles' ? first.tiles[0] : first).toStrictEqual({
                line: '',
                reads: { figure, kind: 'said', words: '' },
                title: 'State',
            });
            expect(
                last?.kind === 'facts'
                    ? [
                          last.title,
                          last.facts.map((one) =>
                              one.value?.kind === 'text' ? `${one.label}:${one.value.text}` : '',
                          ),
                      ]
                    : last,
            ).toStrictEqual(['Facts', ['Name:Lab Box', 'Id:lab', `State:${state}`]]);
        },
    );
});
