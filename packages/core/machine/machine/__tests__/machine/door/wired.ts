import { Program as Words } from '../../../../../kernel/command/command.ts';
import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { fake } from '../../../../hypervisor/__tests__/environment/fake.ts';
import {
    hostKey,
    Technology,
} from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import { creationOf, own } from '../../../composition.ts';
import type { Caller, Program } from '../../../composition.ts';
import { programPath } from '../../../internal/domain/program.ts';
import { fingerprint } from '../../../internal/infrastructure/own/lockdown.ts';
import { built, Guest } from '../guest.ts';
import { deviceLine, KeyedGuest, lined } from '../keyed.ts';
import { made, sudoer } from '../owned.ts';
import { dialed } from './stood.ts';
import type { Asked, Opened } from './stood.ts';

const steps = new Set(['sh', 'stat']);

type Called = { readonly caller: Caller; readonly context: Context };

// value: an engine over that Mac: its doors begun, who called, and its command line. Its sshd says what the proof does,
// to root alone.
async function engineOver(
    { guest, shelf, technology }: World,
    programs: ReadonlyMap<string, Program>,
    sshd: Asked,
) {
    const openings: Opened[] = [];
    const calls: Called[] = [];
    const brought: string[] = [];
    const fleet = own({
        clock: () => made,
        key: lined(deviceLine()[0]),
        knows: async () => await Promise.resolve(true),
        open: async () => await Promise.resolve(fake(technology)),
        programs,
        reach: async (
            _context,
            _address,
            _print,
            { brings = 'command', machine = 'its key' } = {},
        ) => {
            brought.push(`${machine} ${brings}`);
            const { allows, ...door } = dialed(sshd, [], openings);
            return await Promise.resolve({
                ...door,
                run: async (context, words, ...rest) => {
                    if (words[0] === 'as-root' && words.includes('/usr/sbin/sshd')) {
                        const output = new TextEncoder().encode(await allows(context));
                        return { errors: '', exit: 0, output };
                    }
                    return steps.has(words[0] ?? '') &&
                        (words[0] !== 'sh' || words.includes('engine.sock'))
                        ? await door.run(context, words, ...rest)
                        : await guest.run(context, words, ...rest);
                },
            });
        },
        root: sudoer,
        shelf,
    });
    const words = new Words({ calls: fleet.calls, name: 'spwn' });
    const typed = async (...asked: readonly string[]): Promise<string> => {
        const said = await words.told(given(background()), asked);
        return said.join('');
    };
    const [context, end] = withCancel(background());
    const begin = async (): Promise<void> => {
        await fleet.engines.doors(context, (lived, _connection, caller) => {
            calls.push({ caller, context: lived });
        });
    };
    return { begin, brought, calls, end, openings, typed };
}

type World = {
    readonly guest: Guest;
    readonly shelf: ReturnType<typeof inProcess>;
    readonly technology: Technology;
};

// value: a Mac holding the Linux machine dev that runs the engine's own fleet, its doors begun, with the programs a
// build ships: its openings, who called, the instant its disk was made, which a proof changes or takes away, and how often it was asked for, its guest, its record,
// its command line, and another engine opened over it once that one has ended.
export async function wired(programs: ReadonlyMap<string, Program>, sshd: Asked = {}) {
    const inside = new KeyedGuest();
    const technology = new Technology({ disk: 300, name: 'base' }).leases(
        'dev',
        'behind',
        '192.168.64.7',
    );
    const disk = { asked: 0, born: '5' };
    const mark = technology.identity.bind(technology);
    technology.identity = async (...asked) => {
        disk.asked += 1;
        return disk.born === '' ? '' : `${await mark(...asked)}/1/2/3/4/${disk.born}`;
    };
    technology.inside = async (name, command) => await inside.inside(name, command);
    const guest = new Guest(fingerprint(hostKey)).lay(programPath, built('0.1.0'));
    const shelf = inProcess();
    const world = { guest, shelf, technology };
    const { begin, ...engine } = await engineOver(world, programs, sshd);
    await engine.typed('machines', 'create', 'dev', '--image', 'base');
    await begin();
    const creation = await creationOf(shelf)(background(), 'dev');
    const another = async () => {
        engine.end();
        const next = await engineOver(world, programs, sshd);
        await next.begin();
        return next;
    };
    return { ...engine, another, creation, disk, guest, shelf };
}

// value: once `held` holds, or a second later.
export async function once(held: () => boolean): Promise<void> {
    for (let time = 0; time < 200 && !held(); time += 1) {
        await Bun.sleep(5);
    }
}
