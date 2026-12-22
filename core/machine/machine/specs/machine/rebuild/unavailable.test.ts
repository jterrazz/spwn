import { given, named, withheld } from '../../../../../kernel/confirmation/confirmation.ts';
import { from } from '../../../../../kernel/failure/mode.ts';
import { pin } from '../../../internal/infrastructure/own/boot.ts';
import { written } from '../../../internal/infrastructure/own/record.ts';
import { another, code, owned } from '../__setup__/owned.ts';
import { rebuilding } from '../__setup__/rebuilding.ts';

const reason = 'rebuild is not available yet: it needs identity-bound hypervisor ports';
const unavailable = 'machine.rebuild-unavailable';

describe('unavailable', () => {
    test('a previously interrupted replacement has no path to verification after reopening', async () => {
        // Given - the old pending claim survives a restart
        const { context, host, shelf, technology } = rebuilding();
        const [record] = await host.book.get(context, 'dev');
        if (!record) {
            throw new Error('missing record');
        }
        await host.book.put(
            context,
            'dev',
            written({ ...record, ephemeral: false, operation: 'rebuild:pending' }),
        );
        const reopened = owned(technology, shelf);
        const before = await shelf.all(context);
        const dialed: string[] = [];
        reopened.reach = async () => {
            dialed.push('dial');
            throw new Error('unexpected dial');
        };
        const started = await code(reopened.start(context, 'dev'));
        const print = await code(reopened.pinned(context, 'dev'));
        const dial = await code(reopened.dial(context, 'dev', 'fingerprint'));
        const first = await code(
            pin(context, reopened, 'dev', { exit: 0, output: another, errors: '' }),
        );
        const after = await shelf.all(context);
        // Then - no guest, key or connection changed
        expect([started, print, dial, first]).toStrictEqual(
            Array.from({ length: 4 }, () => 'machine.unpinned'),
        );
        expect([technology.asked(), dialed]).toStrictEqual([[], []]);
        expect(after).toStrictEqual(before);
    });

    test.each([{ flags: [] }, { flags: ['--yes'] }, { flags: ['--confirm', 'dev'] }])(
        'the command refuses before opening the host with %j',
        async ({ flags }) => {
            // Given - the original disk is running and the user may have supplied the former word
            const { ask, technology, host, shelf, context } = rebuilding(true);
            const before = await shelf.all(context);
            const opens: string[] = [];
            const { open } = host;
            Object.assign(host, {
                open: async () => {
                    opens.push('open');
                    return await open(context);
                },
            });
            const answer = await ask('rebuild', 'dev', ...flags);
            // Then - even reading inventory would violate the refusal
            const message =
                flags[0] === '--yes'
                    ? 'command.bad-usage: --yes is not an option here. Usage: spwn machines rebuild <machine> [--confirm <machine>] [--json]'
                    : unavailable;
            expect(answer).toStrictEqual([2, '', message]);
            expect(opens).toStrictEqual([]);
            expect(technology.asked()).toStrictEqual([]);
            const after = await shelf.all(context);
            expect(after).toStrictEqual(before);
        },
    );

    test('the engine refuses every context without registering a job or touching the host', async () => {
        // Given - ordinary, approved, typed and unattended invocations of the handler
        const { calls, context, host, technology, shelf } = rebuilding();
        const before = await shelf.all(context);
        const handler = calls.find((one) => one.meta().name === 'machines.rebuild');
        if (!handler) {
            throw new Error('missing rebuild refusal');
        }
        const opens: string[] = [];
        const { open } = host;
        Object.assign(host, {
            open: async () => {
                opens.push('open');
                return await open(context);
            },
        });
        const typed = named(context, 'dev');
        const results = [];
        for (const one of [context, given(context), typed, withheld(typed)]) {
            try {
                await handler.invoke(one, '{"machine":"dev"}');
                results.push('ran');
            } catch (error) {
                const { mode } = from(error);
                results.push([mode.code, mode.when]);
            }
        }
        // Then - this call is always a refusal, including on an already approved connection
        expect(results).toStrictEqual(Array.from({ length: 4 }, () => [unavailable, reason]));
        expect(handler.meta().lasts).not.toBe('operation');
        expect(opens).toStrictEqual([]);
        expect(technology.asked()).toStrictEqual([]);
        const after = await shelf.all(context);
        expect(after).toStrictEqual(before);
    });
});
