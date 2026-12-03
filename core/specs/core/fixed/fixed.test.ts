import { admitting, presenting } from '../../../engine/device/contract/presented.ts';
import type { GuestRun, RootPort } from '../../../engine/system/contract/root.ts';
import { Program as Words } from '../../../kernel/command/command.ts';
import { background } from '../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../kernel/record/process.ts';
import { fake } from '../../../machine/hypervisor/specs/__setup__/fake.ts';
import {
    hostKey,
    Technology,
} from '../../../machine/hypervisor/specs/__setup__/technology.adapter.ts';
import { own } from '../../../machine/machine/composition.ts';
import { powerOff } from '../../../machine/machine/internal/domain/machine.ts';
import { programPath } from '../../../machine/machine/internal/domain/program.ts';
import {
    fingerprint,
    Keyed,
} from '../../../machine/machine/internal/infrastructure/own/lockdown.ts';
import { built, Guest } from '../../../machine/machine/specs/machine/__setup__/guest.ts';
import { made, sudoer } from '../../../machine/machine/specs/machine/__setup__/owned.ts';
import {
    deviceLine,
    KeyedGuest,
    lined,
} from '../../../machine/machine/specs/machine/keyed/__setup__/keyed.ts';
import { device } from '../__setup__/bench.ts';

const context = background();

// value: the context of a call a paired Mac asked through the link's door.
const far = admitting(presenting(context, device), {
    channels: [],
    fingerprint: 'SHA256:proof',
    name: 'mini',
    paired: '1970-01-01T00:00:00Z',
});

// value: the guest's raw port of root as a proof stands it, writing each list of steps it is asked to authorize, each
// step by its program and words.
function recording(asked: string[][]): (name: string, spwns: boolean, run: GuestRun) => RootPort {
    return (name, spwns, run) => {
        const port = sudoer(name, spwns, run);
        return {
            authorize: async (authorizing, steps) => {
                asked.push(
                    steps.map((step) =>
                        [step.command.program, ...(step.command.args ?? [])].join(' '),
                    ),
                );
                return await port.authorize(authorizing, steps);
            },
        };
    };
}

describe('fixed', () => {
    test("a far start and a far delete run as root only the fleet's two fixed guest step lists: this Mac's key at the boot, the poweroff at the end", async () => {
        // Given - the machines over a guest that lets in this Mac's key, made at This Mac, the raw guest port recording
        const [answered] = deviceLine();
        const inside = new KeyedGuest();
        const technology = new Technology({ disk: 300, name: 'base' }).leases(
            'dev',
            'behind',
            '192.168.64.7',
        );
        technology.inside = async (name, command) => await inside.inside(name, command);
        const guest = new Guest(fingerprint(hostKey)).lay(programPath, built('0.1.0'));
        const asked: string[][] = [];
        const fleet = own({
            clock: () => made,
            key: lined(answered),
            open: async () => await Promise.resolve(fake(technology)),
            programs: new Map(),
            reach: async () => await Promise.resolve(guest),
            root: recording(asked),
            shelf: inProcess(),
        });
        const words = new Words({ calls: fleet.calls, name: 'spwn' });
        await words.told(context, ['machines', 'create', 'dev', '--image', 'base']);

        // When - a paired Mac starts it; This Mac stops it; the paired Mac deletes it, then starts one it never made
        const started = await words.told(far, ['machines', 'start', 'dev']);
        const atStart = [...asked];
        await words.told(context, ['machines', 'stop', 'dev', '--yes']);
        const atStop = asked.slice(atStart.length);
        const deleted = await words.told(far, ['machines', 'delete', 'dev', '--confirm', 'dev']);
        const none = await words.told(far, ['machines', 'start', 'byhand']);

        // Then - each answered but the last; root asked the key's steps at the start, the poweroff at the stop, no more
        const key = await new Keyed({ own: lined(answered) }).install(context, 'linux');
        const [program, args] = powerOff('linux');
        expect([started[2], deleted[2], none[2] === '']).toStrictEqual(['', '', false]);
        expect([atStart, atStop, asked.length]).toStrictEqual([
            [key.map((step) => [step.command.program, ...(step.command.args ?? [])].join(' '))],
            [[[program, ...args].join(' ')]],
            2,
        ]);
    });
});
