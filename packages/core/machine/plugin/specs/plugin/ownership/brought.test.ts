import { settled } from '@spwn/test/double';

import { strict } from '../../../../../extension/strict.ts';
import { installing, removal } from '../../../__tests__/plugin/bench.ts';
import { inWorld, planOf } from '../../../__tests__/plugin/store.ts';
import { changed, planned } from '../../../contract/documents.ts';
import { broughtWith, remembering } from '../../../internal/domain/brought.ts';

const plugin = '@fleet/tool';
const second = '@fleet/libtool';
const tool =
    "kind: plugin\nsummary: 'A tool.'\nprovides: [tool]\napp:\n    install:\n        apt: [tool]\n        mise: tool\n";

// value: a line of apt's history as Ubuntu 24.04 writes it.
const entry = (...names: readonly string[]) =>
    `Install: ${names.map((one) => (one.startsWith('+') ? `${one.slice(1)}:arm64 (1.0)` : `${one}:arm64 (1.0, automatic)`)).join(', ')}\n`;

const beside = () =>
    new Map([
        [plugin, tool],
        [
            second,
            "kind: plugin\nsummary: 'A library.'\nprovides: [libtool]\napp:\n    install:\n        apt: [libtool]\n",
        ],
    ]);

// value: a Linux where Spwn installed the tool by apt, whose removal would also take two packages, and which answers
// what is given when apt is asked how they came.
async function widening(remembered: string) {
    const dev = inWorld('linux', { beside: beside(), store: true });
    dev.held.add('mise');
    await dev.command(...installing(plugin));
    const { run } = dev;
    Object.defineProperty(dev, 'run', {
        value: async (...args: Parameters<typeof run>) => {
            if (args.includes(remembering)) {
                return { exit: 0, output: remembered };
            }
            return args.slice(-3).every((one, at) => one === ['-s', 'remove', 'tool'][at])
                ? { exit: 0, output: 'Remv tool [1.0]\nRemv acorn [1.0]\nRemv libtool [1.0]\n' }
                : await run(...args);
        },
    });
    return dev;
}

const marked = 'auto acorn\nauto libtool\n';
const came = marked + entry('libtool', '+tool', 'acorn');

// value: what each case makes of the two packages, and what is refused of it.
const theirs = [
    ['one a person asked for since', `auto acorn\n${entry('libtool', '+tool', 'acorn')}`],
    ['one that was there before', marked + entry('libtool') + entry('+tool', 'acorn')],
    ['one that came again since', came + entry('+other', 'libtool')],
    ['one the history does not tell of', marked + entry('+tool', 'acorn')],
    ['a machine that keeps no history', marked],
] as const;

describe('brought', () => {
    afterEach(settled);

    // invariant: a removal takes with it the packages its own install brought, and names each before it does.
    test('packages the install of a tool brought go with it, each named', async () => {
        // Given - two packages apt marks automatic, which came with the tool
        const dev = await widening(came);

        // When - the tool is removed, its plan first
        const [exit, plan] = await dev.command(...removal(plugin), '--plan');
        const [done, answer, refusal] = await dev.command(...removal(plugin));

        // Then - both name them, and it is gone
        const step =
            'remove tool with apt for @fleet/tool, and with it acorn, libtool, which its install brought';
        expect([exit, done, refusal]).toStrictEqual([0, 0, '']);
        expect(plan).toContain(step);
        expect(strict(answer, changed).steps.map((one) => one.does)).toStrictEqual([step]);
        expect(dev.held.has('apt:tool')).toBe(false);
    });

    // invariant: a package another plugin still needs is kept, though apt and its history say it came with this one.
    test('a package another plugin needs keeps the refusal', async () => {
        // Given - the same machine, where a second plugin was installed by one of those packages
        const dev = await widening(came);
        await dev.command(...installing(second));

        // When - the first is removed
        const [exit, , refusal] = await dev.command(...removal(plugin));

        // Then - nothing is
        expect([exit, refusal]).toStrictEqual([
            2,
            `plugins.removal-widens: ${plugin}: acorn, libtool`,
        ]);
        expect(dev.held.has('apt:tool')).toBe(true);
    });

    test('the same packages go when the tool is moved', async () => {
        // Given - the same machine
        const dev = await widening(came);

        // When - the tool is moved to mise
        const [exit] = await dev.command('plugins', 'move', plugin, '--to', 'mise', '--on', 'dev');

        // Then - it is there by mise alone
        expect([exit, dev.held.has('apt:tool'), dev.held.has('mise:tool@24.1.0')]).toStrictEqual([
            0,
            false,
            true,
        ]);
    });

    test.each(theirs)('%s keeps the refusal', async (_what, remembered) => {
        // Given - that history
        const dev = await widening(remembered);

        // When - the tool is removed
        const [exit, , refusal] = await dev.command(...removal(plugin));

        // Then - nothing is
        expect([exit, refusal]).toStrictEqual([
            2,
            `plugins.removal-widens: ${plugin}: acorn, libtool`,
        ]);
        expect(dev.held.has('apt:tool')).toBe(true);
    });

    test('a package installed again by hand is not automatic in the last entry that names it', () => {
        // Given - an entry of the tool, then one a person wrote, which apt still marks automatic
        const lines = came + entry('+libtool', '+tool');

        // Then - it is not the install's
        expect(broughtWith(lines, ['tool'], ['libtool'])).toBe(false);
        expect(broughtWith(came, ['tool'], ['libtool'])).toBe(true);
    });

    // invariant: what follows an install comes in its plan, and goes before its package at a removal.
    test('rustup comes with a toolchain, and gives it back before it goes', async () => {
        // Given - a Linux with none
        const dev = inWorld('linux');
        const rust = '@spwn/rustup';

        // When - it is planned, installed and removed
        const [, plan] = await planOf(dev, rust);
        const [installed] = await dev.command(...installing(rust));
        const held = dev.held.has('rust:spwn');
        const [removed, answer] = await dev.command(...removal(rust));

        // Then - the plan says what it fetches, and the removal takes it back first
        expect(strict(plan, planned).steps.at(-1)?.does).toBe(
            "fetch Rust's stable toolchain from static.rust-lang.org with rustup for @spwn/rustup, into ~/.rustup, and make it the default: cargo and rustc need one, and none is chosen there",
        );
        expect([installed, held, removed, dev.held.has('rust:spwn')]).toStrictEqual([
            0,
            true,
            0,
            false,
        ]);
        expect(strict(answer, changed).steps.map((one) => one.does)).toStrictEqual([
            'remove the Rust toolchain Spwn fetched into ~/.rustup for @spwn/rustup',
            'remove rustup with apt for @spwn/rustup',
        ]);
    });

    test("a person's toolchain is left, and a removal says so", async () => {
        // Given - a Linux where a toolchain was chosen
        const dev = inWorld('linux');
        dev.held.add('rust:theirs');
        const rust = '@spwn/rustup';

        // When - rustup is planned, installed, and its removal planned
        const [, plan] = await planOf(dev, rust);
        await dev.command(...installing(rust));
        const [exit, going] = await dev.command(...removal(rust), '--plan');

        // Then - no step touches it
        expect(plan).not.toContain('toolchain');
        expect(exit).toBe(0);
        expect(going).toContain('~/.rustup holds a toolchain Spwn did not fetch');
        expect(going).not.toContain('remove the Rust toolchain');
    });
});
