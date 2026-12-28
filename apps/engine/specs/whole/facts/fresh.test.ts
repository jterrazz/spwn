import { realKernel } from '@spwn/core/engine/system';

import { declared } from '../../../declared.ts';

const kernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});

type Reasons = Readonly<Record<string, string>>;

// value: the acts that change nothing any of these reads says, each family with the reason.
const never: Reasons = {
    'accounts.*': 'an account is signed in or out: a small file of its tool, in a machine',
    'automations.*': 'it stops a work of its own hour, and what that work did is there already',
    'awake.*': 'it keeps a computer awake, and writes nothing in it',
    'needs.clear': 'it hides a need from the list, and mends nothing',
    'permissions.*': 'it says what macOS allows the app',
    'ports.*': 'it opens or closes a door to a machine',
    'rules.*': 'it chooses when a rule speaks, and what the rule then does is an act or a job',
    'servers.*': 'what a server writes once it runs is no act, as with any program of the machine',
    'upkeep.*': 'it sets an hour, and what runs at that hour says by itself the acts it does',
    'vault.*': 'a secret is never said by any of these reads',
};
const devices = 'another device is known or forgotten, and this read is of this one';
const within =
    'it changes this computer or its machines, and no device that may reach it nor a Mac it knows';
const engine = 'an engine that begins again keeps no answer of the one before';
const plugins = 'it changes the tools of a machine, not a file of the Library nor an image';
const settings = 'it writes a value for a machine, which this read does not say';
const switched = 'it switches a part this read does not go through';
const away: Reasons = {
    'devices.*': devices,
    'engine.*': engine,
    'extensions.*': switched,
};
const library: Reasons = {
    ...away,
    'images.*': 'an image is no file of the Library',
    'machines.*': 'a machine is no file of the Library',
    'plugins.*': plugins,
    'settings.*': settings,
    'storage.*': 'it frees the disk of a machine, or images, never a file of the Library',
};

// value: each read of these bricks the window makes, with the acts its `after` leaves out for a reason of its own.
const reads: Readonly<Record<string, Reasons>> = {
    'devices.list': {
        'engine.*': engine,
        'extensions.*': switched,
        'images.*': within,
        'library.*': within,
        'machinefile.*': within,
        'machines.*': within,
        'plugins.*': within,
        'settings.*': within,
        'sources.*': within,
        'storage.*': within,
    },
    'hypervisor.show': {
        ...away,
        'library.*': 'a file of the Library is no part of the copy of Tart',
        'plugins.*': plugins,
        'settings.*': settings,
        'sources.*': 'a source is no part of the copy of Tart',
        'storage.*': 'it frees the disk of a machine or images, never the copy of Tart',
    },
    'images.list': { ...away, 'plugins.*': plugins, 'settings.*': settings },
    'journal.show': {
        '*': 'each act adds its line once it ended, and the program says so after the line is kept',
    },
    'library.list': library,
    'library.show': library,
    'machinefile.list': {},
    'settings.levels': {
        'engine.*': engine,
        'images.*': 'an image holds no value of a setting',
        'storage.*': 'it frees a disk, and no value of a setting is among what it frees',
    },
    'storage.show': {
        'devices.*': devices,
        'engine.*': engine,
        'library.*': 'a file of the Library is a few lines, on this computer alone',
        'settings.*': 'a value is a few words of a file',
        'sources.*': 'a source is a few files, which no row of a disk counts',
    },
};

function named(names: readonly string[], act: string): boolean {
    return names.some(
        (one) =>
            one === '*' || one === act || (one.endsWith('.*') && act.startsWith(one.slice(0, -1))),
    );
}

describe('fresh', () => {
    test('each act of the program makes a read of these bricks stale, or is excused by name with its reason', () => {
        // Given - every call the program declares, and which of them act
        const metas = declared(kernel).map((one) => one.meta());
        const acts = metas
            .filter((meta) => meta.acts || meta.confirms || meta.plans)
            .map(({ name }) => name);

        // When - each act is looked for in what the read names, then in what is excused
        const found = Object.entries(reads).map(([name, own]) => {
            const after = metas.find((meta) => meta.name === name)?.fresh?.after ?? [];
            const excused = Object.keys(after.includes('*') ? {} : { ...never, ...own });
            return {
                forgotten: acts.filter((act) => !named(after, act) && !named(excused, act)),
                idle: [...after, ...excused].filter(
                    (one) => !acts.some((act) => named([one], act)),
                ),
                kept: after.length > 0,
                name,
            };
        });

        // Then - none is forgotten, and nothing named or excused is an act the program no longer has
        expect(acts.length).toBeGreaterThan(70);
        expect(found).toStrictEqual(
            Object.keys(reads).map((name) => ({ forgotten: [], idle: [], kept: true, name })),
        );
    });
});
