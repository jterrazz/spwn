import type { Fleet } from '../../../../../application/fleet/gateway.ts';
import type { Device, LibraryEntry } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { gb, plural } from '../../../../../application/fleet/said.ts';
import { declaredOf, imageOf, LIFE, systemName } from './declared.ts';
import type { Kind } from './declared.ts';

export type PlanLine = { readonly items: readonly string[]; readonly title: string };

// invariant: a spawn's plan is three lines, what it creates, what it installs and the checks that start, each with its
// list; none when the source serves the size, the system, the programs or the settings not.
export function planOf(
    entry: LibraryEntry,
    on: Device,
    source: Fleet['source'],
): readonly PlanLine[] | undefined {
    const [memory, disk, system, programs, life] = [
        servedOf(entry.memory),
        servedOf(entry.disk),
        servedOf(entry.system),
        servedOf(entry.programs),
        servedOf(entry.life),
    ];
    const declared = declaredOf(entry, 'machine', source);
    if (
        memory === undefined ||
        disk === undefined ||
        system === undefined ||
        programs === undefined ||
        declared === undefined
    ) {
        return undefined;
    }
    const settings = declared.filter((one) => one.area !== 'Programs');
    return [
        {
            items: [
                `From the ${imageOf(system)} system image`,
                `${gb(disk)} disk`,
                LIFE[life ?? 'kept'] ?? 'Kept',
            ],
            title: `Creates a ${systemName(system)} machine, ${gb(memory)}, on ${on.name}`,
        },
        {
            items:
                programs.length > 0
                    ? programs.map(([name, version]) => `${name} ${version}`)
                    : ['Nothing: a clean system'],
            title: `Installs ${plural(programs.length, 'program')}`,
        },
        {
            items: [
                ...settings.map((one) => `${one.name}: ${one.want}`),
                ...(programs.length > 0 ? ['Each program at its declared version'] : []),
            ],
            title: `${plural(settings.length + programs.length, 'check')} start`,
        },
    ];
}

// value: the name a Machinefile's file is said by: without the Library's own scope.
export const fileName = (file: string): string => file.replace(/^@spwn\//u, '');

// value: the job a Machinefile is spawned by on the command line: its file, without the scope and the extension.
export const jobOf = (file: string): string => fileName(file).replace(/\.yaml$/u, '');

// invariant: the YAML of a Machinefile names each setting on its own line, so that a check can name the line that
// declares it; none when the source serves what it declares not.
export function yamlOf(
    entry: LibraryEntry,
    kind: Kind,
    source: Fleet['source'],
): string | undefined {
    const [icon, tags, system, memory, disk, programs, folders] = [
        servedOf(entry.icon),
        servedOf(entry.tags),
        servedOf(entry.system),
        servedOf(entry.memory),
        servedOf(entry.disk),
        servedOf(entry.programs),
        servedOf(entry.folders),
    ];
    const declared = declaredOf(entry, kind, source);
    if (
        icon === undefined ||
        tags === undefined ||
        system === undefined ||
        memory === undefined ||
        disk === undefined ||
        programs === undefined ||
        folders === undefined ||
        declared === undefined
    ) {
        return undefined;
    }
    return [
        'machinefile:',
        `  title: ${entry.name}`,
        `  icon: ${icon}`,
        `  tags: [${tags.join(', ')}]`,
        "extends: '@spwn/base'",
        ...(kind === 'device'
            ? []
            : [
                  `image: ${imageOf(system)}`,
                  `memory: ${String(memory)}GB`,
                  `disk: ${String(disk)}GB`,
              ]),
        'programs:',
        ...(programs.length > 0
            ? programs.map(
                  ([name, version]) => `  ${name.toLowerCase().replaceAll(' ', '-')}: ${version}`,
              )
            : ['  {}']),
        ...(folders.length > 0 ? [`folders: [${folders.join(', ')}]`] : []),
        'checks:',
        ...declared
            .filter((one) => one.area !== 'Programs')
            .map(
                (one) =>
                    `  ${one.id}: { run: "${one.check}", expect: "${one.want}"${one.where === undefined ? '' : `, resolution: "${one.where}"`} }`,
            ),
    ].join('\n');
}
