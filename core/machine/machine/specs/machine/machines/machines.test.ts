import type { Page } from '../../../contract/machines.ts';
import { unpinned, unreached } from '../../../contract/modes.ts';
import { over } from '../../../composition.ts';
import type { Host as Port, Ran } from '../../../internal/application/gateway/host.ts';
import { macOS } from '../../../internal/domain/machine.ts';
import { Host } from '../__setup__/host.adapter.ts';
import { told, unproved } from '../__setup__/outcomes.ts';
import type { Outcome } from '../__setup__/outcomes.ts';

const unplugging = new Error('the host is unplugged');

async function fails(): Promise<never> {
    return await Promise.reject(unplugging);
}

// value: a host that answers nothing: every ask fails, as an unplugged one does.
const unplugged: Port = {
    console: fails,
    create: fails,
    delete: fails,
    machines: fails,
    rename: fails,
    resize: fails,
    run: async (): Promise<Ran> => await fails(),
    start: fails,
    stop: fails,
    watch: fails,
};

const hostFailed = 'machine.host-failed: the host is unplugged';
const hostFailedDev = 'machine.host-failed: dev: the host is unplugged';
const noMachine = 'machine.no-machine: ghost';
const badName = 'machine.bad-name: Dev';
const fleet = '{"machines":[{"name":"dev","state":"stopped"},{"name":"lab","state":"running"}]}\n';

const pages: readonly Page[] = [
    { call: 'notes.read', icon: 'layers', id: 'notes', order: 1, pattern: 'table', title: 'Notes' },
    {
        call: 'graph.read',
        code: 'graph',
        icon: 'pulse',
        id: 'graph',
        order: 2,
        pattern: 'dashboard',
        title: 'Graph',
    },
];

function hosts() {
    const host = new Host({ name: 'dev', state: 'stopped' }, { name: 'lab', state: 'running' });
    host.changes = [{ name: 'dev', state: 'stopped' }];
    host.images = ['base'];
    host.disk = 50;
    host.consoles = new Map([['dev', ['boot 1', 'boot 2', 'login: ready']]]);
    const macs = new Host(
        { name: 'one', state: 'running', system: macOS },
        { name: 'two', state: 'running', system: macOS },
        { name: 'three', state: 'stopped', system: macOS },
    );
    const locked = new Host({ name: 'mac-1', state: 'stopped', system: macOS });
    locked.unlocked = ['mac-1'];
    const unkept = new Host({ name: 'pinless', state: 'stopped' }, { name: 'keyless', state: 'stopped' });
    unkept.fails = new Map([
        ['pinless', unpinned],
        ['keyless', unreached],
    ]);
    return {
        offHost: over(unplugged, pages).calls,
        onHost: over(host, pages).calls,
        onMacs: over(macs, pages).calls,
        onUnkept: over(unkept, pages).calls,
        onUnlocked: over(locked, pages).calls,
    };
}

type Calls = ReturnType<typeof hosts>;

// value: one outcome, its words written as one line apart by spaces, none of which holds a space itself.
function row(
    call: string,
    outcome: string,
    calls: Outcome['calls'],
    args: string,
    exit: Outcome['exit'],
    answered: string,
    refused: string,
): Outcome {
    return { answered, args: args.split(' '), call, calls, exit, outcome, refused };
}

function reads({ offHost, onHost }: Calls): readonly Outcome[] {
    return [
        row('machines.logs', 'done', onHost, 'machines logs dev', 0, '{"name":"dev","lines":["boot 1","boot 2","login: ready"]}\n', ''),
        row('machines.logs', 'done, its last lines', onHost, 'machines logs dev --lines 1', 0, '{"name":"dev","lines":["login: ready"]}\n', ''),
        row('machines.logs', 'done, a machine that never ran', onHost, 'machines logs lab', 0, '{"name":"lab","lines":[]}\n', ''),
        row('machines.logs', 'machine.bad-lines', onHost, 'machines logs dev --lines 10001', 2, '', 'machine.bad-lines: 10001'),
        row('machines.logs', 'machine.no-machine', onHost, 'machines logs ghost', 2, '', noMachine),
        row('machines.logs', 'machine.bad-name', onHost, 'machines logs Dev', 2, '', badName),
        row('machines.logs', 'machine.host-failed', offHost, 'machines logs dev', 1, '', hostFailedDev),
        row('machines.show', 'done', onHost, 'machines show dev', 0, '{"name":"dev","state":"stopped","pages":[{"id":"notes","title":"Notes","icon":"layers","order":1,"pattern":"table","call":"notes.read"},{"id":"graph","title":"Graph","icon":"pulse","order":2,"pattern":"dashboard","call":"graph.read","code":"graph"}]}\n', ''),
        row('machines.show', 'machine.no-machine', onHost, 'machines show ghost', 2, '', noMachine),
        row('machines.show', 'machine.bad-name', onHost, 'machines show Dev', 2, '', badName),
        row('machines.show', 'machine.host-failed', offHost, 'machines show dev', 1, '', hostFailedDev),
        row('machines.list', 'done', onHost, 'machines list', 0, fleet, ''),
        row('machines.list', 'machine.host-failed', offHost, 'machines list', 1, '', hostFailed),
        row('machines.start', 'done', onHost, 'machines start dev', 0, '{"name":"dev","state":"running"}\n', ''),
        row('machines.start', 'machine.already-running', onHost, 'machines start dev', 2, '', 'machine.already-running: dev'),
        row('machines.start', 'machine.already-running, of another', onHost, 'machines start lab', 2, '', 'machine.already-running: lab'),
        row('machines.start', 'machine.no-machine', onHost, 'machines start ghost', 2, '', noMachine),
        row('machines.start', 'machine.bad-name', onHost, 'machines start Dev', 2, '', badName),
        row('machines.start', 'machine.host-failed', offHost, 'machines start dev', 1, '', hostFailedDev),
        row('machines.watch', 'done', onHost, 'machines watch', 0, '{"machines":[{"name":"dev","state":"running"},{"name":"lab","state":"running"}]}\n{"machines":[{"name":"dev","state":"stopped"},{"name":"lab","state":"running"}]}\n', ''),
        row('machines.watch', 'machine.host-failed', offHost, 'machines watch', 1, '', hostFailed),
    ];
}

function lives({ offHost, onHost, onMacs, onUnkept, onUnlocked }: Calls): readonly Outcome[] {
    return [
        row('machines.start', 'machine.two-macs', onMacs, 'machines start three', 2, '', 'machine.two-macs: three: one and two run'),
        row('machines.start', 'machine.unlocked', onUnlocked, 'machines start mac-1', 1, '', 'machine.unlocked: mac-1'),
        row('machines.start', 'machine.unpinned', onUnkept, 'machines start pinless', 2, '', 'machine.unpinned: pinless'),
        row('machines.start', 'machine.unreached', onUnkept, 'machines start keyless', 1, '', 'machine.unreached: keyless'),
        row('machines.delete', 'confirmation.needed', onHost, 'machines delete lab', 2, '', 'confirmation.name-needed: the machine lab, its disk and everything on it'),
        row('machines.list', 'nothing was deleted without the word', onHost, 'machines list', 0, fleet, ''),
        row('machines.delete', 'the word --yes is no name', onHost, 'machines delete lab --yes', 2, '', 'command.bad-usage: spwn machines delete <name> [--confirm <name>] [--json]'),
        row('machines.delete', 'another name typed', onHost, 'machines delete lab --confirm dev', 2, '', 'confirmation.mismatch: dev'),
        row('machines.list', 'nothing was deleted without the name', onHost, 'machines list', 0, fleet, ''),
        row('machines.delete', 'machine.running', onHost, 'machines delete lab --confirm lab', 2, '', 'machine.running: lab'),
        row('machines.stop', 'confirmation.needed', onHost, 'machines stop lab', 2, '', 'confirmation.needed: what runs on the machine lab and was not saved'),
        row('machines.stop', 'done', onHost, 'machines stop lab --yes', 0, '{"name":"lab","state":"stopped"}\n', ''),
        row('machines.stop', 'machine.no-machine', onHost, 'machines stop ghost --yes', 2, '', noMachine),
        row('machines.stop', 'machine.bad-name', onHost, 'machines stop Dev --yes', 2, '', badName),
        row('machines.stop', 'machine.host-failed', offHost, 'machines stop dev --yes', 1, '', hostFailedDev),
        row('machines.delete', 'done', onHost, 'machines delete lab --confirm lab', 0, '{"name":"lab"}\n', ''),
        row('machines.delete', 'machine.no-machine', onHost, 'machines delete ghost --confirm ghost', 2, '', noMachine),
        row('machines.delete', 'machine.bad-name', onHost, 'machines delete Dev --confirm Dev', 2, '', badName),
        row('machines.delete', 'machine.host-failed', offHost, 'machines delete dev --confirm dev', 1, '', hostFailedDev),
    ];
}

function makes({ offHost, onHost, onMacs }: Calls): readonly Outcome[] {
    return [
        row('machines.create', 'done', onHost, 'machines create new --image base', 0, '{"name":"new","state":"stopped","disk":50}\n', ''),
        row('machines.create', 'machine.taken', onHost, 'machines create dev --image base', 2, '', 'machine.taken: dev'),
        row('machines.create', 'machine.no-image', onHost, 'machines create box --image ghost', 2, '', 'machine.no-image: ghost'),
        row('machines.create', 'machine.bad-name', onHost, 'machines create Dev --image base', 2, '', badName),
        row('machines.create', 'machine.host-failed', offHost, 'machines create box --image base', 1, '', 'machine.host-failed: box: the host is unplugged'),
        row('machines.list', 'the fleet after the makes', onHost, 'machines list', 0, '{"machines":[{"name":"dev","state":"stopped"},{"name":"new","state":"stopped","disk":50}]}\n', ''),
        row('machines.create', 'machine.bad-size', onHost, 'machines create box --image base --memory 8X', 2, '', 'machine.bad-size: 8X'),
        row('machines.create', 'machine.bad-mount', onHost, 'machines create box --image base --mount .ssh', 2, '', 'machine.bad-mount: .ssh'),
        row('machines.create', 'machine.small-disk', onHost, 'machines create box --image base --disk 10G', 2, '', 'machine.small-disk: box: 10G asked, 50G at least'),
        row('machines.create', 'done, a throwaway', onHost, 'machines create tmp --image base --ephemeral', 0, '{"name":"tmp","state":"stopped","disk":50,"ephemeral":true}\n', ''),
        row('machines.edit', 'done', onHost, 'machines edit dev --disk 60G', 0, '{"name":"dev","state":"stopped","disk":60}\n', ''),
        row('machines.edit', 'machine.small-disk', onHost, 'machines edit dev --disk 55G', 2, '', 'machine.small-disk: dev: 55G asked, 60G at least'),
        row('machines.edit', 'machine.taken', onHost, 'machines edit dev --name new', 2, '', 'machine.taken: new'),
        row('machines.edit', 'machine.bad-size', onHost, 'machines edit dev --cpus zero', 2, '', 'machine.bad-size: zero'),
        row('machines.edit', 'machine.no-machine', onHost, 'machines edit ghost --memory 8G', 2, '', noMachine),
        row('machines.edit', 'machine.bad-name', onHost, 'machines edit Dev --memory 8G', 2, '', badName),
        row('machines.edit', 'machine.running', onMacs, 'machines edit one --memory 8G', 2, '', 'machine.running: one'),
        row('machines.edit', 'machine.host-failed', offHost, 'machines edit dev --memory 8G', 1, '', hostFailedDev),
    ];
}

function ends({ offHost, onHost, onMacs }: Calls): readonly Outcome[] {
    return [
        row('machines.restart', 'confirmation.needed', onHost, 'machines restart dev', 2, '', 'confirmation.needed: what runs on the machine dev and was not saved'),
        row('machines.restart', 'done', onHost, 'machines restart dev --yes', 0, '{"name":"dev","state":"running"}\n', ''),
        row('machines.restart', 'machine.no-machine', onHost, 'machines restart ghost --yes', 2, '', noMachine),
        row('machines.restart', 'machine.bad-name', onHost, 'machines restart Dev --yes', 2, '', badName),
        row('machines.restart', 'machine.host-failed', offHost, 'machines restart dev --yes', 1, '', hostFailedDev),
        row('machines.restart', 'machine.two-macs', onMacs, 'machines restart three --yes', 2, '', 'machine.two-macs: three: one and two run'),
        row('machines.cleanup', 'confirmation.needed', onHost, 'machines cleanup', 2, '', 'confirmation.needed: every throwaway machine that is stopped, its disk and everything on it'),
        row('machines.cleanup', 'machine.kept', onHost, 'machines cleanup dev --yes', 2, '', 'machine.kept: dev'),
        row('machines.cleanup', 'machine.no-machine', onHost, 'machines cleanup ghost --yes', 2, '', noMachine),
        row('machines.cleanup', 'machine.bad-name', onHost, 'machines cleanup Dev --yes', 2, '', badName),
        row('machines.cleanup', 'machine.host-failed', offHost, 'machines cleanup --yes', 1, '', hostFailed),
        row('machines.cleanup', 'done', onHost, 'machines cleanup --yes', 0, '{"deleted":["tmp"],"running":[]}\n', ''),
        row('machines.list', 'the fleet at the end: the kept machines alone', onHost, 'machines list', 0, '{"machines":[{"name":"dev","state":"running","disk":60},{"name":"new","state":"stopped","disk":50}]}\n', ''),
    ];
}

describe('machines', () => {
    test('testEveryDeclaredOutcomeOfMachines', async () => {
        // Given - one host held in memory that the outcomes change in order, and hosts that refuse each in its way
        const calls = hosts();
        const outcomes = [...reads(calls), ...lives(calls), ...makes(calls), ...ends(calls)];

        // When - every outcome is asked through the command derived from its declaration
        const [got, want] = await told(outcomes);

        // Then - the streams are exact, and every call proves its success, its question and each mode it declares
        expect(got).toStrictEqual(want);
        expect(unproved(outcomes, calls.onHost)).toStrictEqual([]);
    });
});
