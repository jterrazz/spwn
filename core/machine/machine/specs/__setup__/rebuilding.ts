import { Program } from '../../../../kernel/command/command.ts';
import { background } from '../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../kernel/record/process.ts';
import { fake } from '../../../hypervisor/specs/__setup__/fake.ts';
import { Technology } from '../../../hypervisor/specs/__setup__/technology.adapter.ts';
import { base, forRebuild, plant } from '../../../image/specs/image/__setup__/images.ts';
import type { Given } from '../../composition.ts';
import { over } from '../../composition.ts';
import { Host } from '../../internal/infrastructure/own/host.ts';
import { store, written } from '../../internal/infrastructure/own/record.ts';

function initial(running: boolean, pin: string, disk: number) {
    const shelf = inProcess();
    plant(shelf, {
        name: 'base',
        guest: 'base-disk',
        source: base,
        fetched: '2026-01-01T00:00:00Z',
    });
    const technology = new Technology(
        { name: 'base', disk: 10, identity: 'base-disk' },
        { name: 'dev', disk, running, identity: 'original-disk' },
    );
    shelf.plant(
        store.name,
        'dev',
        written({
            id: 'dev',
            name: 'Workshop',
            made: '2026-01-01T00:00:00Z',
            image: 'before',
            guest: 'original-disk',
            completed: '2026-01-01T00:01:00.000Z',
            system: 'linux',
            ephemeral: true,
            network: 'nat',
            host_key: pin,
        }),
    );
    return { shelf, technology };
}

export function rebuilding(running = false, pin = '', disk = 40, boot = 50) {
    const { shelf, technology } = initial(running, pin, disk);
    const answers = { invalid: false, file: 'dev.yaml', free: 50_000_000_000, image: 'base' };
    const host = new Host({
        open: async () => await Promise.resolve(fake(technology)),
        clock: () => new Date('2026-01-03T00:00:00Z'),
        shelf,
        boot,
        look: 1,
        grace: 50,
        volume: volume(answers),
    });
    Object.assign(host, forRebuild(shelf, host.open));
    const given: Given = {
        machinefiles: {
            declared: async (_context, id) =>
                await Promise.resolve([
                    id === 'dev' ? answers.file : '',
                    '',
                    answers.file !== '',
                ] as const),
            resolved: async () => {
                if (answers.invalid) {
                    throw new Error('invalid file');
                }
                return await Promise.resolve(new Map([['image', JSON.stringify(answers.image)]]));
            },
            follow: async () => {
                await Promise.reject(new Error('the existing follow must stay'));
            },
        },
    };
    const { calls } = over(host, [], given);
    const program = new Program({ calls, name: 'spwn' });
    const controller = new AbortController();
    const context = { ...background(), signal: controller.signal };
    const ask = async (...words: string[]) => await program.told(context, ['machines', ...words]);
    const rebuild = async (name = 'dev') => await ask('rebuild', name, '--confirm', name);
    return { answers, ask, calls, context, controller, given, host, rebuild, shelf, technology };
}

function volume(answers: { free: number }) {
    return {
        path: 'data',
        runner: {
            run: async () =>
                await Promise.resolve({
                    exit: 0,
                    errors: '',
                    output: `Filesystem 1024-blocks Used Available Capacity Mounted on\n/dev/data 99999999 12345 ${String(answers.free / 1024)} 1% /data\n`,
                }),
        },
    };
}
