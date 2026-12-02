import { grounds, messageOf, settled, systems } from '@spwn/test/double';
import type { Computer, System } from '@spwn/test/double';

import { packageData } from '../../../case/own.ts';

const data = packageData();

function attempted(machine: Computer, argv: readonly string[]): string {
    try {
        machine.run(argv);
    } catch (error) {
        return messageOf(error);
    }
    return 'answered';
}

function booted(name: string, ground: Readonly<Record<string, string>> | undefined): Computer {
    const found = systems(data).find((one) => one.name === name);
    if (found === undefined) {
        throw new Error(`the face has no system ${name}`);
    }
    return found.boot(ground);
}

describe('systems', () => {
    afterEach(settled);

    test('the face gives the two systems held to the data handed in, in the order a proof runs them', () => {
        // Given - the systems of the face, as a proof reads them
        const given: readonly System[] = systems(data);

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
            'du/one-block',
            'gh/refused',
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
        // Given - a fresh Ubuntu and a Mac of the face, each booted on a ground a case lays
        const machine = booted('ubuntu-24.04', grounds(data)['git/signed']);
        const mac = booted('macos', {});

        // Then - the machine says what git reads, and its home; a run no case proved is refused, and the refusal is read
        expect([machine.observe().git, machine.state.home]).toStrictEqual([
            ['gpg.format=ssh', 'commit.gpgsign=true'],
            '/home/admin',
        ]);
        expect(attempted(mac, ['git', 'config', '--list'])).toBe(
            'nobody has proven what `git config --list` answers on macos: add a case',
        );
    });
});
