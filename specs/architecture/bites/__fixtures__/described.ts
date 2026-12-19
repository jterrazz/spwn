import type { Fixture } from '../../__setup__/bites.ts';
import { accountsMore, brick, manifest, readme, sound } from '../../__fixtures__/sound.ts';

const accounts = 'extensions/accounts/extension.yaml';

const signins = 'extensions/accounts/display/signins.ts';

const body = "import { mark } from '@spwn/core/extension/display';\nimport type { SignIns } from './contract.ts';\n";

const page = 'id: sign-ins, title: Sign-ins, icon: key, order: 1, pattern: table, call: accounts.list, code: signins';

// value: the manifest of accounts with one page and the call that answers it.
function coded(shown: string): string {
    return manifest('accounts', accountsMore, `calls:\n    - accounts.list\npages:\n    - {${shown}}\n`);
}

const retired = 'says `tabs` or `glances`: a page replaced both, and says who draws its body';

const unnamed = 'a body no page of its unit names: a coded page is declared, and a page of blocks holds no TypeScript';

// value: the oracle's fixtures of P-01 (`p01_paged_test.go`), under their names. Its last three, TypeScript of an
// extension outside its coded pages and the two of a presenter in Go under `page/`, have no meaning in a tree whose
// extensions are TypeScript: a row of `specs/port/divergences.md` says so.
export const fixturesP01: readonly Fixture[] = [
    {
        rule: 'P-01',
        breaks: 'a manifest that still says a tab',
        patch: {
            [accounts]: manifest('accounts', accountsMore, 'tabs:\n    - {id: old, title: Old, display: old, call: accounts.list}\n'),
        },
        says: [`${accounts}: ${retired}`],
    },
    {
        rule: 'P-01',
        breaks: 'a brick that still says a glance',
        patch: {
            'core/machine/machine/brick.yaml': brick('machine', 'living', 'needs: [core/kernel/call]\n', 'publishes:\n    glances: [busy]\n'),
        },
        says: [`core/machine/machine/brick.yaml: ${retired}`],
    },
    {
        rule: 'P-01',
        breaks: 'a page that is blocks and code together',
        patch: { [accounts]: coded(`${page}, blocks: true`), [signins]: body },
        says: [`${accounts}: the page sign-ins is blocks and code together: its body has one author`],
    },
    {
        rule: 'P-01',
        breaks: 'a page that is neither blocks nor code',
        patch: { [accounts]: coded(page.replace(', code: signins', '')) },
        says: [`${accounts}: the page sign-ins is neither blocks nor code: nothing draws its body`],
    },
    {
        rule: 'P-01',
        breaks: 'a coded page with no file',
        patch: { [accounts]: coded(page) },
        says: [
            `${accounts}: the page sign-ins is drawn by the code signins, and display/signins.ts is not there`,
        ],
    },
    {
        rule: 'P-01',
        breaks: 'a page laid out in a pattern nothing knows',
        patch: { [accounts]: coded(page.replace('pattern: table', 'pattern: wall')), [signins]: body },
        says: [
            `${accounts}: the page sign-ins is laid out in "wall", which is none of [dashboard table object gallery document settings]`,
        ],
    },
    {
        rule: 'P-01',
        breaks: 'a page answered by a call the extension does not give',
        patch: { [accounts]: coded(page.replace('call: accounts.list', 'call: accounts.free')), [signins]: body },
        says: [`${accounts}: the page sign-ins is answered by "accounts.free", which is no call the extension gives`],
    },
    {
        rule: 'P-01',
        breaks: 'a body no page names',
        patch: { 'extensions/accounts/display/other.ts': 'export const other = 1;\n' },
        says: [`extensions/accounts/display/other.ts: ${unnamed}`],
    },
    {
        rule: 'P-01',
        breaks: 'a page given twice',
        patch: {
            [accounts]: manifest(
                'accounts',
                accountsMore,
                `calls:\n    - accounts.list\npages:\n    - {${page}}\n    - {${page}}\n`,
            ),
            [signins]: body,
        },
        says: [`${accounts}: gives the page sign-ins twice`],
    },
];

// value: a coded page with its body and the contract generated beside it, which P-01 keeps.
export const pagedKept = { [accounts]: coded(page), [signins]: body };

const flowOutlined = (purpose: string): string =>
    `${readme('flow', purpose)}\n## Contract\n\n- Owns: what it will be.\n- Imports: nothing.\n- Imported by: nothing.\n`;

const opens = 'does not open with its title and its purpose, word for word';

const owns = 'does not say what it owns and what it never does, under `## Owns` and `## Never`';

const statuses = 'is not one of [outline living]';

function product(parts: string): string {
    return (sound()['product.yaml'] ?? '').replace(/parts:\n[\s\S]*$/u, `parts:\n${parts}`);
}

// value: the oracle's fixtures of D-01 (`d01_described_test.go`), under their names, and the port's own of a part
// drafted outside the drafts (PLAN-TS amendment 66, refined by BETA-CUT) and of a part's state and space, which the
// oracle checked with no fixture.
export const fixturesD01: readonly Fixture[] = [
    {
        rule: 'D-01',
        breaks: 'a purpose of two sentences',
        patch: {
            'primitives/flow/brick.yaml': brick('flow', 'outline').replace('It is flow.', 'It is flow. It grows.'),
            'primitives/flow/README.md': flowOutlined('It is flow. It grows.'),
        },
        says: ['primitives/flow: its purpose is not one sentence'],
    },
    {
        rule: 'D-01',
        breaks: 'a README that says something else than the declaration',
        patch: { 'primitives/flow/README.md': flowOutlined('It is something else.') },
        says: [`primitives/flow/README.md: ${opens}`],
    },
    {
        rule: 'D-01',
        breaks: 'an outline that does not say its contract',
        patch: { 'core/machine/image/README.md': `${readme('image')}\nAnd a plan.\n` },
        says: [
            'core/machine/image/README.md: an outline says its contract in three lines, under `## Contract`: `- Owns:`, `- Imports:`, `- Imported by:`',
        ],
    },
    {
        rule: 'D-01',
        breaks: 'a face with no declaration',
        patch: { 'app/desktop/face.yaml': null },
        says: [
            'app/desktop/face.yaml: declares the face ""',
            `app/desktop/face.yaml: status "" ${statuses}`,
            'app/desktop/face.yaml: language "" is not one of [go typescript swift rust shell markdown]',
            'app/desktop: its purpose is not one sentence',
            `app/desktop/README.md: ${opens}`,
        ],
    },
    {
        rule: 'D-01',
        breaks: 'a home decided by no one the rule knows',
        patch: { 'core/machine/image/brick.yaml': `${brick('image', 'outline', 'needs: [core/machine/machine]\n')}decided-by: someone\n` },
        says: [
            'core/machine/image/brick.yaml: decided-by "someone": a home the owner has not confirmed is said `chair, to confirm`',
        ],
    },
    {
        rule: 'D-01',
        breaks: 'a kind of the source with no README',
        patch: { 'store/plugins/README.md': null },
        says: [`store/plugins/README.md: ${opens}`],
    },
    {
        rule: 'D-01',
        breaks: 'a unit beside the zones whose README says something else',
        patch: { 'docs/guides/README.md': readme('guides', 'It is something else.') },
        says: [`docs/guides/README.md: ${opens}`],
    },
    {
        rule: 'D-01',
        breaks: 'a live brick that does not say what it never does',
        patch: { 'primitives/board/README.md': `${readme('board')}\n## Owns\n\n- Channels.\n` },
        says: [`primitives/board/README.md: ${owns}`],
    },
    {
        rule: 'D-01',
        breaks: 'an extension that does not say what it never does',
        patch: { 'extensions/storage/README.md': readme('storage') },
        says: [`extensions/storage/README.md: ${owns}`],
    },
    {
        rule: 'D-01',
        breaks: 'an extension with no manifest',
        patch: { 'extensions/storage/extension.yaml': null },
        says: [
            'extensions/storage/extension.yaml: declares the extension "": run `make generate`',
            `extensions/storage/extension.yaml: status "" ${statuses}`,
            'extensions/storage: its purpose is not one sentence',
            `extensions/storage/README.md: ${opens}`,
        ],
    },
    {
        rule: 'D-01',
        breaks: 'a zone with no README',
        patch: { 'core/kernel/README.md': null },
        says: [`core/kernel/README.md: ${opens}`],
    },
    {
        rule: 'D-01',
        breaks: 'a folder of zones with no README',
        patch: { 'core/README.md': null },
        says: ['core/README.md: a folder of zones opens with its title and says what its zones are'],
    },
    {
        rule: 'D-01',
        breaks: 'a state outside the closed list',
        patch: { 'primitives/flow/brick.yaml': brick('flow', 'soon') },
        says: [`primitives/flow/brick.yaml: status "soon" ${statuses}`, `primitives/flow/README.md: ${owns}`],
    },
    {
        rule: 'D-01',
        breaks: 'a brick of the kernel with no ring',
        patch: { 'core/kernel/call/brick.yaml': brick('call', 'living') },
        says: [
            'core/kernel/call/brick.yaml: a brick of the kernel, and only one, declares its ring, one of [vocabulary machinery]',
        ],
    },
    {
        rule: 'D-01',
        breaks: 'a part that lives nowhere',
        patch: { 'product.yaml': product('    - {name: Machines, space: machine, state: running, home: [core/moon]}\n') },
        says: ['product.yaml: the part Machines lives in core/moon, which is no zone and no brick'],
    },
    {
        rule: 'D-01',
        breaks: 'laws that hold no README',
        patch: { 'laws/README.md': null },
        says: ['product.yaml: the laws live in laws, which holds no README'],
    },
    {
        rule: 'D-01',
        breaks: 'a drafted part that lives outside the drafts',
        patch: { 'product.yaml': product('    - {name: Agents, space: agent, state: drafted, home: [core/agent]}\n') },
        says: ['product.yaml: the part Agents is drafted and lives in core/agent: a drafted part lives under `__drafts__/`'],
    },
    {
        rule: 'D-01',
        breaks: 'a part that says a state no part has',
        patch: { 'product.yaml': product('    - {name: Machines, space: machine, state: shipped, home: [core/machine]}\n') },
        says: ['product.yaml: the part Machines has state "shipped" in space "machine"'],
    },
    {
        rule: 'D-01',
        breaks: 'a part that says a space the product has not',
        patch: { 'product.yaml': product('    - {name: Machines, space: cloud, state: running, home: [core/machine]}\n') },
        says: ['product.yaml: the part Machines has state "running" in space "cloud"'],
    },
];

// value: a part drafted under the drafts, which D-01 keeps (PLAN-TS amendment 66, refined by BETA-CUT).
export const describedKept = {
    'product.yaml': product(
        '    - {name: Machines, space: machine, state: running, home: [core/machine]}\n    - {name: Agents, space: agent, state: drafted, home: [__drafts__/outline/core/agent]}\n',
    ),
};
