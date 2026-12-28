import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import { Program as Words } from '../../../../../kernel/command/command.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { fake } from '../../../../hypervisor/__tests__/environment/fake.ts';
import {
    hostKey,
    Technology,
} from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import { cleaned, fresh } from '../../../__tests__/machine/copying.ts';
import { built, Guest, shippedOf } from '../../../__tests__/machine/guest.ts';
import { deviceLine, lined } from '../../../__tests__/machine/keyed.ts';
import { another, made, sudoer } from '../../../__tests__/machine/owned.ts';
import { swapped } from '../../../__tests__/machine/swapped.ts';
import { own } from '../../../composition.ts';
import type { Shell } from '../../../composition.ts';
import { programPath } from '../../../internal/domain/program.ts';
import { fingerprint } from '../../../internal/infrastructure/own/lockdown.ts';

const context = background();

// value: where the guest is behind the Mac, at each of its runs.
const behind = '192.168.64.5';

// value: the shell the lockdown's own dial gets, whose every command answers 0: its login by this Mac's key.
const login: Shell = {
    close: async () => {
        await Promise.resolve();
    },
    run: async () => await Promise.resolve({ errors: '', exit: 0, output: new Uint8Array() }),
};

// value: a dial behind the Mac that no guest answers yet, as one to a guest whose network is not up.
function down(address: string): Error {
    return Object.assign(new Error(`connect EHOSTDOWN ${address}:22`), { code: 'EHOSTDOWN' });
}

type Shared = {
    readonly asked: readonly string[];
    readonly at: string;
    readonly dialed: number;
    readonly told: readonly [number, string, string];
    readonly where: string;
};

// value: a Mac whose image `base` runs macOS and declares a lockdown, over the hypervisor's own sequence on a
// technology held in memory, and a home whose folder code/app dev is made nat sharing; dev is then started. The door
// of the home reads that folder as another from the read given on; the guest prints the host keys given, the last
// one kept; after its lockdown, the first dials behind the Mac given find nothing up there; the window is the one
// given.
async function started(
    given: {
        readonly printed?: readonly string[];
        readonly reached?: number;
        readonly swapAt?: number;
        readonly unanswered?: number;
    } = {},
): Promise<Shared> {
    const technology = new Technology({ disk: 300, name: 'base' })
        .mac('base')
        .leases('dev', 'behind', behind);
    const prints = [...(given.printed ?? [hostKey])];
    technology.inside = async (name, command) => {
        if (command.includes('/sbin/shutdown')) {
            technology.halt(name);
        }
        if (!command.includes('/bin/cat')) {
            return await Promise.resolve({ exit: 0, output: '' });
        }
        const key = prints.length > 1 ? prints.shift() : prints[0];
        return await Promise.resolve({ exit: 0, output: `${key ?? ''} root@guest\n` });
    };
    const guest = new Guest(fingerprint(hostKey)).lay(programPath, built('0.2.0'));
    const [files, at] = await fresh();
    mkdirSync(join(at, 'code/app'), { recursive: true });
    const door = swapped(files, 'code/app', { at: given.swapAt ?? 2 ** 30 });
    const hypervisor = fake(technology);
    let dialed = 0;
    let unanswered = given.unanswered ?? 0;
    const [device] = deviceLine();
    const fleet = own({
        clock: () => made,
        home: async () => await Promise.resolve({ account: '', files: door, path: at }),
        key: lined(device),
        locks: async (_context: Context, image: string) => await Promise.resolve(image === 'base'),
        open: async () => await Promise.resolve(hypervisor),
        programs: new Map([['macos', shippedOf('0.2.0')]]),
        reach: async (_context, address) => {
            dialed += 1;
            if (dialed === 1) {
                return await Promise.resolve(login);
            }
            if (unanswered > 0) {
                unanswered -= 1;
                throw down(address);
            }
            return await Promise.resolve(guest);
        },
        ...(given.reached === undefined ? {} : { reached: given.reached }),
        root: sudoer,
        shelf: inProcess(),
    });
    const words = new Words({ calls: fleet.calls, name: 'spwn' });
    await words.told(context, [
        'machines',
        'create',
        'dev',
        '--image',
        'base',
        '--network',
        'nat',
        '--mount',
        'code/app',
    ]);
    const told = await words.told(context, ['machines', 'start', 'dev']);
    return {
        asked: technology.asked(),
        at,
        dialed,
        told: [told[0], told[1], told[2]],
        where: technology.where('dev'),
    };
}

afterAll(cleaned);

describe('shared', () => {
    test('a NAT machine sharing a folder is locked down with none, then booted behind the Mac with it, and starts', async () => {
        // Given - a home whose folder code/app dev shares

        // When - dev is started
        const { asked, at, told, where } = await started();

        // Then - it runs behind the Mac: its locked run had no folder, its next boot behind the Mac had it, never onto
        expect([
            told,
            asked.filter((one) => one.startsWith('boot ') || one.startsWith('onto ')),
            where,
        ]).toStrictEqual([
            [0, '{"id":"dev","name":"dev","state":"running"}\n', ''],
            ['boot dev', `boot dev share ${at}/code/app app`],
            'behind',
        ]);
    });

    test('a NAT machine whose shared folder is swapped once it runs is stopped, saying machine.bad-mount', async () => {
        // Given - a door that reads code/app as another folder from its third read, the read once it runs

        // When - dev is started
        const { told, where } = await started({ swapAt: 3 });

        // Then - it is refused bad-mount, a mode machines.start declares, and stopped
        expect([
            told[0],
            told[2].startsWith(
                'machine.bad-mount: code/app: it changed since it was read, so the machine was stopped',
            ),
            where,
        ]).toStrictEqual([2, true, '']);
    });

    test('a NAT machine sharing a folder that prints another host key on its boot with the folder is stopped machine.unpinned', async () => {
        // Given - a guest that prints its host key to its lockdown, then another one

        // When - dev is started
        const { told, where } = await started({ printed: [hostKey, another] });

        // Then - it is refused unpinned, and stopped
        expect([told[0], told[2].startsWith('machine.unpinned: '), where]).toStrictEqual([
            2,
            true,
            '',
        ]);
    });

    test('a NAT machine booted again with its folder is dialed again while nothing answers behind the Mac yet, and starts', async () => {
        // Given - a guest whose network is not up for the first three dials after its lockdown

        // When - dev is started
        const { dialed, told } = await started({ unanswered: 3 });

        // Then - it starts, dialed once by its lockdown, three times unanswered, then answered
        expect([told[0], dialed]).toStrictEqual([0, 5]);
    });

    test('a NAT machine that never answers behind the Mac within the window is stopped machine.unreached, saying what it waited for', async () => {
        // Given - a guest whose network never comes up, and a window of 1.5 s

        // When - dev is started
        const { told, where } = await started({ reached: 1500, unanswered: 1000 });

        // Then - unreached, in words that name the wait behind the Mac and the last dial, and stopped
        expect([
            told[0],
            told[2].startsWith('machine.unreached: '),
            told[2].includes('waited 1.5 s after its boot behind the Mac for its ssh to answer'),
            told[2].includes(`connect EHOSTDOWN ${behind}:22`),
            where,
        ]).toStrictEqual([1, true, true, true, '']);
    });
});
