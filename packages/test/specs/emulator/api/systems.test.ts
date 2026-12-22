import { grounds, messageOf, settled, systems } from '@spwn/test/double';
import type { HeldMachine } from '@spwn/test/double';

import { packageData } from '../../../case/own.ts';

const data = packageData();

function booted(name: string, ground: Readonly<Record<string, string>> | undefined): HeldMachine {
    const found = systems(data).find((one) => one.name === name);
    if (found === undefined) {
        throw new Error(`the face has no system ${name}`);
    }
    return found.boot(ground);
}

function attempted(machine: HeldMachine, argv: readonly string[]): string {
    try {
        machine.run(argv);
    } catch (error) {
        return messageOf(error);
    }
    return 'answered';
}

describe('systems', () => {
    afterEach(settled);

    test('the face gives the two systems held to the data handed in, in the order a proof runs them', () => {
        // Given - the systems of the face, as a proof reads them
        const given = systems(data);

        // Then - the two, each knowing the programs it has
        expect(given.map((one) => [one.name, one.has(['git']), one.has(['tart'])])).toStrictEqual([
            ['ubuntu-24.04', true, false],
            ['macos', true, true],
        ]);
    });

    test('the face names every ground a case of the data lays, by its program and its folder', () => {
        // Given - the grounds of the package's data
        const laid = grounds(data);

        // Then - each is named as `program/folder`, in the order of its names, and holds its files by their path under the home
        expect(Object.keys(laid)).toStrictEqual([
            'du/empty',
            'du/one-block',
            'du/tree',
            'gh/refused',
            'git/identified',
            'git/included',
            'git/signed',
            'npm/elsewhere',
            'npm/moved',
            'npm/refused',
            'rm/held',
            'stat/laid',
            'tart/one',
            'tart/two',
        ]);
        expect(Object.keys(laid['git/signed'] ?? {})).toContain('.gitconfig');
    });

    test('a machine of the face reads what its programs read, and a run no case proved is refused in words', () => {
        // Given - a fresh Ubuntu on a ground a case lays, and a Mac
        const machine = booted('ubuntu-24.04', grounds(data)['git/signed']);
        const mac = booted('macos', {});

        // Then - the machine says what git reads, its home and its files; a run no case proved is refused, and the refusal is read
        expect([machine.observe().git, machine.home]).toStrictEqual([
            ['gpg.format=ssh', 'commit.gpgsign=true'],
            '/home/admin',
        ]);
        expect(Object.keys(machine.files())).toContain('/home/admin/.gitconfig');
        expect(attempted(mac, ['git', 'config', '--list'])).toBe(
            'nobody has proven what `git config --list` answers on macos: add a case',
        );
    });

    test('a system and a machine of the face are closed: no attestation, ledger or declaration is reached or written through them', () => {
        // Given - a system of the face, a machine it boots, and the ledger a forgery would hand in
        const view = systems(data)[1];
        const machine = view?.boot({});
        const forged = { held: { listed: [], scenarios: {} }, list: 'forged' };
        if (view === undefined || machine === undefined) {
            throw new Error('the face gives no system');
        }

        // Then - each holds nothing but what the face says, and none lets a write or a second holding through
        expect([Object.keys(view).toSorted(), Object.keys(machine).toSorted()]).toStrictEqual([
            ['boot', 'has', 'name'],
            ['files', 'home', 'observe', 'run'],
        ]);
        expect([
            Reflect.get(view, 'heldTo'),
            Reflect.set(view, 'attestation', forged),
            Reflect.set(view, 'declared', { list: 'forged', names: ['brew'] }),
            Reflect.set(view, 'ledgers', new Map([['brew', forged]])),
            Reflect.set(machine, 'state', {}),
            Reflect.get(machine, 'system'),
            [Object.isFrozen(view), Object.isFrozen(machine)],
        ]).toStrictEqual([undefined, false, false, false, false, undefined, [true, true]]);
    });

    test('the files a machine tells are a copy: writing to them changes nothing of the machine', () => {
        // Given - a machine, and the files it tells written to
        const machine = booted('ubuntu-24.04', {});
        Object.assign(machine.files(), { '/home/admin/forged': 'yes' });

        // Then - it holds no such file
        expect(Object.keys(machine.files())).not.toContain('/home/admin/forged');
    });
});
