export const whole =
    'kind: plugin\n' +
    "summary: 'An editor.'\n" +
    'app:\n' +
    '    install:\n' +
    '        cask: editor\n' +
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
const script =
    '    install:\n        script:\n            - os: macos\n              run: install-it\n';
const cookies = '    cookies:\n        domains: [notes.example]\n        names: [session]\n';
const installs = '    install:\n        cask: editor\n';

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
        ['12:12: `requires[0]` is not a Library name, bare or `@<source>/<name>`'],
    ],
    ['no summary', swapped(whole, "'An editor.'", "''"), ['2:10: it has no summary']],
    [
        'nothing held',
        "kind: plugin\nsummary: 'An editor.'\n",
        [
            '1:1: it holds nothing: a plugin is an app, settings, skills, MCP servers, a service, or a mix of them',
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
        'an app named by two managers, its order meaning nothing',
        swapped(whole, installs, '    install:\n        cask: editor\n        brew: editor\n'),
        [],
    ],
    [
        'an app seen and never installed',
        swapped(whole, installs, '    installed-if:\n        command: editor\n'),
        [],
    ],
    [
        'an app that names no manager',
        swapped(whole, installs, '    install: {}\n'),
        ['4:14: it names no manager'],
    ],
    [
        'an app that names a manager no provider owns',
        swapped(whole, installs, '    install:\n        snap: editor\n'),
        ['5:9: `app.install.snap` is no key of a way'],
    ],
    [
        'an app that says neither how it installs nor how it is seen',
        swapped(whole, installs, '    bundle: Editor\n'),
        [
            '4:5: its app says neither `install`, the managers that install it, nor `installed-if`, how it is seen',
        ],
    ],
    [
        'an app written with the retired methods',
        swapped(whole, installs, '    methods:\n        - os: macos\n          cask: editor\n'),
        [
            '4:5: `app.methods` is no key of an app now: an app names itself once per manager under `install:`, `install: { brew: ripgrep, apt: [ripgrep] }`, and how it is seen under `installed-if: { path: ... }`',
        ],
    ],
    [
        'a script seen by the path it creates',
        swapped(whole, installs, `${script}              installed-if: { path: ~/.editor }\n`),
        [],
    ],
    [
        'a script drift cannot see',
        swapped(whole, installs, script),
        ['6:15: `app.install.script[0]` has no `installed-if`'],
    ],
    [
        'a script seen two ways at once',
        swapped(
            whole,
            installs,
            `${script}              installed-if: { path: ~/.editor, script: test -e ~/.editor }\n`,
        ),
        [
            '8:48: `app.install.script[0].installed-if` is seen by one `command` on the PATH, one `path` on the machine or one `script` that answers 0, and it has `path` and `script`',
        ],
    ],
    [
        'a script for two systems',
        swapped(
            whole,
            installs,
            `${script}              family: linux\n              installed-if: { path: ~/.editor }\n`,
        ),
        ['6:15: it names its system twice: by `os` or by `family`, or by neither for every system'],
    ],
    [
        'a setting with no name',
        swapped(whole, 'name: editor-theme', "name: ''"),
        ['7:13: its setting "" is not named in lowercase letters, digits and dashes'],
    ],
    [
        'a skill with no name',
        swapped(whole, '    - name: editor\n', "    - name: ''\n"),
        ['10:13: its skill "" is not named in lowercase letters, digits and dashes'],
    ],
    [
        'a permission that is none',
        `${whole}permissions: [screen-recordin]\n`,
        [
            '12:15: `permissions[0]` is `screen-recordin`, and it is one of `accessibility`, `screen-recording`, `full-disk-access`; the nearest is `screen-recording`',
        ],
    ],
    [
        'three things wrong at once',
        `${swapped(swapped(whole, "summary: 'An editor.'", "sumary: 'An editor.'"), installs, '    install: editor\n')}permissions: accessibility\n`,
        [
            '1:1: it has no summary',
            '2:1: `sumary` is no key of a plugin; the nearest is `summary`',
            '4:14: `app.install` is text, where a map of keys is expected',
            '11:14: `permissions` is text, where a list is expected',
        ],
    ],
];
