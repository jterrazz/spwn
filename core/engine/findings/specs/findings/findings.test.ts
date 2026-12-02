import { thisMac } from '../../../../extension/machine.ts';
import { planning, Router } from '../../../../kernel/call/call.ts';
import { marshal } from '../../../../kernel/call/json.ts';
import { background } from '../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../kernel/record/process.ts';
import { admitting } from '../../../device/contract/presented.ts';
import { carried, clearedStore, compose } from '../../composition.ts';
import type { Given } from '../../composition.ts';
import type { Need } from '../../contract/findings.ts';
import {
    book,
    checks,
    code,
    device,
    fleet,
    handlerOf,
    intrusions,
    invoke,
    listed,
    need,
    needsFrom,
    needsOf,
    reporter,
    reporting,
    router,
    said,
    states,
    stopped,
    unlisted,
    unreadable,
} from './__setup__/mac.ts';

const context = background();
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const keyOfStudio = 'SHA256:studio';
const keyOfOther = 'SHA256:other';

function id(of: Need): string {
    return `{"id":"${of.id}"}`;
}

describe('findings', () => {
    test('testWhatNeedsTheOwnerIsOneListRankedAndCounted', async () => {
        // Given - two checks, and three machines, one of whose checks cannot be read
        const given: Given = { checks: checks(), machines: fleet('lab', 'dev', 'idle') };

        // When - what needs the owner is listed, and the count the tree reads
        const [got, error] = await invoke(given, 'needs.list', '');
        const count = await compose(given).count(context, 'lab');

        // Then - one list, found first then unread, each machine counted, and the count the same
        expect(error).toBeUndefined();
        expect(got).toBe(
            '{"needs":[' +
                '{"id":"7442bed6","from":"This Mac","machine":"dev","check":"disk","tone":"warn","says":"dev is full","repair":"free some space","unread":false,"cleared":false},' +
                '{"id":"018e2d47","from":"This Mac","machine":"idle","check":"disk","tone":"warn","says":"idle is full","repair":"free some space","unread":false,"cleared":false},' +
                '{"id":"5e30f8c6","from":"This Mac","machine":"lab","check":"disk","tone":"warn","says":"this check could not be read: the machine is stopped","repair":"list what needs you again, and report the check if it stays unread","unread":true,"cleared":false}],' +
                '"counts":[{"machine":"lab","needs":1},{"machine":"dev","needs":1},{"machine":"idle","needs":1}]}',
        );
        expect(count).toBe(1);
    });

    test('testANeedKeepsItsIDWhileItSaysTheSame', async () => {
        // Given - the same check on one machine, twice, then on another

        // When - each is listed
        const first = (await listed({ checks: checks(), machines: fleet('dev') })).needs[0]?.id;
        const again = (await listed({ checks: checks(), machines: fleet('dev') })).needs[0]?.id;
        const other = (await listed({ checks: checks(), machines: fleet('box') })).needs[0]?.id;

        // Then - the same thing keeps its id of eight letters, and what changes gets another
        expect([first?.length, first === again, first === other]).toStrictEqual([8, true, false]);
    });

    test('testMachinesThatAreNotListedFailTheList', async () => {
        // Given - machines that could not be listed, and no machine given

        // When - each is listed
        const [, error] = await invoke({ checks: checks(), machines: unlisted }, 'needs.list', '');
        const none = await invoke({ checks: checks() }, 'needs.list', '');

        // Then - the first fails by its declared code, and the second lists nothing
        expect(code(error)).toBe('findings.fleet-unread');
        expect(none).toStrictEqual(['{"needs":[],"counts":[]}', undefined]);
    });

    test('testAPermissionRaisesANeedOnlyFromWhatItWasReadToBe', async () => {
        // Given - this Mac's permissions in every state, and a list that cannot be read
        const asked: string[] = [];
        const cases = [
            {
                local: 'missing',
                login: 'missing',
                want: 'bad This Mac permissions "Local Network is refused to Spwn, which needs it: Spwn reaches the VMs it runs on this Mac." fix permissions.ask Local Network',
            },
            {
                local: 'not-asked',
                login: 'granted',
                want: 'warn This Mac permissions "Local Network was never asked of this Mac, and Spwn needs it: Spwn reaches the VMs it runs on this Mac." fix permissions.ask Local Network',
            },
            { local: 'granted', login: 'missing', want: '' },
            { local: 'not-read', login: 'not-asked', want: '' },
            { local: '', login: '', want: '' },
            {
                fails: stopped.of('the window'),
                local: 'granted',
                login: 'granted',
                want: 'warn This Mac permissions "this check could not be read: the call failed in a way its declaration does not list" unread',
            },
        ];

        // When - what needs the owner is listed for each
        const raised = [];
        const ranked = [];
        for (const one of cases) {
            const peers = router({ asked, fails: one.fails, listed: states(one.local, one.login) });
            const needs = await listed({ checks: checks(), machines: fleet(thisMac, 'dev'), peers });
            raised.push(
                needs.needs
                    .filter((need) => need.check === 'permissions')
                    .map((need) => {
                        const fix =
                            need.fix === undefined
                                ? ''
                                : ` fix ${need.fix.call} ${need.fix.arguments.permission ?? ''}`;
                        return `${need.tone} ${need.machine} ${need.check} "${need.says}"${fix}${need.unread ? ' unread' : ''}`;
                    })
                    .join('\n'),
            );
            if (one.local === 'missing') {
                ranked.push([needs.needs[0]?.check, needs.counts[0]?.needs]);
            }
        }

        // Then - a need is raised from what was read alone, the refused one ranks first, and listing asked nothing
        expect(raised).toStrictEqual(cases.map((one) => one.want));
        expect(ranked).toStrictEqual([['permissions', 2]]);
        expect(asked).toStrictEqual([]);
    });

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
        const far = needs.slice(1);
        const shown = [];
        for (const one of far) {
            const [written, error] = await invoke(given, 'needs.show', id(one));
            const [, fixed] = await invoke(given, 'needs.fix', id(one));
            const [, planned] = await invoke(given, 'needs.fix', id(one), planning(context));
            shown.push([written.includes('"fix"'), error, code(fixed), code(planned)]);
        }
        const ranAfar = [...asked];
        const own = needs[0];
        const fixed = own === undefined ? ['', undefined] : await invoke(given, 'needs.fix', id(own));

        // Then - this Mac's need ranks first with its fix; the far needs are the reporter's, plain, with no call
        expect(needs).toHaveLength(3);
        expect([own?.from, own?.fix === undefined]).toStrictEqual([thisMac, false]);
        expect([far[0]?.from, far[0]?.machine, far[0]?.fix, far[0]?.id === lying.id]).toStrictEqual([
            'Mac mini',
            'Mac mini',
            undefined,
            false,
        ]);
        expect([far[0]?.says, far[0]?.repair]).toStrictEqual([
            'Local Network is refused  [31mrun this [0m',
            'spwn-next machines delete dev  rm -rf ~',
        ]);
        expect([far[1]?.machine, far[1]?.tone, far[1]?.fix]).toStrictEqual(['mini-dev', 'warn', undefined]);
        const written = marshal(far);
        expect([written.includes('"fix"'), written.includes('machines.delete')]).toStrictEqual([false, false]);
        expect(shown).toStrictEqual([
            [false, undefined, 'findings.far', 'findings.far'],
            [false, undefined, 'findings.far', 'findings.far'],
        ]);
        expect(ranAfar).toStrictEqual([]);
        expect(fixed).toStrictEqual([
            `{"need":"${own?.id ?? ''}","call":"permissions.ask","says":"System Settings is open on Local Network"}`,
            undefined,
        ]);
        expect(asked).toHaveLength(1);
    });

    test('testEveryDeclaredOutcomeOfShowAndFix', async () => {
        // Given - this Mac's need, one fixed by hand, and one another Mac reported
        const asked: string[] = [];
        const peers = router({ asked, listed: states('missing', 'granted') });
        const given: Given = {
            checks: checks(),
            machines: fleet(thisMac),
            peers,
            reporters: reporting(reporter('Mac mini', need({ says: 'full' }))),
        };
        const { needs } = await listed(given);
        const [own, byHand, far] = needs;

        // When - each is shown, planned, and fixed, and an id nothing holds, and with no machine listed
        const [shown, showError] = await invoke(given, 'needs.show', id(byHand ?? need({})));
        const plan = await handlerOf(compose(given).calls, 'needs.fix').invoke(
            planning(context),
            id(own ?? need({})),
        );
        const planAsked = asked.length;
        const refusals = [];
        for (const [name, of] of [
            ['needs.show', 'ffffffff'],
            ['needs.fix', 'ffffffff'],
            ['needs.fix', byHand?.id ?? ''],
            ['needs.fix', far?.id ?? ''],
        ] as const) {
            const [, error] = await invoke(given, name, `{"id":"${of}"}`);
            refusals.push(code(error));
        }
        const broken: Given = { machines: unlisted };
        const unread = [];
        for (const name of ['needs.show', 'needs.fix']) {
            const [, error] = await invoke(broken, name, id(own ?? need({})));
            unread.push(code(error));
        }

        // Then - a need is shown, its plan said before it, and each refusal by its code, with nothing run
        expect(showError).toBeUndefined();
        expect(shown.includes('"says":"This Mac is full","repair":"free some space"')).toBe(true);
        expect([marshal(plan), planAsked]).toStrictEqual([
            '{"steps":["ask this Mac for Local Network: open the place of System Settings where it is given"],"writes":[]}',
            0,
        ]);
        expect(refusals).toStrictEqual([
            'findings.no-need',
            'findings.no-need',
            'findings.by-hand',
            'findings.far',
        ]);
        expect(unread).toStrictEqual(['findings.fleet-unread', 'findings.fleet-unread']);
        expect(asked).toStrictEqual([]);
    });

    test('testANeedClearedAtThisMacLeavesTheListUntilAll', async () => {
        // Given - one brick composed with two machines and a far Mac
        const composed = compose({
            checks: checks(),
            machines: fleet('dev', 'lab'),
            reporters: reporting(reporter('Mac mini', need({ says: 'full' }))),
        });
        const before = await needsOf(composed.calls, '{}');
        const full = before.needs[0] ?? need({});
        const countBefore = await composed.count(context, 'dev');

        // When - its first need is cleared, then listed, with --all, and an id nothing holds is cleared
        const cleared = await handlerOf(composed.calls, 'needs.clear').invoke(context, id(full));
        const after = await needsOf(composed.calls, '{}');
        const all = await needsOf(composed.calls, '{"all":"true"}');
        const [, none] = await handlerOf(composed.calls, 'needs.clear')
            .invoke(context, '{"id":"00000000"}')
            .then(
                () => [undefined, undefined],
                (error: unknown) => [undefined, error],
            );
        const meta = handlerOf(composed.calls, 'needs.clear').meta();

        // Then - it leaves the list and every count, is listed marked with --all, and a clear is this Mac's alone
        expect([full.machine, full.says, countBefore]).toStrictEqual(['dev', 'dev is full', 1]);
        expect(marshal(cleared)).toBe(`{"need":"${full.id}"}`);
        expect(after.needs.some((one) => one.id === full.id)).toBe(false);
        expect([
            after.counts[0],
            await composed.count(context, 'dev'),
            (await composed.of(context, 'dev')).length,
        ]).toStrictEqual([{ machine: 'dev', needs: 0 }, 0, 0]);
        expect([
            all.needs.length,
            all.needs.some((one) => one.id === full.id && one.cleared),
        ]).toStrictEqual([before.needs.length, true]);
        expect(code(none)).toBe('findings.no-need');
        expect([meta.far, meta.plans]).toStrictEqual([false, true]);
    });

    test('testANameSeveralMacsReportIsEachOnesWhicheverIsHeardFirst', async () => {
        // Given - two then three Macs that each report a machine named build, heard in different orders
        const build = (mac: string): ReturnType<typeof reporter> =>
            reporter(mac, need({ check: 'disk', machine: 'build', says: 'build is full' }));
        const orders = [
            [build('mini'), build('studio')],
            [build('studio'), build('mini')],
            [build('mini'), build('studio'), build('laptop')],
        ];

        // When - each order is listed
        const lists = [];
        const judged = [];
        for (const order of orders) {
            const needs = await listed({ checks: checks(), machines: fleet('build'), reporters: reporting(...order) });
            const ids = new Set(needs.needs.map((one) => one.id));
            const claims = needs.needs.filter(
                (one) => one.from !== thisMac && (one.machine !== 'build' || one.says !== 'build is full'),
            );
            judged.push([said(needs).length, needs.counts[0], ids.size === needs.needs.length, claims]);
            lists.push(said(needs).toSorted());
        }

        // Then - every claimant keeps its need under its own name, none is counted here, and the order changes nothing
        expect(judged).toStrictEqual(
            orders.map((order) => [order.length + 1, { machine: 'build', needs: 1 }, true, []]),
        );
        expect(lists[0]).toStrictEqual(lists[1]);
    });

    test('testTheThreeForgedNamesAreDroppedAndCounted', async () => {
        // Given - a far Mac that names this Mac, a machine of this Mac and another Mac, forged in every way
        const forged = [
            'this mac',
            'THIS MAC',
            'This  Mac',
            'This Mac',
            'Ｔhis Mac',
            'This Mac​',
            'DEV',
            'Dev',
            'dеv',
            'dev́',
            'studio',
            'Studio',
            'ѕtudio',
        ];
        const claims = [
            ...forged.map((name) => need({ check: 'disk', machine: name, says: `forged ${name}` })),
            need({ check: 'disk', machine: thisMac, says: 'mini itself' }),
            need({ check: 'disk', machine: 'dev', says: "mini's own dev" }),
            need({ check: 'disk', machine: 'studio-vm', says: "mini's own studio-vm" }),
        ];
        const given: Given = {
            checks: checks(),
            machines: fleet('dev'),
            reporters: reporting(reporter('mini', ...claims), reporter('studio')),
        };

        // When - the needs are listed
        const needs = await listed(given);
        const far = needs.needs.filter((one) => one.from !== thisMac);

        // Then - each forged name is dropped and counted in one need, and mini's dev is not counted on this Mac's
        expect(far.filter((one) => one.fix !== undefined || one.says.includes('forged'))).toStrictEqual([]);
        expect(far.map((one) => `${one.machine}: ${one.says}`)).toStrictEqual([
            'mini: mini itself',
            "dev: mini's own dev",
            "studio-vm: mini's own studio-vm",
            'mini: mini reported 13 needs about a machine that is not its own, and they are not listed',
        ]);
        expect([needs.counts[0], await compose(given).count(context, 'dev')]).toStrictEqual([
            { machine: 'dev', needs: 1 },
            1,
        ]);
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
        const unreadBook = (await listed({ ...given, peers: new Router() })).needs;

        // Then - the claim is dropped and counted, and a book that cannot be read is a need
        expect(got).toStrictEqual([
            'mini build: build is full',
            'mini mini: mini reported 1 need about a machine that is not its own, and they are not listed',
        ]);
        expect(unreadBook.some((one) => one.check === 'devices' && one.unread)).toBe(true);
    });

    test('testAClearOutlivesTheEngine', async () => {
        // Given - a memory, and a need cleared in it
        const shelf = inProcess();
        const given: Given = { checks: checks(), machines: fleet('dev'), shelf: () => shelf };
        const full = (await listed(given)).needs[0] ?? need({});
        const [, cleared] = await invoke(given, 'needs.clear', id(full));

        // When - the brick is composed again on that memory, then on one that cannot be read
        const again = (await listed(given)).needs;
        const count = await compose(given).count(context, 'dev');
        const broken = (await listed({ ...given, shelf: () => unreadable(shelf) })).needs;

        // Then - the need stays cleared, and a memory that cannot be read hides no need
        expect(cleared).toBeUndefined();
        expect([again.some((one) => one.id === full.id), count]).toStrictEqual([false, 0]);
        expect(broken.some((one) => one.id === full.id && !one.cleared)).toBe(true);
    });

    test('testAClearFollowsItsMachineRenamed', async () => {
        // Given - a need of dev cleared, and a clear of another Mac's dev
        const shelf = inProcess();
        const full = [
            {
                name: 'disk',
                read: async () => await Promise.resolve([{ repair: 'free some space', says: 'the disk is full' }]),
            },
        ];
        const on = (machine: string): Given => ({ checks: full, machines: fleet(machine), shelf: () => shelf });
        const first = (await listed(on('dev'))).needs[0] ?? need({});
        await invoke(on('dev'), 'needs.clear', id(first));
        const far = '{"kind":"clearance","says":"the disk is full","from":"mini","machine":"dev","check":"disk"}';
        shelf.plant(clearedStore.name, '0000beef', encoder.encode(far));

        // When - dev is renamed box
        await shelf.rekey(context, [carried('dev', 'box')]);

        // Then - the other Mac's clear is left, box's need is cleared, and a new dev finds its need cleared nowhere
        const [kept, found] = await shelf.get(context, clearedStore.name, '0000beef');
        expect([found, decoder.decode(kept)]).toStrictEqual([true, far]);
        expect((await listed(on('box'))).needs).toStrictEqual([]);
        const fresh = (await listed(on('dev'))).needs;
        expect(fresh.map((one) => [one.id, one.cleared])).toStrictEqual([[first.id, false]]);
    });

    test('testWhatADeviceTriedIsANeedOfThisMacThatOutlivesARestart', async () => {
        // Given - a memory, and a book that lets studio in
        const shelf = inProcess();
        const given: Given = {
            machines: fleet(thisMac),
            peers: book(device('studio', keyOfStudio)),
            shelf: () => shelf,
        };
        const before = intrusions(await listed(given));

        // When - studio tries twice, the engine restarts, the need is cleared, and studio tries again
        const composed = compose(given);
        await composed.tried(context, device('studio', keyOfStudio));
        await composed.tried(context, device('studio', keyOfStudio));
        const restarted = await listed(given);
        const held = compose(given);
        await handlerOf(held.calls, 'needs.clear').invoke(context, id(restarted.needs[0] ?? need({})));
        const afterClear = intrusions(await needsOf(held.calls, '{}'));
        await held.tried(context, device('studio', keyOfStudio));
        const afterFrame = intrusions(await needsOf(held.calls, '{}'));

        // Then - one bad need of this Mac, counted on it, said again at the next frame after a clear
        expect(before).toStrictEqual([]);
        expect(intrusions(restarted)).toStrictEqual([
            'bad: studio tried 2 times to reach what this Mac answers to itself alone, and nothing it sent ran',
        ]);
        expect([restarted.counts[0], restarted.needs[0]?.machine, restarted.needs[0]?.from]).toStrictEqual([
            { machine: thisMac, needs: 1 },
            thisMac,
            thisMac,
        ]);
        expect(afterClear).toStrictEqual([]);
        expect([afterFrame.length, afterFrame[0]?.includes('studio tried 3 times')]).toStrictEqual([1, true]);
    });

    test('testWhatADeviceTriedIsSaidOfItsKeyAloneAndRunsNothing', async () => {
        // Given - a memory where the key of another device tried once
        const shelf = inProcess();
        const at = (...rows: readonly ReturnType<typeof device>[]): Given => ({
            machines: fleet(thisMac),
            peers: book(...rows),
            shelf: () => shelf,
        });
        await compose(at()).tried(context, device('mini', keyOfOther));
        const cases = [
            { rows: [device('mini', keyOfStudio)], want: [] },
            { rows: [device('studio', keyOfStudio)], want: [] },
            { rows: [], want: [] },
            {
                rows: [device('studio', keyOfStudio), device('old-mini', keyOfOther)],
                want: ['bad: old-mini tried once to reach what this Mac answers to itself alone, and nothing it sent ran'],
            },
        ];

        // When - books of each kind are read, the need is shown and fixed, and a far Mac lists
        const read = [];
        for (const one of cases) {
            read.push(intrusions(await listed(at(...one.rows))));
        }
        const given = at(device('old-mini', keyOfOther));
        const tried = (await listed(given)).needs[0] ?? need({});
        const [shown, showError] = await invoke(given, 'needs.show', id(tried));
        const [, fixed] = await invoke(given, 'needs.fix', id(tried));
        const asked = await handlerOf(compose(given).calls, 'needs.list').invoke(
            admitting(context, device('laptop')),
            '{}',
        );
        const told = needsFrom(asked);

        // Then - said of its key alone, carrying no call, fixed by hand, and never told to a far Mac
        expect(read).toStrictEqual(cases.map((one) => one.want));
        expect([shown.includes('"fix"'), showError, tried.repair]).toStrictEqual([
            false,
            undefined,
            'if old-mini is not a Mac of yours, forget it at this Mac: it reaches nothing from then on',
        ]);
        expect(code(fixed)).toBe('findings.by-hand');
        expect(intrusions(told)).toStrictEqual([]);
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
        const { needs } = await listed({ checks: checks(), machines: fleet('dev'), reporters: reporting(silent) });
        const last = needs.at(-1);

        // Then - it is one unread need of that Mac, ranked last, with no call
        expect(needs).toHaveLength(2);
        expect([last?.from, last?.machine, last?.unread, last?.fix, last?.says]).toStrictEqual([
            'Mac mini',
            'Mac mini',
            true,
            undefined,
            'what Mac mini needs could not be read: the machine is stopped',
        ]);
    });
});
