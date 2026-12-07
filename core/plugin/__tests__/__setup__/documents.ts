export const whole =
    'kind: plugin\n' +
    "summary: 'An editor.'\n" +
    'app:\n' +
    '    installs: [cask]\n' +
    '    methods:\n' +
    '        - os: macos\n' +
    '          cask: editor\n' +
    'settings:\n' +
    '    - name: editor-theme\n' +
    "      summary: 'Its theme.'\n" +
    'skills:\n' +
    '    - name: editor\n' +
    "      summary: 'Use the editor.'\n";

const served =
    'kind: plugin\n' +
    "summary: 'The notes of a team.'\n" +
    'provides: [notes]\n' +
    'service:\n' +
    '    entry: [node, index.js]\n' +
    '    cookies:\n' +
    '        domains: [notes.example]\n' +
    '        names: [session]\n';

// invariant: a text a case changes is one the document holds, so a case never quietly changes nothing.
export function swapped(given: string, old: string, replacement: string): string {
    if (!given.includes(old)) {
        throw new Error(`the document does not hold ${old}`);
    }
    return given.replace(old, () => replacement);
}

// value: what a document does, the document itself, and the sentences a manifest is refused with: none for a manifest
// that is read whole.
export type Case = readonly [does: string, given: string, says: readonly string[]];

const retiredNumber =
    '1:1: `manifest` is no key of a plugin now: a plugin says its kind and no number, so remove the line';
const retiredName =
    '2:1: `name` is no key of a plugin now: a plugin is named by its file, `<name>.yaml`, so remove the line';
const ways = '[apt cask formula bun script path]';
const system = '6:11: the method 1 of its app names one system, by `os` or by `family`';
const cookies = '    cookies:\n        domains: [notes.example]\n        names: [session]\n';
const method = '    methods:\n        - os: macos\n          cask: editor\n';
const cask = '          cask: editor\n';

// value: the documents the manifest is read from, each whole or refused with its sentences, in the order of the Go's.
export const cases: readonly Case[] = [
    ['a whole manifest', whole, []],
    [
        'settings alone',
        "kind: plugin\nsummary: 'An editor.'\nsettings:\n    - name: editor-theme\n      summary: 'Its theme.'\n",
        [],
    ],
    ['a number, which a manifest no longer carries', `manifest: 2\n${whole}`, [retiredNumber]],
    [
        'another kind',
        swapped(whole, 'kind: plugin', 'kind: kit'),
        ['1:1: its kind is not `plugin`'],
    ],
    [
        'no kind',
        swapped(whole, 'kind: plugin\n', ''),
        ['1:1: it has no `kind`: a plugin opens with `kind: plugin`'],
    ],
    [
        'a name, which its file says',
        swapped(whole, 'kind: plugin\n', 'kind: plugin\nname: editor\n'),
        [retiredName],
    ],
    ['a plugin it requires, by its Library name', `${whole}requires: ['@spwn/git', bun]\n`, []],
    [
        'a plugin it requires, by no Library name',
        `${whole}requires: [Git]\n`,
        ['14:12: `requires[0]` is not a Library name, bare or `@<source>/<name>`'],
    ],
    ['no summary', swapped(whole, "'An editor.'", "''"), ['2:10: it has no summary']],
    [
        'nothing held',
        "kind: plugin\nsummary: 'An editor.'\n",
        [
            '1:1: it holds nothing: a plugin is an app, settings, skills, a service, or a mix of them',
        ],
    ],
    ['a service alone', served, []],
    ['a service that needs no cookie', swapped(served, cookies, ''), []],
    [
        'a service with no entry',
        swapped(served, '[node, index.js]', '[]'),
        ['5:12: its service has no entry: the command the host starts it with'],
    ],
    [
        'a service shown as no command',
        swapped(served, 'provides: [notes]\n', ''),
        ['3:1: its service is shown as no command: it provides the command a machine has for it'],
    ],
    [
        'cookies of no domain',
        swapped(served, '[notes.example]', '[]'),
        ['7:18: the cookies of its service name no domain'],
    ],
    [
        'an app with no method',
        swapped(whole, method, '    methods: []\n'),
        ['5:14: its app has no method'],
    ],
    [
        'an app that installs an unknown way',
        swapped(whole, '[cask]', '[snap]'),
        [`4:16: its app installs "snap", which is no way of a method: ${ways}`],
    ],
    [
        'a method for no system',
        swapped(whole, `        - os: macos\n${cask}`, '        - cask: editor\n'),
        [system],
    ],
    [
        'a method for two systems',
        swapped(whole, cask, `${cask}          family: linux\n`),
        ['8:11: the method 1 of its app names one system, by `os` or by `family`'],
    ],
    [
        'a method with no way',
        swapped(whole, cask, ''),
        [`6:11: the method 1 of its app has the ways [], and a method has exactly one of ${ways}`],
    ],
    [
        'a method with two ways',
        swapped(whole, cask, `${cask}          bun: editor\n`),
        [
            `8:11: the method 1 of its app has the ways [cask bun], and a method has exactly one of ${ways}`,
        ],
    ],
    [
        'a setting with no name',
        swapped(whole, 'name: editor-theme', "name: ''"),
        ['9:13: its setting "" is not named in lowercase letters, digits and dashes'],
    ],
    [
        'a skill with no name',
        swapped(whole, '    - name: editor\n', "    - name: ''\n"),
        ['12:13: its skill "" is not named in lowercase letters, digits and dashes'],
    ],
    [
        'a permission that is none',
        `${whole}permissions: [screen-recordin]\n`,
        [
            '14:15: `permissions[0]` is `screen-recordin`, and it is one of `accessibility`, `screen-recording`, `full-disk-access`; the nearest is `screen-recording`',
        ],
    ],
    [
        'three things wrong at once',
        `${swapped(swapped(whole, "summary: 'An editor.'", "sumary: 'An editor.'"), '[cask]', 'cask')}permissions: accessibility\n`,
        [
            '1:1: it has no summary',
            '2:1: `sumary` is no key of a plugin; the nearest is `summary`',
            '4:15: `app.installs` is text, where a list is expected',
            '14:14: `permissions` is text, where a list is expected',
        ],
    ],
];
