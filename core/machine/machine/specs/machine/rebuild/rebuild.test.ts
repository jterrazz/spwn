import { given, named, withheld } from '../../../../../kernel/confirmation/confirmation.ts';
import { hostKey } from '../../../../hypervisor/specs/__setup__/technology.adapter.ts';
import { store } from '../../../internal/infrastructure/own/record.ts';
import { rebuilding } from '../../__setup__/rebuilding.ts';
import { code, another as pinned } from '../__setup__/owned.ts';

describe('rebuild', () => {
    test('a yes or the night carrying a name never grants a rebuild', async () => {
        // Given - the owned host with a followed machine
        const { calls, context, technology } = rebuilding();
        const act = calls.find((one) => one.meta().name === 'machines.rebuild');
        if (!act) {
            throw new Error('missing rebuild');
        }
        const raw = '{"machine":"dev"}';
        const yes = await code(act.invoke(given(context), raw));
        const asleep = withheld(named(context, 'dev'));
        const night = await code(act.invoke(asleep, raw));
        // Then - neither word authorizes replacement
        expect([yes, night]).toStrictEqual([
            'confirmation.name-needed',
            'confirmation.name-needed',
        ]);
        expect(technology.asked()).toStrictEqual([]);
    });

    test('refuses before touching a disk', async () => {
        // Given - the owned host with a followed machine
        const { answers, rebuild, technology } = rebuilding();
        const here = await rebuild('This Mac');
        answers.file = '';
        const none = await rebuild();
        answers.file = 'dev.yaml';
        answers.free = 38_000_000_000;
        const full = await rebuild();
        // Then - all three refusals precede changes
        expect([here[2], none[2], full[2]]).toStrictEqual([
            'machine.this-mac: This Mac',
            'machine.unfollowed: dev',
            'machine.no-room: Workshop: 2000000000 bytes missing',
        ]);
        expect(technology.asked()).toStrictEqual([]);
    });

    test('a failed make keeps the running disk, record and pin intact', async () => {
        // Given - the owned host with a followed machine
        const { context, rebuild, shelf, technology, host } = rebuilding(true, pinned);
        const before = await shelf.get(context, store.name, 'dev');
        technology.create = async () => await Promise.reject(new Error('clone failed'));
        const failed = await rebuild();
        const after = await shelf.get(context, store.name, 'dev');
        const trusted = await host.pinnedKey(context, pinned);
        const fleet = await host.machines(context);
        // Then - the original stays exactly as it was
        expect(failed[2]).toContain('machine.host-failed');
        expect([after, trusted]).toStrictEqual([before, true]);
        expect(fleet.map((m) => [m.id, m.state, m.disk])).toStrictEqual([['dev', 'running', 40]]);
        expect(technology.asked()).toStrictEqual([]);
    });

    test.each(['delete', 'start'] as const)(
        'a failed %s leaves both disks named and listed',
        async (step) => {
            // Given - the owned host with a followed machine
            const { context, rebuild, host, technology } = rebuilding(true, pinned);
            if (step === 'delete') {
                technology.delete = async () => {
                    await Promise.reject(new Error('busy'));
                };
            } else {
                host.start = async () => {
                    await Promise.reject(new Error('boot refused'));
                };
            }
            const result = await rebuild();
            const fleet = await host.machines(context);
            // Then - the refusal identifies the two retained guests
            expect(fleet.map((one) => one.name)).toStrictEqual(['Workshop', 'rebuild-old']);
            const why = result[2];
            expect(why).toContain('Workshop');
            expect(why).toContain('rebuild-old');

            expect(why).toContain('machine.host-failed');
        },
    );

    test('a running machine takes the new disk, keeps its identity and size, and pins only the new key', async () => {
        // Given - the owned host with a followed machine
        const { context, rebuild, host, technology } = rebuilding(true, pinned);
        host.sized = async () => await Promise.resolve({ cpus: 4, memory: 4096 });
        const result = await rebuild('Workshop');
        const [record] = await host.book.get(context, 'dev');
        const pins = [
            await host.pinnedKey(context, pinned),
            await host.pinnedKey(context, hostKey),
        ];
        const fleet = await host.machines(context);
        // Then - identity, configuration and power state survive the new pin
        expect(result).toStrictEqual([
            0,
            '{"id":"dev","name":"Workshop","state":"running","disk":40,"ephemeral":true}\n',
            '',
        ]);
        expect(technology.asked().some((line) => line.endsWith(' 4 4096 40'))).toBe(true);
        expect(record).toMatchObject({
            ephemeral: true,
            name: 'Workshop',
            network: 'nat',
            image: 'base',
            made: '2026-01-01T00:00:00Z',
        });
        expect([pins, fleet.map((m) => m.id)]).toStrictEqual([[false, true], ['dev']]);
    });
});
