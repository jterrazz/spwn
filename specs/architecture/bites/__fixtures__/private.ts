import type { Fixture } from '../../__setup__/bites.ts';
import { instead, invented } from '../../__setup__/rules/private.ts';

function says(place: string, count: number): string {
    return `${place}: holds a name of the owner's own machines, roles or fleet, ${String(count)} times: write an invented one, ${instead}`;
}

const page = 'docs/guides/machines.md';

const camel = invented.replaceAll(/-(?<head>[a-z])/gu, (_, head: string) => head.toUpperCase());

// value: every way a file holds a name the rule refuses, crossed with the invented one.
export const fixturesI38: readonly Fixture[] = [
    {
        breaks: 'a page names a refused machine',
        patch: { [page]: `# Machines\n\nStart ${invented}, then open it.\n` },
        rule: 'I-38',
        says: [says(`${page}:3`, 1)],
    },
    {
        breaks: 'a refused name in capitals, in a longer name, in a host, and after an escaped line break',
        patch: {
            [page]: `${invented.toUpperCase()} my-${invented}-mini ${invented}.example.net "a\\n${invented}"\n`,
        },
        rule: 'I-38',
        says: [says(`${page}:1`, 4)],
    },
    {
        breaks: 'a refused name joined by underscores, by capitals and by nothing',
        patch: {
            [page]: `${invented.replaceAll('-', '_')} ${invented.replaceAll('-', '')} ${camel}\n`,
        },
        rule: 'I-38',
        says: [says(`${page}:1`, 3)],
    },
    {
        breaks: 'a refused name inside a longer word of capitals',
        patch: { [page]: `my${camel.charAt(0).toUpperCase()}${camel.slice(1)}Mini\n` },
        rule: 'I-38',
        says: [says(`${page}:1`, 1)],
    },
    {
        breaks: 'a refused name with a number after it, in each way its words are joined',
        patch: {
            [page]: `${invented}01 ${invented}-01 ${invented.replaceAll('-', '')}2 ${camel}3Mini\n`,
        },
        rule: 'I-38',
        says: [says(`${page}:1`, 4)],
    },
    {
        breaks: 'a refused name in the path of a file, which the refusal leaves out',
        patch: { [`docs/my-${invented}/page.md`]: 'Nothing.\n' },
        rule: 'I-38',
        says: [says('docs/[name]/page.md', 1)],
    },
    {
        breaks: 'a draft names a refused machine',
        patch: { '__drafts__/notes.txt': `${invented}\n` },
        rule: 'I-38',
        says: [says('__drafts__/notes.txt:1', 1)],
    },
];
