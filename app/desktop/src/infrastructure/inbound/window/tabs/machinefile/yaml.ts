import type { Check, LibraryEntry } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';

const key = (name: string): string => name.toLowerCase().replaceAll(' ', '-');

// value: the Machinefile a machine follows written as its file, with the checks of this machine (demo v9,
// value: p-library.js `yamlLines`); none while a field it writes is not served.
export function yamlOf(
    entry: LibraryEntry,
    checks: readonly Check[],
): readonly string[] | undefined {
    const [icon, tags, system, memory, disk, programs, folders] = [
        servedOf(entry.icon),
        servedOf(entry.tags),
        servedOf(entry.system),
        servedOf(entry.memory),
        servedOf(entry.disk),
        servedOf(entry.programs),
        servedOf(entry.folders),
    ];
    if (
        icon === undefined ||
        tags === undefined ||
        system === undefined ||
        memory === undefined ||
        disk === undefined ||
        programs === undefined ||
        folders === undefined
    ) {
        return undefined;
    }
    const device = entry.id === 'host';
    return [
        'machinefile:',
        `  title: ${entry.name}`,
        `  icon: ${icon}`,
        `  tags: [${tags.join(', ')}]`,
        "extends: '@spwn/base'",
        ...(device
            ? []
            : [
                  `image: ${system === 'macos' ? 'macos-tahoe-base' : 'ubuntu-24.04'}`,
                  `memory: ${String(memory)}GB`,
                  `disk: ${String(disk)}GB`,
              ]),
        'programs:',
        ...(programs.length > 0
            ? programs.map(([name, version]) => `  ${key(name)}: ${version}`)
            : ['  {}']),
        ...(folders.length > 0 ? [`folders: [${folders.join(', ')}]`] : []),
        'checks:',
        ...checks
            .filter((one) => one.area !== 'Programs')
            .map((one) => {
                const where = 'where' in one.fix ? `, resolution: "${one.fix.where}"` : '';
                return `  ${one.id}: { run: "${one.check}", expect: "${one.want}"${where} }`;
            }),
    ];
}

// value: the file and the line that declare a setting ("macdev.yaml:12"), none while the file is not served.
export function declaredAt(
    entry: LibraryEntry | undefined,
    lines: readonly string[] | undefined,
    check: Check,
): string | undefined {
    const file = entry === undefined ? undefined : servedOf(entry.file);
    if (file === undefined || lines === undefined) {
        return undefined;
    }
    const wanted = check.area === 'Programs' ? `  ${key(check.name)}:` : `  ${check.id}:`;
    const line = lines.findIndex((one) => one.startsWith(wanted));
    return `${file.replace(/^@spwn\//u, '')}:${String(line + 1)}`;
}
