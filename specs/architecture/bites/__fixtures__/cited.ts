import type { Fixture } from '../../__setup__/bites.ts';

function says(place: string, cited: string): string {
    return `${place}: a comment cites "${cited}", which is not in the repository: say the reason itself, or nothing`;
}

const file = 'scripts/kept.ts';

// value: every way a comment cites what the repository does not hold.
export const fixturesI41: readonly Fixture[] = [
    {
        breaks: 'a comment cites an amendment of a plan',
        patch: { [file]: '// invariant: a name is kept (plan amendment 12).\nexport {};\n' },
        rule: 'I-41',
        says: [says(`${file}:1`, 'amendment 12')],
    },
    {
        breaks: 'a citation broken over two lines of one comment',
        patch: { [file]: '// value: a name is kept (plan\n// value: amendments\n// value: 12 and 13).\n' },
        rule: 'I-41',
        says: [says(`${file}:2`, 'amendments 12')],
    },
    {
        breaks: 'a lot, a judgement and a private page, in the comments of three languages',
        patch: {
            'scripts/kept.css': '/* The ink of design/INK.md. */\n',
            'scripts/kept.rs': '/// The door, as JUDGEMENT-2026-01-02 keeps it.\n',
            'scripts/kept.sh': '# The bench T1-DOOR-2B read.\n',
        },
        rule: 'I-41',
        says: [
            says('scripts/kept.css:1', 'design/INK.md'),
            says('scripts/kept.rs:1', 'JUDGEMENT-2026-01-02'),
            says('scripts/kept.sh:1', 'T1-DOOR-2B'),
        ],
    },
    {
        breaks: 'a comment cites the private page of the resources',
        patch: { 'scripts/kept.txt': '# goal none (RESOURCES.md: 145 MB resident)\n' },
        rule: 'I-41',
        says: [says('scripts/kept.txt:1', 'RESOURCES.md')],
    },
];

// value: what a comment may cite, being in the repository, a word with its number, the heading of a decision's own
// amendment, and a string, which is no comment.
export const citedKept: Readonly<Record<string, string>> = {
    'docs/decisions/ADR-012-kept.md': '# ADR-012\n\n## Amendment 1\n\nA name is kept.\n',
    [file]: "// invariant: ADR-012 and I-38 hold it, on EXT-4 too.\nexport const mark = 'by amendment 12';\n",
};
