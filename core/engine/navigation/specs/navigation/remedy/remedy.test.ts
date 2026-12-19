import { strict } from '../../../../../extension/strict.ts';
import { marshal } from '../../../../../kernel/call/json.ts';
import { failed, held } from '../../../../../kernel/failure/failure.ts';
import { Mode } from '../../../../../kernel/failure/mode.ts';
import { group, navigation, unread } from '../../../../../kernel/page/navigation.ts';
import { ask, asks, navigationWire, readWire, refusal } from '../../../../../kernel/page/page.ts';
import type { Machines } from '../../../composition.ts';
import { compose } from '../../../composition.ts';
import { asked, asleep, fleet, given, two } from '../__setup__/given.ts';

// value: the button a judge hands for the failure it knows, asking a yes.
const button = ask({
    asks: asks({ kind: 'yes' }),
    call: 'example.wake',
    label: 'Wake it',
    weight: 'primary',
});

const written =
    '"remedy":{"kind":"call","asks":{"kind":"yes"},"call":"example.wake","label":"Wake it","weight":"primary"}';

// value: a judge that knows one failure, the mode `asleep` itself, held or holding.
function judge(error: unknown): typeof button | undefined {
    return held(error)?.mode === asleep ? button : undefined;
}

// value: a failure under another code that says the very sentence of `asleep`.
const lookalike = new Mode({
    code: 'disk.dozing',
    repair: asleep.repair,
    type: failed,
    when: asleep.when,
});

// value: machines refused by the known failure, one holding it, the lookalike, and plain words.
const known: Machines = async () => {
    throw await Promise.resolve(asleep.of('the host'));
};
const holding: Machines = async () => {
    throw await Promise.resolve(new Error('listing', { cause: asleep.of('the host') }));
};
const alike: Machines = async () => {
    throw await Promise.resolve(lookalike.of('the host'));
};
const plain: Machines = async () => {
    throw await Promise.resolve(new Error('the machine is asleep'));
};

// value: what a brick composed with machines that refuse, and a judge or none, answers: the tree, the page of every
// machine, the page of one machine, and the list.
async function read(machines: Machines, remedy?: typeof judge): Promise<readonly string[]> {
    const handlers = compose({
        ...fleet(machines),
        ...(remedy === undefined ? {} : { remedy }),
    });
    const [tree] = await asked(handlers, 'navigation.read', '');
    const [every] = await asked(handlers, 'pages.read', '{"page":"machine/load"}');
    const [one] = await asked(handlers, 'pages.read', '{"page":"machine/dev/load"}');
    return [tree, every, one];
}

describe('remedy', () => {
    test('a listing refused with a failure the judge knows reads unread with its remedy, on the page of every machine, on a machine page and on the tree group (QA-FIX-8 ruling)', async () => {
        // Given - machines refused by the failure the judge knows, and by one that holds it

        // When - each is read with the judge
        const reads = [...(await read(known, judge)), ...(await read(holding, judge))];

        // Then - every read carries the remedy, written once each
        expect(reads.map((one) => one.split(written).length - 1)).toStrictEqual([1, 1, 1, 1, 1, 1]);
    });

    test('a failure the judge does not know, one that copies its sentence under another code, and no judge carry no remedy (QA-FIX-8 ruling)', async () => {
        // Given - machines refused by a lookalike, by a plain error, and by the known failure with no judge

        // When - each is read
        const reads = [
            ...(await read(alike, judge)),
            ...(await read(plain, judge)),
            ...(await read(known)),
        ];

        // Then - each read, and none carries a remedy
        expect(reads.map((one) => [one.includes('unread'), one.includes('remedy')])).toStrictEqual(
            reads.map(() => [true, false]),
        );
    });

    test("a part's own refusal of its page carries no remedy, though the judge knows its failure (QA-FIX-8 ruling)", async () => {
        // Given - two machines listed, one of which the part refuses with the failure the judge knows
        const handlers = compose({ ...given(two), remedy: judge });

        // When - the page the part refuses is read
        const [page] = await asked(handlers, 'pages.read', '{"page":"machine/lab/disk"}');

        // Then - unread, by the part's code, with no remedy
        expect(page).toBe(
            '{"marked":"disk.asleep","why":"the machine is asleep","state":"unread"}',
        );
    });

    test('a refusal and an unread group with a remedy round-trip on the wire; without one they are the bytes they were (QA-FIX-8 ruling)', () => {
        // Given - a refusal and a tree with an unread group, each with a remedy and without
        const refused = refusal({ marked: 'disk.asleep', remedy: button, why: 'asleep' });
        const bare = refusal({ marked: 'disk.asleep', why: 'asleep' });
        const tree = navigation({
            machine: [group({ unread: unread({ remedy: button, why: 'asleep' }) })],
        });
        const bareTree = navigation({ machine: [group({ unread: unread({ why: 'asleep' }) })] });

        // When - each is written, then read back strictly by its wire
        const back = [
            strict(marshal(refused), readWire),
            strict(marshal(tree), navigationWire).machine[0]?.unread,
        ];

        // Then - the remedy read back as it was written; the bare ones are the bytes the wire wrote before the remedy
        const remedy = {
            asks: { kind: 'yes' },
            call: 'example.wake',
            kind: 'call',
            label: 'Wake it',
            weight: 'primary',
        };
        expect(back).toMatchObject([
            { marked: 'disk.asleep', remedy, state: 'unread', why: 'asleep' },
            { remedy, why: 'asleep' },
        ]);
        expect([marshal(refused).includes(written), marshal(tree).includes(written)]).toStrictEqual(
            [true, true],
        );
        expect([marshal(bare), marshal(bareTree)]).toStrictEqual([
            '{"marked":"disk.asleep","why":"asleep","state":"unread"}',
            '{"agent":[],"machine":[{"entries":[],"unread":{"why":"asleep"}}],"os":[]}',
        ]);
    });
});
