import type { Files } from '../../__setup__/files.ts';
import { fieldOf, listOf, parsed, textOf } from './fields.ts';
import type { Fields } from './fields.ts';
import { membersOf } from './members.ts';
import type { Member } from './members.ts';

// value: one zone as its `zone.yaml` declares it, or the program as its `program.yaml` does.
export type Zone = {
    readonly api: boolean;
    // value: the folders between a zone and its bricks or its kinds, each a domain of the product, by its name.
    readonly domains: readonly string[];
    readonly effects: boolean;
    readonly extensions: boolean;
    readonly holds: readonly string[];
    readonly imports: readonly string[];
    // value: the folder of each kind, from the zone: `<domain>/<kind>`.
    readonly kinds: readonly string[];
    readonly path: string;
    readonly program: boolean;
    readonly space: string;
    readonly specimen: string;
    readonly standalone: boolean;
};

// value: one brick as its `brick.yaml` declares it; an extension, a folder of the zone of extensions; the program,
// the zone that is its own one brick.
export type Brick = {
    readonly composes: boolean;
    readonly declaration: string;
    readonly extension: boolean;
    readonly faces: readonly string[];
    // value: what an extension's `extension.yaml` says it reaches, the owner's word on it; a brick says none.
    readonly grants: readonly string[];
    // value: the name a call is said under, `<name>.<verb>`: a brick's `brick`, an extension's `extension`, the
    // program's `program`.
    readonly name: string;
    readonly needs: readonly string[];
    readonly path: string;
    // value: the calls a brick gives and owes, by their `<noun>.<verb>`; an extension and the program give none here.
    readonly publishes: readonly string[];
    readonly ring: string;
    readonly status: string;
    readonly zone: string;
};

// value: a run of one document on the fake systems: nothing when what it asks is seen there, else what was not.
export type Run = (document: string) => string;

export type Tree = {
    readonly bricks: ReadonlyMap<string, Brick>;
    // value: the run the cases of a document are judged by, when a fixture hands one; none for a fixture that says no
    // run is handed; the document's own when absent.
    readonly effects?: null | Run;
    readonly files: Files;
    readonly laws: string;
    readonly members: readonly Member[];
    readonly zones: ReadonlyMap<string, Zone>;
};

function kindsOf(value: unknown): readonly string[] {
    return Array.isArray(value)
        ? value.map((kind: unknown) =>
              ['domain', 'kind']
                  .map((key) =>
                      textOf(
                          typeof kind === 'object' && kind !== null ? Reflect.get(kind, key) : '',
                      ),
                  )
                  .join('/'),
          )
        : [];
}

function domainsOf(fields: Fields): readonly string[] {
    const ofKinds = kindsOf(fields.kinds).map((kind) => kind.slice(0, kind.indexOf('/')));
    return [...new Set([...listOf(fields.domains), ...ofKinds])];
}

function zoneOf(path: string, fields: Fields, program: boolean): Zone {
    return {
        api: fields.api === true,
        domains: domainsOf(fields),
        effects: typeof fields.effects === 'object' && fields.effects !== null,
        extensions: fields.extensions === true,
        holds: listOf(fields.holds),
        imports: listOf(fields.imports),
        kinds: kindsOf(fields.kinds),
        path,
        program,
        space: textOf(fields.space),
        specimen: textOf(fields.specimen),
        standalone: fields.standalone === true,
    };
}

const namedBy: Readonly<Record<string, string>> = {
    'brick.yaml': 'brick',
    'extension.yaml': 'extension',
    'program.yaml': 'program',
};

function brickOf(path: string, zone: string, fields: Fields, declaration: string): Brick {
    const published = declaration === 'brick.yaml' ? fieldOf(fields, 'publishes') : undefined;
    return {
        composes: fields.composes === true,
        declaration,
        extension: declaration === 'extension.yaml',
        faces: listOf(fields.faces),
        grants: listOf(fields.grants),
        name: textOf(fields[namedBy[declaration] ?? '']),
        needs: listOf(fields.needs),
        path,
        publishes: [...listOf(fieldOf(published, 'calls')), ...listOf(fieldOf(published, 'owed'))],
        ring: textOf(fields.ring),
        status: textOf(fields.status),
        zone,
    };
}

// value: a folder is artefact of a run, never judged: a dot name, a `node_modules`, a build's `dist`.
export function artefact(name: string): boolean {
    const base = name.slice(name.lastIndexOf('/') + 1);
    return base.startsWith('.') || base === 'node_modules' || base === 'dist';
}

function bricksOfZone(files: Files, zone: Zone): readonly Brick[] {
    const bricks: Brick[] = [];
    const folders = zone.extensions
        ? zone.domains.map((domain) => `${zone.path}/${domain}`)
        : [zone.path];
    const entries = folders.flatMap((folder) =>
        files.list(folder).map((entry) => ({ ...entry, path: `${folder}/${entry.name}` })),
    );
    const declaration = zone.extensions ? 'extension.yaml' : 'brick.yaml';
    for (const { folder, name, path } of entries) {
        if (!folder || artefact(name)) {
            continue;
        }
        const fields = parsed(files.read(`${path}/${declaration}`));
        if (fields !== undefined || zone.extensions) {
            bricks.push(brickOf(path, zone.path, fields ?? {}, declaration));
        }
    }
    return bricks;
}

// invariant: the tree is read from its declarations alone: `product.yaml` lists the zones, a
// zone's `zone.yaml` declares it, a folder of a zone is a brick when it holds a `brick.yaml`, and every folder of a
// domain of the zone of extensions is one. The one program is a zone and its only brick at once: its folder holds a `program.yaml`.
export function load(files: Files): Tree {
    const product = parsed(files.read('product.yaml')) ?? {};
    const zones = new Map<string, Zone>();
    const bricks = new Map<string, Brick>();
    for (const path of listOf(product.zones)) {
        const declared = parsed(files.read(`${path}/zone.yaml`));
        if (declared !== undefined) {
            const zone = zoneOf(path, declared, false);
            zones.set(path, zone);
            for (const brick of bricksOfZone(files, zone)) {
                bricks.set(brick.path, brick);
            }
            continue;
        }
        const program = parsed(files.read(`${path}/program.yaml`));
        if (program !== undefined) {
            zones.set(path, zoneOf(path, program, true));
            bricks.set(path, brickOf(path, path, program, 'program.yaml'));
        }
    }
    return { bricks, files, laws: textOf(product.laws), members: membersOf(files), zones };
}
