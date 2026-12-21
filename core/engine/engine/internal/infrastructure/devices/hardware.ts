import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Hardware } from '../../../../device/contract/device.ts';
import type { Runner } from '../../../../system/contract/local.ts';

const args = ['machdep.cpu.brand_string', 'hw.model', 'hw.ncpu', 'hw.memsize', 'kern.boottime'];

function count(raw: string | undefined): number | undefined {
    const value = raw !== undefined && /^\d+$/u.test(raw) ? Number(raw) : 0;
    return Number.isSafeInteger(value) && value > 0 ? value : undefined;
}

function read(output: string) {
    const fields = new Map<string, string>();
    for (const line of output.split('\n')) {
        const colon = line.indexOf(':');
        const value = line.slice(colon + 1).trim();
        if (colon > 0 && value !== '') {
            fields.set(line.slice(0, colon), value);
        }
    }
    return fields;
}

// invariant: read by key so a missing sysctl never shifts another value into its place.
export function hardwareOf(
    world: { readonly mac?: boolean; readonly programs?: Runner },
    clock: { readonly now: () => Date },
) {
    const { programs } = world;
    if (world.mac !== true || programs === undefined) {
        return { clock };
    }
    const hardware = async (context: Context): Promise<Hardware> => {
        const { output } = await programs.run(context, {
            program: '/usr/sbin/sysctl',
            args,
            env: ['PATH=/usr/bin:/bin'],
            most: 4096,
        });
        const fields = read(output);
        const chip = fields.get('machdep.cpu.brand_string') ?? fields.get('hw.model');
        const cores = count(fields.get('hw.ncpu'));
        const memoryBytes = count(fields.get('hw.memsize'));
        const boot = count(
            /^\{\s*sec\s*=\s*(?<seconds>\d+),/u.exec(fields.get('kern.boottime') ?? '')?.groups
                ?.seconds,
        );
        const uptime =
            boot === undefined ? undefined : Math.floor(clock.now().getTime() / 1000) - boot;
        return {
            ...(chip === undefined ? {} : { chip }),
            ...(cores === undefined ? {} : { cores }),
            ...(memoryBytes === undefined ? {} : { memoryBytes }),
            ...(uptime === undefined || uptime < 0 ? {} : { uptimeSeconds: uptime }),
        };
    };
    return { clock, hardware };
}
