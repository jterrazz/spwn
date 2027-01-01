import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import type { Ran } from '../../../../hypervisor/contract/hypervisor.ts';
import {
    lockable,
    lockedAgain,
    order,
    ownKey,
} from '../../../__tests__/machine/lockdown/lockable.ts';
import { another, code, keep, owned, pinned } from '../../../__tests__/machine/owned.ts';
import { unlocked, unreached, unready } from '../../../contract/modes.ts';
import { macOS } from '../../../internal/domain/machine.ts';
import type { Host } from '../../../internal/infrastructure/own/host.ts';

const context = background();
const [answers = '', makes = ''] = ownKey;
const print = '/bin/cat /etc/ssh/ssh_host_ed25519_key.pub';
const flush = '/bin/sync';
const machine = { ...order, id: 'dev', image: 'base', name: 'dev', network: 'nat' } as const;

// value: a clone that holds the host key of its image until it makes its own, each time another: what it ran, and what it
// answers a line instead of its own answer.
function cloned(
    answer: (line: string) => Promise<Ran | undefined> | Ran | undefined = () => undefined,
): {
    readonly host: Host;
    readonly pins: () => Promise<readonly [key: string | undefined, due: boolean | undefined]>;
    readonly ran: string[];
    readonly technology: Technology;
} {
    const ran: string[] = [];
    let key = another;
    const technology = new Technology({ disk: 20, name: 'base' });
    technology.inside = async (_name, command) => {
        const line = command.join(' ');
        ran.push(line);
        const said = await answer(line);
        if (said !== undefined) {
            return said;
        }
        if (line === makes) {
            key = pinned;
        }
        return { exit: 0, output: line === print ? `${key}\n` : '' };
    };
    const host = owned(technology, inProcess());
    return {
        host,
        pins: async () => {
            const [kept] = await host.book.get(context, 'dev');
            return [kept?.host_key, kept?.host_key_due];
        },
        ran,
        technology,
    };
}

describe('hostkeys', () => {
    test('a new machine makes its own host key before one is read, and that one is pinned, once in its life', async () => {
        // Given - a machine made from an image, whose clone holds the key of that image
        const c = cloned();
        await c.host.create(context, machine);
        const before = await c.pins();

        // When - it is started, stopped and started again
        await c.host.start(context, 'dev');
        const first = [...c.ran];
        const pins = await c.pins();
        await c.host.stop(context, 'dev');
        c.ran.length = 0;
        await c.host.start(context, 'dev');

        // Then - its own key alone is ever pinned, nothing is owed any more, and the second start made none
        expect([before, first, pins, c.ran]).toStrictEqual([
            [undefined, true],
            [answers, makes, print, flush],
            [pinned, undefined],
            [print],
        ]);
    });

    test.each(['linux', macOS])(
        'a machine made before Spwn did so keeps its host key, pinned or not, on %s',
        async (system) => {
            // Given - a machine whose record says nothing of its host key
            const shelf = inProcess();
            keep(shelf, 'dev', system);
            const technology = new Technology({ name: 'dev' });
            const ran: string[] = [];
            technology.inside = async (_name, command) => {
                ran.push(command.join(' '));
                return await Promise.resolve({ exit: 0, output: `${another}\n` });
            };
            const host = owned(technology, shelf);

            // When - it is started, stopped and started again
            await host.start(context, 'dev');
            await host.stop(context, 'dev');
            await host.start(context, 'dev');

            // Then - its key was pinned as it is, and never made again
            const [kept] = await host.book.get(context, 'dev');
            expect([ran.includes(makes), kept?.host_key]).toStrictEqual([false, another]);
        },
    );

    test.each([
        ['the step that makes it fails', makes, unreached.code],
        ['its new key is not read', print, unready.code],
        ['its new key is not put on its disk', flush, unready.code],
    ])(
        'a first start where %s stops the machine with nothing pinned, and the next one makes the key from the beginning',
        async (_what, fails, said) => {
            // Given - a new machine whose guest fails one step, at its first start alone
            let broken = true;
            const c = cloned(
                async (line) =>
                    await Promise.resolve(
                        broken && line === fails
                            ? { errors: 'no', exit: 1, output: '' }
                            : undefined,
                    ),
            );
            await c.host.create(context, machine);

            // When - it is started, then started again
            const refused = await code(c.host.start(context, 'dev'));
            const runs = c.technology.where('dev');
            const asked = c.ran.filter((line) => line === makes).length;
            const between = await c.pins();
            broken = false;
            c.ran.length = 0;
            await c.host.start(context, 'dev');

            // Then - stopped, asked once in that boot, still owed; the next start made it and pinned it
            expect([refused, runs, asked, between, c.ran, await c.pins()]).toStrictEqual([
                said,
                '',
                1,
                [undefined, true],
                [answers, makes, print, flush],
                [pinned, undefined],
            ]);
        },
    );

    test('a first start its owner cancels while the key is made stops the machine, still owed its key', async () => {
        // Given - a new machine, its start cancelled by the step that makes its key
        const [asked, cancel] = withCancel(context);
        const c = cloned((line) => {
            if (line === makes) {
                cancel();
                throw new Error('the call ended');
            }
        });
        await c.host.create(context, machine);

        // When - it is started
        const refused = await code(c.host.start(asked, 'dev'));

        // Then - refused, stopped, no key read after it, and owed still
        expect([refused !== '', c.technology.where('dev'), c.ran, await c.pins()]).toStrictEqual([
            true,
            '',
            [answers, makes],
            [undefined, true],
        ]);
    });

    test('a guest whose agent never answers is late, and no key of it is made nor read', async () => {
        // Given - a new machine whose agent refuses every command
        const c = cloned(async () => await Promise.resolve({ exit: 1, output: '' }));
        await c.host.create(context, machine);

        // When - it is started
        const refused = await code(c.host.start(context, 'dev'));

        // Then - late, stopped, asked nothing but whether it answers
        expect([refused, c.technology.where('dev'), [...new Set(c.ran)]]).toStrictEqual([
            unready.code,
            '',
            [answers],
        ]);
    });

    test('a macOS machine whose lockdown failed on its own key makes it again at its next start, and one pinned never does', async () => {
        // Given - a new machine whose image declares a lockdown, and whose guest fails to make its key once
        let broken = true;
        const l = lockable(
            async (line) =>
                await Promise.resolve(
                    broken && line === makes ? { exit: 1, output: '' } : undefined,
                ),
        );
        await l.host.create(context, order);

        // When - it is started three times
        const refused = await code(l.host.start(context, 'mac-1'));
        const first = [...l.ran];
        broken = false;
        l.ran.length = 0;
        await l.host.start(context, 'mac-1');
        const second = l.ran.slice(0, 3);
        await l.host.stop(context, 'mac-1');
        l.ran.length = 0;
        await l.host.start(context, 'mac-1');

        // Then - unlocked with no key read; made and read at the second; the third is the lockdown of a known machine
        const seen = { first, refused, second, third: l.ran };
        expect(seen).toStrictEqual({
            first: ownKey,
            refused: unlocked.code,
            second: [...ownKey, lockedAgain[0] ?? ''],
            third: lockedAgain,
        });
    });

    test('a macOS machine kept behind the Mac makes its key once in its first start', async () => {
        // Given - a new machine whose image declares a lockdown, and that asks for no network
        const l = lockable(
            async (line) =>
                await Promise.resolve(
                    line === print ? { exit: 0, output: `${pinned}\n` } : undefined,
                ),
        );
        await l.host.create(context, { ...order, network: 'nat' });

        // When - it is started
        await l.host.start(context, 'mac-1');

        // Then - one key was made, before the first was read
        expect([
            l.ran.filter((line) => line === makes).length,
            l.ran.indexOf(makes) < l.ran.indexOf(lockedAgain[0] ?? ''),
        ]).toStrictEqual([1, true]);
    });

    test('a hypervisor that runs no guest of its own has none make a key, and its start says none will', async () => {
        // Given - a new machine where no guest is native, and one where they are
        const c = cloned();
        const native = cloned();
        Object.assign(c.technology, { nativeGuests: false });
        await c.host.create(context, machine);
        await native.host.create(context, machine);

        // When - the start of each is read before it is run
        const step = 'Have dev make its own host key';
        const plans = [
            await c.host.previewStart(context, 'dev'),
            await native.host.previewStart(context, 'dev'),
        ].map(({ steps }) => steps.includes(step));
        await c.host.start(context, 'dev');
        await native.host.start(context, 'dev');
        const after = await native.host.previewStart(context, 'dev');

        // Then - the first pins the key it read; the second says it makes one, until it has
        expect([plans, c.ran.includes(makes), await c.pins()]).toStrictEqual([
            [false, true],
            false,
            [another, undefined],
        ]);
        expect([native.ran.includes(makes), after.steps.includes(step)]).toStrictEqual([
            true,
            false,
        ]);
    });
});
