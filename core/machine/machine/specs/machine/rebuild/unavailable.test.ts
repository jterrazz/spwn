import { given, named, withheld } from '../../../../../kernel/confirmation/confirmation.ts';
import { from } from '../../../../../kernel/failure/mode.ts';
import { rebuilding } from '../../__setup__/rebuilding.ts';

const reason = 'rebuild is not available yet: it needs identity-bound hypervisor ports';
const unavailable = 'machine.rebuild-unavailable';

describe('unavailable', () => {
    test.each([{ flags: [] }, { flags: ['--yes'] }, { flags: ['--confirm', 'dev'] }])(
        'the command refuses before opening the host with %j',
        async ({ flags }) => {
            // Given - the original disk is running and the user may have supplied the former word
            const { ask, technology, host, shelf, context } = rebuilding(true);
            const before = await shelf.all(context);
            const opens: string[] = [];
            const { open } = host;
            Object.assign(host, { open: () => { opens.push('open'); return open(context); } });
            const answer = await ask('rebuild', 'dev', ...flags);
            // Then - even reading inventory would violate the refusal
            expect(answer).toStrictEqual([2, '', `${unavailable}: ${reason}`]);
            expect(opens).toStrictEqual([]);
            expect(technology.asked()).toStrictEqual([]);
            expect(await shelf.all(context)).toStrictEqual(before);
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
        Object.assign(host, { open: () => { opens.push('open'); return open(context); } });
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
        expect(await shelf.all(context)).toStrictEqual(before);
    });
});
