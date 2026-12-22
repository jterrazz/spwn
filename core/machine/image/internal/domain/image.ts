import { fold } from '../../../../kernel/call/json.ts';
import { anImage } from '../../../hypervisor/contract/hypervisor.ts';
import { imagePath } from '../../../machinefile/contract/machinefile.ts';
import type { Doubt, Image } from '../../contract/documents.ts';
import { absent, here, older } from '../../contract/images.ts';
import { buildFailed, noImage, noRecipe } from '../../contract/modes.ts';

// value: an image this build knows: its name, which is also the name of its guest on this Mac, the system its machines
// run, the source it is fetched from, pinned by digest, and whether a machine made from it is locked down before it
// reaches the network.
export type Known = {
    // value: the gigabytes its disk may take whole, as its publisher's manifest says at that digest; none for an image
    // built here, whose copy may take what the one it replaces may.
    readonly disk?: number;
    readonly lockdown: boolean;
    readonly name: string;
    readonly source: string;
    readonly system: string;
};

// invariant: an image fetched from a third party names its source by digest, and the digest moves only by a commit
// (docs/decisions, "An image fetched from a third party is pinned by digest"). A machine made from a macOS image
// fetched so is locked down before it reaches the network. The macOS images come from one publisher: `macos` its base,
// with the Command Line Tools alone, and `macos-xcode` its image with Xcode 27.2 (MACHINEFILES MF-7).
export const fetched: readonly Known[] = [
    {
        disk: 50,
        lockdown: true,
        name: 'macos',
        source: 'ghcr.io/cirruslabs/macos-tahoe-base@sha256:65c3133a633fda8753cf1f71f2d55727792d534a2125b0032466563dcc8e58fd',
        system: 'macos',
    },
    {
        disk: 140,
        lockdown: true,
        name: 'macos-xcode',
        source: 'ghcr.io/cirruslabs/macos-tahoe-xcode@sha256:f8315a2f627daf64ab2c4e11d29a4d267953902a16151ee28fcdd7185927c317',
        system: 'macos',
    },
];

// value: what this Mac holds of an image, as the engine's memory keeps it: the source it was fetched from and when,
// and for an image built here, the Machinefile it was built from, the digest of that file as it was read, and the
// system its guest runs.
export type Held = {
    readonly fetched: string;
    readonly machinefile: string;
    readonly recipe: string;
    readonly source: string;
    readonly system: string;
    readonly unproved?: Doubt;
};

// value: the key of a Machinefile an image is built from, and the two words of it a build reads: `vm.image.from`, the
// base its disk starts from, and `vm.image.bake`, the plugins installed in it, by their Library names.
export const key = 'vm';

// value: the document under `vm`, as far as this build reads it.
export type Machine = {
    readonly image: {
        readonly system?: string;
        readonly bake: readonly string[];
        readonly from: string;
    };
};

function kindOf(value: unknown): string {
    if (Array.isArray(value)) {
        return 'array';
    }
    return value === null ? 'null' : typeof value === 'object' ? 'object' : typeof value;
}

// value: the fields of an object read whole, as Go's JSON matches a field: each key one of those named, in any case,
// or it is refused as unknown.
function fields(
    value: unknown,
    where: string,
    names: readonly string[],
): ReadonlyMap<string, unknown> {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        throw new TypeError(`json: cannot unmarshal ${kindOf(value)} into ${where}`);
    }
    const known = new Map<string, unknown>();
    for (const [word, held] of Object.entries(value)) {
        const name = names.find((one) => fold(one) === fold(word));
        if (name === undefined) {
            throw new TypeError(`json: unknown field ${JSON.stringify(word)}`);
        }
        known.set(name, held);
    }
    return known;
}

function text(value: unknown, where: string): string {
    if (value === undefined || value === null) {
        return '';
    }
    if (typeof value !== 'string') {
        throw new TypeError(`json: cannot unmarshal ${kindOf(value)} into ${where}`);
    }
    return value;
}

function texts(value: unknown, where: string): readonly string[] {
    if (value === undefined || value === null) {
        return [];
    }
    if (!Array.isArray(value)) {
        throw new TypeError(`json: cannot unmarshal ${kindOf(value)} into ${where}`);
    }
    return value.map((one: unknown) => text(one, where));
}

// invariant: a document under `vm` is read whole: a word of it this build does not read is refused, never skipped,
// since a machine built without what its file names is the product lying.
export function read(document: string): Machine {
    const parsed: unknown = JSON.parse(document);
    if (parsed === null) {
        return { image: { bake: [], from: '' } };
    }
    const vm = fields(parsed, 'vm', ['image']);
    const image = vm.get('image');
    if (image === undefined || image === null) {
        return { image: { bake: [], from: '' } };
    }
    const words = fields(image, 'vm.image', ['from', 'bake', 'system']);
    return {
        image: {
            ...(words.has('system')
                ? { system: text(words.get('system'), 'vm.image.system') }
                : {}),
            bake: texts(words.get('bake'), 'vm.image.bake'),
            from: text(words.get('from'), 'vm.image.from'),
        },
    };
}

// invariant: a machine made from an image built here is locked down exactly as one made from an image of its system
// fetched: one running macOS before it reaches the network, as `fetched` says of macOS, and one running Linux, whose
// base's own login its build locked, started behind the Mac. A built image whose system its record does not say yet,
// its build not ended, declares nothing a start may trust, and is refused.
export function locks(name: string, held: Held): boolean {
    switch (held.system) {
        case 'macos': {
            return true;
        }
        case 'linux': {
            return false;
        }
        default: {
            throw buildFailed.of(
                `${name}: its build has not ended, so no machine made from it is started`,
            );
        }
    }
}

// value: an image built here, as this build knows it: by its record alone, since no build of the program pins it.
export function built(name: string, held: Held): Known {
    return { lockdown: false, name, source: held.source, system: held.system };
}

// value: an image to build: its name, the Machinefile it is built from, the base that file pins, and the digest of the
// file as it was read, its chain resolved; and the guest it is built in, a machine of the engine's making while the
// build runs.
export class Recipe {
    readonly system: string;
    readonly name: string;
    readonly machinefile: string;
    readonly base: string;
    readonly digest: string;

    constructor(given: {
        readonly system?: string | undefined;
        readonly base: string;
        readonly digest: string;
        readonly machinefile: string;
        readonly name: string;
    }) {
        this.system = given.system ?? '';
        this.name = given.name;
        this.machinefile = given.machinefile;
        this.base = given.base;
        this.digest = given.digest;
    }

    guest(): string {
        return buildGuestOf(this.name);
    }
}

// invariant: a build guest is named as a machine is, so a dot of its image's name is a dash there.
export function buildGuestOf(image: string): string {
    return `build-${image.replaceAll('.', '-')}`;
}

// value: the guest a new copy of an image is made in, beside the one it replaces, until the two are swapped; a dot of
// the image's name is a dash there too, so the lock a make takes for that id covers it.
export function nextGuestOf(image: string): string {
    return `next-${image.replaceAll('.', '-')}`;
}

// value: whether a name is one a build or a new copy of an image is made in.
export function besideName(name: string): boolean {
    return name.startsWith(buildGuestOf('')) || name.startsWith(nextGuestOf(''));
}

const recipeName = /^[a-z0-9][a-z0-9.-]{0,56}$/u;

// value: the last element of a slash-separated path, as Go's `path.Base` reads it.
function baseOf(file: string): string {
    const trimmed = file.replace(/\/+$/u, '');
    if (trimmed === '') {
        return file === '' ? '.' : '/';
    }
    return trimmed.slice(trimmed.lastIndexOf('/') + 1);
}

// value: the extension of a slash-separated path, as Go's `path.Ext` reads it: from its last dot after its last slash.
function extensionOf(file: string): string {
    const dot = file.lastIndexOf('.');
    return dot === -1 || dot < file.lastIndexOf('/') ? '' : file.slice(dot);
}

// value: the name of the image a file makes: a file of the project, named by its path below `machines/`, after its
// file without its extension; a file of the Library, named `@<source>/<name>` or by its bare name, after that whole last
// word, a version's dot kept (`@spwn/ubuntu-24.04` makes `ubuntu-24.04`, plan amendment 112).
export function imageOf(file: string): string {
    const base = baseOf(file);
    if (file.startsWith('@') || !file.includes('/')) {
        return base;
    }
    const extension = extensionOf(file);
    return extension !== '' && base.endsWith(extension) ? base.slice(0, -extension.length) : base;
}

// invariant: an image built from a Machinefile is named as `imageOf` names it; a file whose name is no image's, or is
// the name of an image this build fetches, makes none. A file that says no `vm.image.from` makes none either; the base
// it names is pinned by the hypervisor's own rule, never here.
export function recipeOf(file: string, vm: string | undefined, digest: string): Recipe {
    const path = imagePath(file);
    if (file.includes('\u0000')) {
        throw noRecipe.of(`${path.replaceAll('\u0000', '')}: its path holds a NUL`);
    }
    const name = imageOf(file);
    if (!recipeName.test(name)) {
        throw noRecipe.of(
            `${path}: ${name} is no image's name, small letters, digits, dots and dashes, at most 57`,
        );
    }
    if (fetched.some((one) => one.name === name)) {
        throw noRecipe.of(`${path}: ${name} is an image this build fetches`);
    }
    if (vm === undefined) {
        throw noRecipe.of(`${path}: it says no vm.image.from`);
    }
    let machine: Machine;
    try {
        machine = read(vm);
    } catch (error) {
        throw noRecipe.because(path, error);
    }
    if (machine.image.from === '') {
        throw noRecipe.of(`${path}: it says no vm.image.from`);
    }
    return new Recipe({
        system: machine.image.system,
        base: machine.image.from,
        digest,
        machinefile: file,
        name,
    });
}

// value: the image of that name among the ones this build knows; none, or a name outside an image's grammar, is
// `noImage`.
export function find(known: readonly Known[], name: string): Known {
    const found = anImage(name) ? known.find((one) => one.name === name) : undefined;
    if (found === undefined) {
        throw noImage.of(name);
    }
    return found;
}

// value: an image as this Mac holds it: here at the pinned digest, older at another, absent when it holds none; its
// fields in the order Go writes them.
export function shown(image: Known, held: Held, there: boolean): Image {
    const doubt = held.unproved === undefined ? {} : { unproved: held.unproved };
    if (!there) {
        const { name, source, system } = image;
        return { name, system, source, state: absent, ...doubt };
    }
    return {
        name: image.name,
        system: image.system,
        source: image.source,
        state: held.source === image.source ? here : older,
        fetched: held.fetched,
        ...doubt,
    };
}
