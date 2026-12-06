import { document } from '../../../../core/plugin/manifest.ts';
import { allPending } from '../../__fixtures__/sound.ts';
import type { Fixture } from '../../__setup__/bites.ts';
import type { Run } from '../../__setup__/tree.ts';

const pending = 'core/plugin/specs/schema/pending.txt';
const cases = 'core/plugin/specs/schema/manifest.cases.yaml';

const noKind =
    "- does: 'no kind'\n  proves: ['. no-kind']\n  given: \"summary: 'The clock.'\\nsettings:\\n    - {name: zone, summary: 'The zone.'}\\n\"\n  says: ['1:1: it has no `kind`: a plugin opens with `kind: plugin`']\n";

const installsCask =
    "- does: 'a tool that gives casks'\n  proves: ['app.installs effect']\n  given: \"kind: plugin\\nsummary: 'A tool.'\\napp:\\n    installs: [cask]\\n    methods:\\n        - {os: macos, cask: tool}\\n\"\n  says: []\n";

// value: a fake system that installs the ways an app gives, and answers whether it was handed this one; any way, for
// nothing.
function installs(way: string): Run {
    return (text) => {
        const [read, , refusals] = document.parse('tool.yaml', text);
        const given = read?.app?.installs ?? [];
        if (refusals.length > 0) {
            return refusals.error();
        }
        if (given.length === 0) {
            return 'no way was installed';
        }
        return way === '' || given.some((one) => one === way)
            ? ''
            : `the ways installed are [${given.join(' ')}], and \`${way}\` is not one`;
    };
}

const casesOwedBy = `${cases}: the case`;

const swappedGreen = `${casesOwedBy} "a tool that gives casks" does not prove \`app.installs effect\`: its run stays green with each value at \`app.installs\` swapped for the next word of \`apt\`, \`cask\`, \`formula\`, \`bun\`, \`script\`, \`path\`: claimed, not exercised`;

// value: the oracle's fixtures of S-09 (`s09_supported_test.go`), under their names.
export const fixturesS09: readonly Fixture[] = [
    {
        rule: 'S-09',
        breaks: 'a proof that is owed, with no case and no pending line',
        patch: { [pending]: allPending.replace('plugin permissions effect\n', '') },
        says: [
            `${pending}: \`plugin permissions effect\` is owed: no case proves it, and no line says it is pending`,
        ],
    },
];

// value: the oracle's fixtures of S-10 (`s10_owed_alone_test.go`), under their names.
export const fixturesS10: readonly Fixture[] = [
    {
        rule: 'S-10',
        breaks: 'a pending line for a key the manifest does not have',
        patch: { [pending]: `${allPending}plugin colour accepted\n` },
        says: [`${pending}: \`plugin colour accepted\` is owed by no property of a document`],
    },
    {
        rule: 'S-10',
        breaks: 'a case that proves of a key of the manifest a proof that key does not owe',
        patch: { [cases]: noKind.replace("'. no-kind'", "'app.installs no-kind'") },
        says: [`${casesOwedBy} "no kind" proves \`app.installs no-kind\`, which the document does not owe`],
    },
    {
        rule: 'S-10',
        breaks: 'a case that proves a key the manifest does not have',
        patch: {
            [cases]:
                "- does: 'a colour'\n  proves: ['colour accepted']\n  given: \"kind: plugin\\n\"\n  says: ['1:1: it has no `name`', '1:1: it has no `summary`']\n",
        },
        says: [`${casesOwedBy} "a colour" proves \`colour accepted\`, which the document does not owe`],
    },
];

// value: the oracle's fixtures of S-11 (`s11_shrinking_test.go`), under their names.
export const fixturesS11: readonly Fixture[] = [
    {
        rule: 'S-11',
        breaks: 'a pending line a case already proves',
        patch: { [cases]: noKind },
        says: [`${pending}: \`plugin . no-kind\` is pending, and the case "no kind" proves it: remove the line`],
    },
    {
        rule: 'S-11',
        breaks: 'a pending line written twice',
        patch: { [pending]: `${allPending}plugin permissions effect\n` },
        says: [`${pending}: \`plugin permissions effect\` is written twice`],
    },
    {
        rule: 'S-11',
        breaks: 'a pending line a run on a system already proves',
        effects: installs('cask'),
        patch: { [cases]: installsCask },
        says: [
            `${pending}: \`plugin app.installs effect\` is pending, and the case "a tool that gives casks" proves it: remove the line`,
        ],
    },
];

// value: the oracle's fixtures of S-12 (`s12_truthful_test.go`), under their names.
export const fixturesS12: readonly Fixture[] = [
    {
        rule: 'S-12',
        breaks: 'a case that claims a proof its document does not exercise',
        patch: { [cases]: noKind.replace('. no-kind', '. other-kind') },
        says: [
            `${casesOwedBy} "no kind" does not prove \`. other-kind\`: \`other-kind\` is proved by a document refused under that rule at \`\`, and this one is not`,
        ],
    },
    {
        rule: 'S-12',
        breaks: 'a case whose sentence is no longer the one read',
        patch: { [cases]: noKind.replace('opens with', 'starts with') },
        says: [
            `${casesOwedBy} "no kind" says ["1:1: it has no \`kind\`: a plugin starts with \`kind: plugin\`"], and its document is read with ["1:1: it has no \`kind\`: a plugin opens with \`kind: plugin\`"]`,
        ],
    },
    {
        rule: 'S-12',
        breaks: 'a case that says one refusal more than its document is read with',
        patch: { [cases]: noKind.replace("`kind: plugin`']", "`kind: plugin`', '2:1: a second']") },
        says: [
            `${casesOwedBy} "no kind" says ["1:1: it has no \`kind\`: a plugin opens with \`kind: plugin\`" "2:1: a second"], and its document is read with ["1:1: it has no \`kind\`: a plugin opens with \`kind: plugin\`"]`,
        ],
    },
    {
        rule: 'S-12',
        breaks: 'a case that proves nothing',
        patch: { [cases]: noKind.replace("['. no-kind']", '[]') },
        says: [`${casesOwedBy} "no kind" proves nothing`],
    },
    {
        rule: 'S-12',
        breaks: 'a case with a field no case has',
        patch: { [cases]: `${noKind}  colour: 'blue'\n` },
        says: [`${cases}: case 1: field colour not found in type Case`],
    },
    {
        rule: 'S-12',
        breaks: 'a proof on a system claimed with no run on one',
        effects: null,
        patch: { [cases]: installsCask },
        says: [
            `${casesOwedBy} "a tool that gives casks" does not prove \`app.installs effect\`: \`effect\` is proved by a run on the fake systems, and no run is handed the documents of \`plugin\` yet`,
        ],
    },
    {
        rule: 'S-12',
        breaks: 'a run on a system that stays green without the property',
        effects: () => '',
        patch: { [cases]: installsCask },
        says: [
            `${casesOwedBy} "a tool that gives casks" does not prove \`app.installs effect\`: its run stays green without \`app.installs\`: claimed, not exercised`,
            swappedGreen,
        ],
    },
    {
        rule: 'S-12',
        breaks: 'a run on a system that sees a word written, never which',
        effects: installs(''),
        patch: { [cases]: installsCask },
        says: [swappedGreen],
    },
];
