import { compose as findings } from '@spwn/core/engine/findings';
import { given } from '@spwn/core/kernel/confirmation/confirmation';
import { background } from '@spwn/core/kernel/confirmation/context';
import { from } from '@spwn/core/kernel/failure/mode';
import { inProcess } from '@spwn/core/kernel/record/process';
import { over, shownBy } from '@spwn/core/machine/machine';
import { compose as journal } from '@spwn/primitives/journal';

import { found } from '../../../__tests__/__setup__/lasting.ts';
import { guarded, One } from '../../../guarded.ts';

const alpha = { ephemeral: true, id: 'alpha', name: 'Alpha', state: 'stopped' } as const;
const beta = { ephemeral: true, id: 'beta', name: 'Beta', state: 'running' } as const;
const at = '2026-11-30T12:00:00Z';

async function unexpected(): Promise<never> {
    return await Promise.reject(new Error('unexpected guest operation'));
}

async function done(): Promise<void> {
    await Promise.resolve();
}

function composed(first: string) {
    const fleet = over(
        {
            console: unexpected,
            create: unexpected,
            delete: async (): Promise<undefined> => {
                await Promise.resolve();
                return undefined;
            },
            machines: async () =>
                await Promise.resolve(first === 'Alpha' ? [alpha, beta] : [beta, alpha]),
            rename: unexpected,
            resize: unexpected,
            run: unexpected,
            sized: async () => await Promise.resolve({}),
            start: done,
            stop: done,
            watch: unexpected,
        },
        [],
    );
    const { find: locate } = fleet;
    const shown = shownBy(fleet.calls);
    const needs = findings({
        checks: [
            {
                name: 'disk',
                read: async () =>
                    await Promise.resolve([{ repair: 'make room', says: 'disk full' }]),
            },
        ],
        machines: fleet.names,
        stopped: shown.stopped,
    });
    const kept = journal(inProcess(), () => new Date(at));
    const actions = ['machines.stop', 'machines.start', 'machines.cleanup'].map((name) => {
        const act = found(fleet.calls, name);
        return {
            ...act,
            invoke: async (...args: Parameters<typeof act.invoke>) => {
                await shown.sized(args[0], 'alpha');
                await locate(args[0], 'beta');
                await fleet.resolve(args[0], 'alpha');
                await shown.stopped(args[0], 'beta');
                return await act.invoke(...args);
            },
        };
    });
    const calls = guarded(new One(), background(), {
        calls: [...needs.calls, ...actions, ...kept.calls],
        keep: kept.keep,
        log: { write: () => undefined },
        now: () => 0,
    });
    return { calls, needs };
}

describe('targets', () => {
    test.each(['Alpha', 'Beta'])('needs.fix scans the fleet with %s first', async (first) => {
        // Given - only Beta has a finding, and neither request names a machine
        const { calls, needs } = composed(first);
        const context = background();
        const [need] = await needs.of(context, 'beta');
        expect(need?.machine).toBe('beta');
        const fix = found(calls, 'needs.fix');
        const refusal = async (id: string) =>
            await fix
                .invoke(context, JSON.stringify({ id }))
                .catch((error: unknown) => from(error).mode.code);
        const refusals = [await refusal(need?.id ?? ''), await refusal('deadbeef')];

        // Then - neither refusal names a guest
        expect(refusals).toStrictEqual(['findings.by-hand', 'findings.no-need']);
        const line = { at, call: 'needs.fix', actor: 'need-fix', took: 0, outcome: 'refused' };
        const answer = await found(calls, 'journal.show').invoke(context, '{}');
        expect(answer).toStrictEqual({
            damaged: [],
            lines: [
                {
                    ...line,
                    failure: 'findings.by-hand',
                    sentence: 'the need has no call that fixes it: its repair is said in words',
                },
                {
                    ...line,
                    failure: 'findings.no-need',
                    sentence: 'nothing needs the owner under that id now',
                },
            ],
        });
    });

    test('several lookups before a targeted stop, a targeted start and a fleet cleanup cannot supply a target', async () => {
        // Given - both acts read Alpha and Beta before acting
        const { calls } = composed('Alpha');
        const context = given(background());
        await found(calls, 'machines.stop').invoke(context, '{"machine":"beta"}');
        await found(calls, 'machines.start').invoke(context, '{"name":"alpha"}');
        await found(calls, 'machines.cleanup').invoke(context, '{}');

        // Then - the stop names Beta, the start Alpha and the cleanup names neither guest
        const line = { at, actor: 'you', took: 0, outcome: 'done' };
        const answer = await found(calls, 'journal.show').invoke(context, '{}');
        expect(answer).toStrictEqual({
            damaged: [],
            lines: [
                { ...line, call: 'machines.stop', target: 'Beta' },
                { ...line, call: 'machines.start', target: 'Alpha' },
                { ...line, call: 'machines.cleanup' },
            ],
        });
    });
});
