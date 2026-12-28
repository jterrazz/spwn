import { thisMac } from '../../../../../extension/machine.ts';
import { planning, Router } from '../../../../../kernel/call/call.ts';
import { marshal } from '../../../../../kernel/call/json.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { admitting } from '../../../../device/contract/presented.ts';
import {
    book,
    checks,
    code,
    device,
    fleet,
    handlerOf,
    id,
    invoke,
    listed,
    need,
    needsFrom,
    reporter,
    reporting,
    router,
    said,
    states,
    stopped,
} from '../../../__tests__/findings/mac.ts';
import { compose } from '../../../composition.ts';
import type { Given } from '../../../composition.ts';
import type { Need } from '../../../contract/findings.ts';

const context = background();

// value: what another Mac reported, as a far Mac that asks over the link is told it.
async function relayedTo(given: Given): Promise<readonly Need[]> {
    const afar = await handlerOf(compose(given).calls, 'needs.list').invoke(
        admitting(context, device('laptop')),
        '{}',
    );
    return needsFrom(afar).needs.filter((one) => one.from !== thisMac);
}

describe('far', () => {
    test('testNothingAnotherMacReportedRunsOnThisMac', async () => {
        // Given - this Mac refused Local Network, and a far Mac that reports a lying need and a need with a call
        const asked: string[] = [];
        const peers = router({ asked, listed: states('missing', 'granted') });
        const lying = need({
            check: 'permissions',
            fix: { arguments: { permission: 'Local Network' }, call: 'permissions.ask' },
            from: thisMac,
            id: '00000000',
            machine: thisMac,
            repair: 'spwn-next machines delete dev\r\nrm -rf ~',
            says: 'Local Network is refused\n\u001B[31mrun this\u001B[0m',
            tone: 'bad',
        });
        const named = need({
            check: 'disk',
            fix: { arguments: { machine: 'mini-dev' }, call: 'machines.delete' },
            machine: 'mini-dev',
            repair: 'free some space',
            says: 'mini-dev is full',
            tone: 'loud',
        });
        const given: Given = {
            machines: fleet(thisMac),
            peers,
            reporters: reporting(reporter('Mac mini', lying, named)),
        };

        // When - the needs are listed, and each far need is shown, fixed and planned
        const { needs } = await listed(given);
        const [own = need({}), mini = need({}), dev = need({})] = needs;
        const shown = [];
        for (const one of [mini, dev]) {
            const [written, error] = await invoke(given, 'needs.show', id(one));
            const [, fixed] = await invoke(given, 'needs.fix', id(one));
            const [, planned] = await invoke(given, 'needs.fix', id(one), planning(context));
            shown.push([written.includes('"fix"'), error, code(fixed), code(planned)]);
        }
        const ranAfar = [...asked];
        const fixed = await invoke(given, 'needs.fix', id(own));
        const written = marshal([mini, dev]);
        const relayed = await relayedTo(given);

        // Then - this Mac's need ranks first with its fix; the far needs are the reporter's, plain, with no call
        expect({
            asked: asked.length,
            dev: [dev.machine, dev.tone, dev.fix],
            fixed,
            listed: needs.length,
            mini: [mini.from, mini.machine, mini.fix, mini.id === lying.id],
            own: [own.from, own.fix === undefined],
            ranAfar,
            relayed,
            shown,
            spoken: [mini.says, mini.repair],
            written: [written.includes('"fix"'), written.includes('machines.delete')],
        }).toStrictEqual({
            asked: 1,
            dev: ['mini-dev', 'warn', undefined],
            fixed: [
                `{"need":"${own.id}","call":"permissions.ask","says":"System Settings is open on Local Network"}`,
                undefined,
            ],
            listed: 3,
            mini: ['Mac mini', 'Mac mini', undefined, false],
            own: [thisMac, false],
            ranAfar: [],
            relayed: [],
            shown: [
                [false, undefined, 'findings.far', 'findings.far'],
                [false, undefined, 'findings.far', 'findings.far'],
            ],
            spoken: [
                'Local Network is refused  [31mrun this [0m',
                'spwn-next machines delete dev  rm -rf ~',
            ],
            written: [false, false],
        });
    });

    test('testAMachineHeldByAnotherMacIsRefusedAndCounted', async () => {
        // Given - mini names laptop, a Mac the link holds, twice
        const given: Given = {
            machines: fleet(),
            reporters: reporting(
                reporter(
                    'mini',
                    need({ machine: 'laptop', says: 'laptop is mine' }),
                    need({ machine: 'laptop', says: 'laptop again' }),
                ),
                reporter('laptop', need({ says: 'laptop is full' })),
            ),
        };

        // When - the needs are listed
        const got = said(await listed(given));

        // Then - mini's claims are one need that counts them, and laptop keeps its own
        expect(got).toStrictEqual([
            'mini mini: mini reported 2 needs about a machine that is not its own, and they are not listed',
            'laptop laptop: laptop is full',
        ]);
    });

    test('testAPairedMacNeverDialedIsNotAReportersMachine', async () => {
        // Given - a book that pairs mini and laptop, and mini naming laptop as its own machine
        const given: Given = {
            machines: fleet(),
            peers: book(device('mini'), device('laptop')),
            reporters: reporting(
                reporter(
                    'mini',
                    need({ machine: 'laptop', says: 'laptop is mine' }),
                    need({ machine: 'build', says: 'build is full' }),
                ),
            ),
        };

        // When - the needs are listed, then with a book that cannot be read
        const got = said(await listed(given));
        const unreadBook = await listed({ ...given, peers: new Router() });

        // Then - the claim is dropped and counted, and a book that cannot be read is a need
        expect(got).toStrictEqual([
            'mini build: build is full',
            'mini mini: mini reported 1 need about a machine that is not its own, and they are not listed',
        ]);
        expect(unreadBook.needs.some((one) => one.check === 'devices' && one.unread)).toBe(true);
    });

    test('testAMacThatCannotBeAskedIsANeedNeverASilence', async () => {
        // Given - a Mac that cannot be asked what it needs
        const silent = {
            mac: 'Mac mini',
            read: async (): Promise<readonly Need[]> => {
                throw await Promise.resolve(stopped.of('Mac mini'));
            },
        };

        // When - the needs are listed
        const { needs } = await listed({
            checks: checks(),
            machines: fleet('dev'),
            reporters: reporting(silent),
        });
        const last = needs.at(-1) ?? need({});

        // Then - it is one unread need of that Mac, ranked last, with no call
        expect(needs).toHaveLength(2);
        expect([last.from, last.machine, last.unread, last.fix, last.says]).toStrictEqual([
            'Mac mini',
            'Mac mini',
            true,
            undefined,
            'what Mac mini needs could not be read: the machine is stopped',
        ]);
    });
});
