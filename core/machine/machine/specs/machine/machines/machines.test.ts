import { bindPlan } from '../../../../../kernel/call/call.ts';
import type { Handler } from '../../../../../kernel/call/call.ts';
import { Program } from '../../../../../kernel/command/command.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { changed } from '../../../../../kernel/confirmation/known.ts';
import { over } from '../../../composition.ts';
import type { Page } from '../../../contract/documents.ts';
import { moved, strange, unproved as unidentified } from '../../../contract/guests.ts';
import { copy } from '../../../contract/machines.ts';
import {
    badMount,
    crowded,
    interrupted,
    lowSpace,
    noKey,
    noMachine,
    unpinned,
    unreached,
} from '../../../contract/modes.ts';
import { copying as foretelling } from '../../../internal/application/copying.ts';
import type { Host as Port, Ran } from '../../../internal/application/gateway/host.ts';
import { macOS } from '../../../internal/domain/machine.ts';
import { cleaned, copying } from '../__setup__/copying.ts';
import { Host } from '../__setup__/host.adapter.ts';
import { outcomesOf, told, unproved } from '../__setup__/outcomes.ts';
import { rebuilding } from '../__setup__/rebuilding.ts';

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
    sized: fails,
    start: fails,
    stop: fails,
    watch: fails,
};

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

// value: the calls of the hosts the outcomes are asked of: one held in memory that the outcomes change in order, whose
// watch ticks once more with nothing changed, which a watch tells nothing of (E2E-FIX-A #22), one unplugged, two macOS running beside a third, one whose machine made cannot follow its Machinefile, one whose
// Machinefile is refused when read, a Mac whose start is not read locked down, machines whose delete is refused for their guest, and machines whose start fails unpinned, unreached, crowded or on a shared folder swapped,
// and one whose make finds its record taken by another before its guest.
function hosts() {
    const host = new Host({ name: 'dev', state: 'stopped' }, { name: 'lab', state: 'running' });
    host.changes = [
        { name: 'dev', state: 'stopped' },
        { name: 'dev', state: 'stopped' },
    ];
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
    const unkept = new Host(
        { name: 'pinless', state: 'stopped' },
        { name: 'keyless', state: 'stopped' },
        { name: 'crowd', state: 'stopped' },
        { name: 'swapped', state: 'stopped' },
        { name: 'halfway', state: 'stopped' },
        { name: 'unkeyed', state: 'stopped' },
        { name: 'handmade', state: 'stopped' },
        { name: 'doubted', state: 'stopped' },
        { name: 'departed', state: 'stopped' },
        { name: 'remade', state: 'stopped' },
    );
    unkept.fails = new Map([
        ['pinless', unpinned],
        ['keyless', unreached],
        ['crowd', crowded],
        ['swapped', badMount],
        ['halfway', interrupted],
        ['unkeyed', noKey],
        ['handmade', strange],
        ['departed', moved],
        ['doubted', unidentified],
        ['remade', changed],
    ]);
    const full = new Host({ name: 'dev', state: 'stopped' });
    full.create = async () => await Promise.reject(lowSpace.of('14% free'));
    const lost = new Host({ name: 'dev', state: 'stopped' });
    lost.create = async (_context, order) => await Promise.reject(noMachine.of(order.name));
    const locking = new Host({ name: 'dev', state: 'stopped' });
    locking.create = async (_context, order) => await Promise.reject(noKey.of(order.image));
    const unfollowing = new Host();
    unfollowing.images = ['base'];
    unfollowing.disk = 50;
    const machinefiles = {
        follow: async (_context: Context, machine: string) =>
            await Promise.reject(new Error(`${machine} could not be opened`)),
        promised: async () => await Promise.resolve<'unread' | undefined>(undefined),
        resolved: async () => await Promise.resolve(new Map<string, string>()),
    };
    const untied = (why: 'spent' | 'uncoverable' | 'unread') => ({
        ...machinefiles,
        promised: async () => await Promise.resolve(why),
        resolved: async () => await Promise.resolve(new Map([['image', '"base"']])),
    });
    return {
        retained: rebuilding().calls,
        offHost: over(unplugged, pages).calls,
        onHost: over(host, pages).calls,
        onFull: over(full, pages).calls,
        onLost: over(lost, pages).calls,
        onKeyless: over(locking, pages).calls,
        onMacs: over(macs, pages).calls,
        onUnkept: over(unkept, pages).calls,
        onUnfollowed: over(unfollowing, pages, { machinefiles }).calls,
        onUnread: over(unfollowing, pages, {
            machinefiles: {
                ...machinefiles,
                resolved: async () => await Promise.reject(new Error('a key nothing owns: tags')),
            },
        }).calls,
        onUnshown: over(unfollowing, pages, { machinefiles: untied('unread') }).calls,
        onUncoverable: over(unfollowing, pages, { machinefiles: untied('uncoverable') }).calls,
        onSpent: over(unfollowing, pages, { machinefiles: untied('spent') }).calls,
        onUnlocked: over(locked, pages).calls,
    };
}

// value: a word no machine is called by, a code point past the most a name holds.
const long = 'x'.repeat(65);

// value: every outcome, in the order it is asked: `call | outcome | calls | words | exit | answered | refused`. A word
// finds a machine by its id or its name in any case, so a bad name is one no machine could be called by.
const lines = [
    'machines.keep | done | retained | machines keep dev | 0 | {"id":"dev","name":"Workshop","state":"stopped","disk":40,"system":"linux"} | ',
    'machines.keep | machine.no-machine | onHost | machines keep gone | 2 |  | machine.no-machine: gone',
    `machines.keep | machine.bad-name | onHost | machines keep ${long} | 2 |  | machine.bad-name: ${long}`,
    'machines.keep | machine.host-failed | offHost | machines keep dev | 1 |  | machine.host-failed: dev: the host is unplugged',
    'machines.rebuild | machine.rebuild-unavailable | offHost | machines rebuild dev --confirm dev | 2 |  | machine.rebuild-unavailable',
    'machines.rebuild | unavailable | onHost | machines rebuild dev | 2 |  | machine.rebuild-unavailable',
    'machines.logs | done | onHost | machines logs dev | 0 | {"id":"dev","name":"dev","lines":["boot 1","boot 2","login: ready"]} | ',
    'machines.logs | done, its last lines | onHost | machines logs dev --lines 1 | 0 | {"id":"dev","name":"dev","lines":["login: ready"]} | ',
    'machines.logs | done, a machine that never ran | onHost | machines logs LAB | 0 | {"id":"lab","name":"lab","lines":[]} | ',
    'machines.logs | machine.bad-lines | onHost | machines logs dev --lines 10001 | 2 |  | machine.bad-lines: 10001',
    'machines.logs | machine.no-machine | onHost | machines logs ghost | 2 |  | machine.no-machine: ghost',
    `machines.logs | machine.bad-name | onHost | machines logs ${long} | 2 |  | machine.bad-name: ${long}`,
    'machines.logs | machine.host-failed | offHost | machines logs dev | 1 |  | machine.host-failed: dev: the host is unplugged',
    'machines.show | done | onHost | machines show Dev | 0 | {"id":"dev","name":"dev","state":"stopped","pages":[{"id":"notes","title":"Notes","icon":"layers","order":1,"pattern":"table","call":"notes.read"},{"id":"graph","title":"Graph","icon":"pulse","order":2,"pattern":"dashboard","call":"graph.read","code":"graph"}]} | ',
    'machines.show | machine.no-machine | onHost | machines show ghost | 2 |  | machine.no-machine: ghost',
    `machines.show | machine.bad-name | onHost | machines show ${long} | 2 |  | machine.bad-name: ${long}`,
    'machines.show | machine.host-failed | offHost | machines show dev | 1 |  | machine.host-failed: dev: the host is unplugged',
    'machines.list | done | onHost | machines list | 0 | {"machines":[{"id":"dev","name":"dev","state":"stopped"},{"id":"lab","name":"lab","state":"running"}]} | ',
    'machines.list | machine.host-failed | offHost | machines list | 1 |  | machine.host-failed: the host is unplugged',
    'machines.start | done | onHost | machines start dev | 0 | {"id":"dev","name":"dev","state":"running"} | ',
    'machines.start | machine.already-running | onHost | machines start dev | 2 |  | machine.already-running: dev',
    'machines.start | machine.already-running, of another | onHost | machines start lab | 2 |  | machine.already-running: lab',
    'machines.start | machine.no-machine | onHost | machines start ghost | 2 |  | machine.no-machine: ghost',
    `machines.start | machine.bad-name | onHost | machines start ${long} | 2 |  | machine.bad-name: ${long}`,
    'machines.start | machine.host-failed | offHost | machines start dev | 1 |  | machine.host-failed: dev: the host is unplugged',
    'machines.watch | done | onHost | machines watch | 0 | {"machines":[{"id":"dev","name":"dev","state":"running"},{"id":"lab","name":"lab","state":"running"}]}\n{"machines":[{"id":"dev","name":"dev","state":"stopped"},{"id":"lab","name":"lab","state":"running"}]} | ',
    'machines.watch | machine.host-failed | offHost | machines watch | 1 |  | machine.host-failed: the host is unplugged',
    'machines.start | machine.two-macs | onMacs | machines start three | 2 |  | machine.two-macs: three: one and two run',
    'machines.start | machine.unlocked | onUnlocked | machines start mac-1 | 1 |  | machine.unlocked: mac-1',
    'machines.start | machine.unpinned | onUnkept | machines start pinless | 2 |  | machine.unpinned: pinless',
    'machines.start | machine.unreached | onUnkept | machines start keyless | 1 |  | machine.unreached: keyless',
    'machines.start | machine.crowded | onUnkept | machines start crowd | 2 |  | machine.crowded: crowd',
    'machines.start | machine.bad-mount | onUnkept | machines start swapped | 2 |  | machine.bad-mount: swapped',
    'machines.start | machine.interrupted | onUnkept | machines start halfway | 2 |  | machine.interrupted: halfway',
    'machines.start | machine.no-key | onUnkept | machines start unkeyed | 2 |  | machine.no-key: unkeyed',
    'machines.create | machine.no-key | onKeyless | machines create box --image base | 2 |  | machine.no-key: base',
    'machines.delete | confirmation.needed | onHost | machines delete lab | 2 |  | confirmation.name-needed: the machine lab, its disk and everything on it',
    'machines.list | nothing was deleted without the word | onHost | machines list | 0 | {"machines":[{"id":"dev","name":"dev","state":"stopped"},{"id":"lab","name":"lab","state":"running"}]} | ',
    'machines.delete | the word --yes is no name | onHost | machines delete lab --yes | 2 |  | command.bad-usage: --yes is not an option here. Usage: spwn machines delete <name> [--plan] [--confirm <name>] [--json]',
    'machines.delete | another name typed | onHost | machines delete lab --confirm dev | 2 |  | confirmation.mismatch: dev, where the command acts on lab',
    'machines.list | nothing was deleted without the name | onHost | machines list | 0 | {"machines":[{"id":"dev","name":"dev","state":"stopped"},{"id":"lab","name":"lab","state":"running"}]} | ',
    'machines.delete | machine.running | onHost | machines delete lab --confirm lab | 2 |  | machine.running: lab',
    'machines.stop | confirmation.needed | onHost | machines stop lab | 2 |  | confirmation.needed: what runs on the machine lab and was not saved',
    'machines.stop | done | onHost | machines stop lab --yes | 0 | {"id":"lab","name":"lab","state":"stopped"} | ',
    'machines.stop | machine.no-machine | onHost | machines stop ghost --yes | 2 |  | machine.no-machine: ghost',
    `machines.stop | machine.bad-name | onHost | machines stop ${long} --yes | 2 |  | machine.bad-name: ${long}`,
    'machines.stop | machine.host-failed | offHost | machines stop dev --yes | 1 |  | machine.host-failed: dev: the host is unplugged',
    'machines.delete | done | onHost | machines delete lab --confirm lab | 0 | {"id":"lab","name":"lab"} | ',
    'machines.delete | machine.no-machine, before the name typed | onHost | machines delete ghost --confirm dev | 2 |  | machine.no-machine: ghost',
    `machines.delete | machine.bad-name | onHost | machines delete ${long} --confirm ${long} | 2 |  | machine.bad-name: ${long}`,
    'machines.delete | machine.not-ours | onUnkept | machines delete handmade --confirm handmade | 2 |  | machine.not-ours: handmade',
    'machines.delete | machine.renamed-outside | onUnkept | machines delete departed --confirm departed | 2 |  | machine.renamed-outside: departed',
    'machines.delete | machine.unproved | onUnkept | machines delete doubted --confirm doubted | 2 |  | machine.unproved: doubted',
    'machines.delete | confirmation.changed | onUnkept | machines delete remade --confirm remade | 2 |  | confirmation.changed: remade',
    'machines.delete | machine.host-failed | offHost | machines delete dev --confirm dev | 1 |  | machine.host-failed: dev: the host is unplugged',
    'machines.create | done | onHost | machines create new --image base | 0 | {"id":"new","name":"new","state":"stopped","disk":50} | ',
    'machines.create | machine.taken | onHost | machines create Dev --image base | 2 |  | machine.taken: Dev',
    'machines.create | machine.no-image | onHost | machines create box --image ghost | 2 |  | machine.no-image: ghost',
    'machines.create | machine.no-machine | onLost | machines create box --image base | 2 |  | machine.no-machine: box',
    `machines.create | machine.bad-name | onHost | machines create ${long} --image base | 2 |  | machine.bad-name: ${long}`,
    'machines.create | machine.this-mac, before a bad size | onHost | machines create thismac --image base --cpus 9999 | 2 |  | machine.this-mac: thismac',
    'machines.create | machine.host-failed | offHost | machines create box --image base | 1 |  | machine.host-failed: box: the host is unplugged',
    'machines.create | machine.bad-machinefile | onUnread | machines create box --image base --from keep.yaml | 2 |  | machine.bad-machinefile: keep.yaml: a key nothing owns: tags',
    'machines.create | machine.preview-unread | onUnshown | machines create box --from keep.yaml --preview 5e1f --press one | 2 |  | machine.preview-unread: box',
    'machines.create | machine.preview-uncoverable | onUncoverable | machines create box --from keep.yaml --preview 5e1f --press one | 2 |  | machine.preview-uncoverable: box',
    'machines.create | machine.press-needed | onSpent | machines create box --from keep.yaml --preview 5e1f --press one | 2 |  | machine.press-needed: box',
    'machines.create | machine.unfollowed | onUnfollowed | machines create box --image base --from keep.yaml | 1 |  | machine.unfollowed: box was made, and follows no keep.yaml: box could not be opened',
    'machines.list | the fleet after the makes | onHost | machines list | 0 | {"machines":[{"id":"dev","name":"dev","state":"stopped"},{"id":"new","name":"new","state":"stopped","disk":50}]} | ',
    'machines.create | machine.bad-size | onHost | machines create box --image base --memory 8X | 2 |  | machine.bad-size: 8X',
    'machines.create | machine.bad-mount | onHost | machines create box --image base --mount .ssh | 2 |  | machine.bad-mount: .ssh',
    'machines.create | machine.bad-network | onHost | machines create box --image base --network wifi | 2 |  | machine.bad-network: wifi',
    'machines.create | machine.low-space | onFull | machines create box --image base | 2 |  | machine.low-space: 14% free',
    'machines.create | machine.small-disk | onHost | machines create box --image base --disk 10G | 2 |  | machine.small-disk: box: 10G asked, 50G at least',
    'machines.create | done, a throwaway | onHost | machines create tmp --image base --ephemeral | 0 | {"id":"tmp","name":"tmp","state":"stopped","disk":50,"ephemeral":true} | ',
    'machines.edit | done | onHost | machines edit dev --disk 60G | 0 | {"id":"dev","name":"dev","state":"stopped","disk":60} | ',
    'machines.edit | machine.small-disk | onHost | machines edit dev --disk 55G | 2 |  | machine.small-disk: dev: 55G asked, 60G at least',
    'machines.edit | machine.taken | onHost | machines edit dev --name NEW | 2 |  | machine.taken: NEW',
    'machines.edit | machine.this-mac | onHost | machines edit dev --name this-mac | 2 |  | machine.this-mac: this-mac',
    'machines.edit | machine.bad-size | onHost | machines edit dev --cpus zero | 2 |  | machine.bad-size: zero',
    'machines.edit | machine.unasked | onHost | machines edit dev | 2 |  | machine.unasked: dev',
    'machines.edit | machine.no-machine | onHost | machines edit ghost --memory 8G | 2 |  | machine.no-machine: ghost',
    `machines.edit | machine.bad-name | onHost | machines edit ${long} --memory 8G | 2 |  | machine.bad-name: ${long}`,
    'machines.edit | machine.running | onMacs | machines edit one --memory 8G | 2 |  | machine.running: one',
    'machines.edit | machine.host-failed | offHost | machines edit dev --memory 8G | 1 |  | machine.host-failed: dev: the host is unplugged',
    'machines.restart | confirmation.needed | onHost | machines restart dev | 2 |  | confirmation.needed: what runs on the machine dev and was not saved',
    'machines.restart | done | onHost | machines restart dev --yes | 0 | {"id":"dev","name":"dev","state":"running"} | ',
    'machines.restart | machine.no-machine | onHost | machines restart ghost --yes | 2 |  | machine.no-machine: ghost',
    `machines.restart | machine.bad-name | onHost | machines restart ${long} --yes | 2 |  | machine.bad-name: ${long}`,
    'machines.restart | machine.host-failed | offHost | machines restart dev --yes | 1 |  | machine.host-failed: dev: the host is unplugged',
    'machines.restart | machine.two-macs | onMacs | machines restart three --yes | 2 |  | machine.two-macs: three: one and two run',
    'machines.cleanup | confirmation.needed | onHost | machines cleanup | 2 |  | confirmation.needed: every throwaway machine that is stopped, its disk and everything on it',
    'machines.cleanup | machine.kept | onHost | machines cleanup dev --yes | 2 |  | machine.kept: dev',
    'machines.cleanup | machine.no-machine | onHost | machines cleanup ghost --yes | 2 |  | machine.no-machine: ghost',
    `machines.cleanup | machine.bad-name | onHost | machines cleanup ${long} --yes | 2 |  | machine.bad-name: ${long}`,
    'machines.cleanup | machine.host-failed | offHost | machines cleanup --yes | 1 |  | machine.host-failed: the host is unplugged',
    'machines.cleanup | done | onHost | machines cleanup --yes | 0 | {"deleted":["tmp"],"running":[]} | ',
    'machines.list | the fleet at the end: the kept machines alone | onHost | machines list | 0 | {"machines":[{"id":"dev","name":"dev","state":"running","disk":60},{"id":"new","name":"new","state":"stopped","disk":50}]} | ',
];

const reachedBox = '{"machine":"box","address":"192.168.64.9","config":"/state/ssh/config"}';

// value: the calls of a fleet whose machines the engine made, reached under the pins handed, at one address: `box`
// and `off` are pinned, `loose` never is.
function reachable(
    pinned: (context: Context, name: string) => Promise<string>,
): readonly Handler[] {
    const host = new Host(
        { name: 'box', state: 'running' },
        { name: 'off', state: 'stopped' },
        { name: 'loose', state: 'running' },
    );
    return over(host, [], {
        reaching: {
            address: async () => await Promise.resolve('192.168.64.9'),
            config: '/state/ssh/config',
            pinned,
            spell: async () => {
                await Promise.resolve();
            },
        },
    }).calls;
}

// value: the outcomes of the three calls that reach into a machine: a session, a command, a copy.
function reachLines(mac: string): readonly string[] {
    const report = `${mac}/Documents/report.pdf`;
    return [
        `machines.ssh | done | onReach | machines ssh box | 0 | ${reachedBox} | `,
        'machines.ssh | machine.bad-name | onReach | machines ssh Box | 2 |  | machine.bad-name: Box',
        'machines.ssh | machine.no-machine | onReach | machines ssh ghost | 2 |  | machine.no-machine: ghost',
        'machines.ssh | machine.elsewhere | onReach | machines ssh mini/build | 2 |  | machine.elsewhere: mini',
        'machines.ssh | machine.not-running | onReach | machines ssh off | 2 |  | machine.not-running: off',
        'machines.ssh | machine.unpinned | onReach | machines ssh loose | 2 |  | machine.unpinned: loose',
        'machines.ssh | machine.host-failed | onUnreached | machines ssh box | 1 |  | machine.host-failed: box: the records are unreadable',
        `machines.exec | done | onReach | machines exec box -- uname -a | 0 | ${reachedBox} | `,
        'machines.exec | machine.bad-name | onReach | machines exec Box -- uname | 2 |  | machine.bad-name: Box',
        'machines.exec | machine.bad-command | onReach | machines exec box -- a\u0000b | 2 |  | machine.bad-command: box',
        'machines.exec | machine.no-machine | onReach | machines exec ghost -- uname | 2 |  | machine.no-machine: ghost',
        'machines.exec | machine.elsewhere | onReach | machines exec mini/build -- uname | 2 |  | machine.elsewhere: mini',
        'machines.exec | machine.not-running | onReach | machines exec off -- uname | 2 |  | machine.not-running: off',
        'machines.exec | machine.unpinned | onReach | machines exec loose -- uname | 2 |  | machine.unpinned: loose',
        'machines.exec | machine.host-failed | onUnreached | machines exec box -- uname | 1 |  | machine.host-failed: box: the records are unreadable',
        `machines.cp | done | onCopy | machines cp ${report} build:. | 0 | {"source":"${report}","destination":"build:~/report.pdf","bytes":11} | `,
        `machines.cp | machine.exists | onCopy | machines cp ${report} build:. | 2 |  | machine.exists: build:~/report.pdf`,
        `machines.cp | machine.bad-path | onCopy | machines cp ${mac}/.ssh/config build:. | 2 |  | machine.bad-path: ${mac}/.ssh/config: a copy never reaches Library nor a hidden file or folder of your home, where keys are kept`,
        `machines.cp | machine.bad-name | onCopy | machines cp ${report} Dev:. | 2 |  | machine.bad-name: Dev`,
        `machines.cp | machine.no-machine | onCopy | machines cp ${report} ghost:. | 2 |  | machine.no-machine: ghost`,
        `machines.cp | machine.not-running | onCopy | machines cp ${report} off:. | 2 |  | machine.not-running: off`,
        `machines.cp | machine.unpinned | onCopy | machines cp ${report} raw:. | 2 |  | machine.unpinned: raw`,
        `machines.cp | machine.unreached | onCopy | machines cp ${report} far:. | 1 |  | machine.unreached: far: no route to it`,
        `machines.cp | machine.host-failed | offHost | machines cp dev:report.pdf ${mac}/Downloads | 1 |  | machine.host-failed: dev: the host is unplugged`,
    ];
}

afterAll(cleaned);

describe('machines', () => {
    test('testEveryDeclaredOutcomeOfMachines', async () => {
        // Given - one host held in memory that the outcomes change in order, and hosts that refuse each in its way
        const c = await copying();
        const calls = {
            ...hosts(),
            onCopy: [
                bindPlan(
                    copy,
                    async (context, input) => await c.copier.copy(context, input),
                    async (context, input) => await foretelling(c.copier, context, input),
                ),
            ],
            onReach: reachable(
                async (_context, name) =>
                    await Promise.resolve(name === 'loose' ? '' : `SHA256:${name}`),
            ),
            onUnreached: reachable(
                async () => await Promise.reject(new Error('the records are unreadable')),
            ),
        };
        const outcomes = outcomesOf(calls, [...reachLines(c.mac), ...lines]);

        // When - every outcome is asked through the command derived from its declaration
        const [got, want] = await told(outcomes);

        // Then - only the closed command has neither a success nor a confirmation. `swept` proves the doubt of a cleanup.
        expect(got).toStrictEqual(want);
        expect(unproved(outcomes, calls.onHost)).toStrictEqual([
            'machines.rebuild has no specification of its success',
            'machines.rebuild destroys, and no specification proves it asks first',
            'machines.cleanup declares confirmation.untold and no specification proves it',
        ]);
    });

    test('a machine shown says the size what runs it holds now, none when it holds none, and a size not read leaves the show whole', async () => {
        // Given - a host whose dev holds a size and lab none, and one whose every size fails to be read
        const host = new Host({ name: 'dev', state: 'stopped' }, { name: 'lab', state: 'stopped' });
        host.sizes = new Map([['dev', { cpus: 4, memory: 8192 }]]);
        const unread = new Host({ name: 'dev', state: 'stopped' });
        unread.sized = fails;
        const on = new Program({ calls: over(host, pages).calls, name: 'spwn' });
        const off = new Program({ calls: over(unread, pages).calls, name: 'spwn' });

        // When - each is shown, then the size changes under dev and it is shown again
        const dev = await on.told(background(), ['machines', 'show', 'dev']);
        const lab = await on.told(background(), ['machines', 'show', 'lab']);
        host.sizes.set('dev', { cpus: 2, memory: 4096 });
        const again = await on.told(background(), ['machines', 'show', 'dev']);
        const failed = await off.told(background(), ['machines', 'show', 'dev']);

        // Then - dev carries its size after its state, as it is at each showing; lab and the unread one carry none
        expect([
            dev[1].startsWith(
                '{"id":"dev","name":"dev","state":"stopped","cpus":4,"memory":8192,"pages":[',
            ),
            lab[1].startsWith('{"id":"lab","name":"lab","state":"stopped","pages":['),
            again[1].startsWith(
                '{"id":"dev","name":"dev","state":"stopped","cpus":2,"memory":4096,"pages":[',
            ),
            failed[0],
            failed[1].startsWith('{"id":"dev","name":"dev","state":"stopped","pages":['),
        ]).toStrictEqual([true, true, true, 0, true]);
    });

    test('no machine is made or renamed under the name of the computer itself', async () => {
        // Given - a host held in memory with one machine stopped
        const program = new Program({
            calls: over(new Host({ name: 'dev', state: 'stopped' }), pages).calls,
            name: 'spwn',
        });

        // When - a machine is made, then renamed, under `This Mac`
        const made = await program.told(background(), ['machines', 'create', 'This Mac']);
        const renamed = await program.told(background(), [
            'machines',
            'edit',
            'dev',
            '--name',
            'This Mac',
        ]);

        // Then - each is refused in its own mode, one sentence, and the machine keeps its own
        expect([made, renamed]).toStrictEqual([
            [2, '', 'machine.this-mac: This Mac'],
            [2, '', 'machine.this-mac: This Mac'],
        ]);
    });
});
