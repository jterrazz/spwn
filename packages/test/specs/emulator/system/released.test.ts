import { packageData } from '../../../case/own.ts';
import { macOS } from '../../../double/src/held-systems.ts';
import { settled } from '../../../double/src/settle.ts';

// value: the name the released Spwn keeps its files under in each root the system gives it, and the name of its
// command line on the PATH: its own name, said here and in the `replaced` adapters alone.

const leaf = 'station';
const program = 'station';

// value: the released Spwn's tree in a home whose roots are the system's defaults, rows 1 to 10 of ENGINE-BESIDE's
// table: its state, its stores, its keys, its logs, its machines, its settings, the owner's files it writes, its
// binary, and the bin of `tart` it lays beside it.

const tree: Readonly<Record<string, string>> = {
    [`.local/state/${leaf}/agent.sock`]: '',
    [`.local/state/${leaf}/device-key.pub`]: 'ssh-ed25519 AAAA released\n',
    [`.local/state/${leaf}/device-key.enclave`]: 'enclave\n',
    [`.local/state/${leaf}/device-key-unattended.enclave`]: 'enclave\n',
    [`.local/state/${leaf}/vault.json`]: '{}\n',
    [`.local/state/${leaf}/leases.json`]: '{}\n',
    [`.local/state/${leaf}/ledger.json`]: '{}\n',
    [`.local/state/${leaf}/journal.jsonl`]: '{}\n',
    [`.local/state/${leaf}/devices.json`]: '{}\n',
    [`.local/state/${leaf}/engine.json`]: '{}\n',
    [`.local/state/${leaf}/engine.lock`]: '41\n',
    [`.local/state/${leaf}/runs.lock`]: '',
    [`.local/state/${leaf}/runs/dev.pid`]: '42\n',
    [`.local/state/${leaf}/known_hosts/dev`]: 'dev ssh-ed25519 AAAA\n',
    [`.local/state/${leaf}/logs/engine.log`]: 'started\n',
    [`.local/share/${leaf}/vms/dev/config.json`]: '{}\n',
    [`.config/${leaf}/preferences.json`]: '{}\n',
    [`.config/${leaf}/services.env`]: '',
    [`.cache/${leaf}/release.json`]: '{}\n',
    '.ssh/config': `Host dev\n    IdentityAgent ~/.local/state/${leaf}/agent.sock\n`,
    '.zshrc': '# >>> spwn >>>\n# <<< spwn <<<\n',
    '.agents/skills/spwn/SKILL.md': '# spwn\n',
    '.claude/skills/spwn/SKILL.md': '# spwn\n',
    [`.local/bin/${program}`]: '#!/bin/sh\n',
    '.local/bin/tart': '#!/bin/sh\nexec /opt/homebrew/bin/tart "$@"\n',
    '.tart/vms/dev/config.json': '{}\n',
};

describe('released', () => {
    afterEach(settled);

    test('the released tree is a ground a Mac of the system lays, whose tart lists its one machine', () => {
        // Given - a Mac whose home holds the released Spwn's whole tree
        const machine = macOS(packageData()).boot(tree);

        // Then - its command line is laid, its files sit under its own name, and tart reads its machine
        expect([
            `.local/bin/${program}` in tree,
            Object.keys(tree).filter((file) => file.includes(`/${leaf}/`)).length,
        ]).toStrictEqual([true, 19]);
        expect(machine.run(['tart', 'list', '--quiet']).stdout).toBe('dev\n');
    });
});
