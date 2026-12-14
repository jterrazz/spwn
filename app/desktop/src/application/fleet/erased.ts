import { resolveLevel } from './levels.ts';
import { servedOf } from './read.ts';
import { elapsed, gb, hm, plural } from './said.ts';
import type { Backup, Consequence, Said, View } from './viewed.ts';
import { drawn, extrasOf, machinefileName, placed, plain, running } from './viewed.ts';

const keptFor = (backup: Backup): string => {
    const days = servedOf(backup.days);
    return days === undefined ? '' : ` kept ${plural(days, 'day')}`;
};

// value: what a delete erases: who uses the machine, its disk, and its last backup with the verb that makes one first.
function erasing(view: View, id: string): readonly Consequence[] {
    const { machine } = placed(view, id);
    const [disk, user, backup] = [
        servedOf(machine?.disk),
        servedOf(machine?.user),
        view.lastBackup?.[id],
    ];
    return [
        ...(user === undefined ? [] : [{ text: `Used by ${user}` }]),
        {
            text: disk === undefined ? 'Its disk is erased' : `Its ${gb(disk)} disk is erased`,
            tone: 'bad',
        },
        ...(backup === undefined
            ? []
            : [
                  {
                      call: { inputs: { name: id }, name: 'machines.backup' },
                      text: `Last backup ${hm(backup.at)}${keptFor(backup)}`,
                      verb: 'Back up first…',
                  },
              ]),
    ];
}

// value: a delete, which stops the operation running on the machine first when one runs.
export function deleted(view: View, id: string): Said {
    const operation = running(view, id);
    const word = operation?.label.split(' ')[0] ?? '';
    const lead = operation === undefined ? '' : `${word} is running; deleting stops it. `;
    const body =
        operation === undefined
            ? ''
            : `${word} is running (${elapsed(view.now - operation.started)} in); deleting stops it. `;
    const verb = operation === undefined ? 'Delete' : 'Stop and delete';
    return plain(
        id,
        { body: `${body}This cannot be undone.`, title: `${verb} ${id}?`, verb },
        {
            consequences: erasing(view, id),
            danger: true,
            sentence: `${lead}This cannot be undone.`,
            typed: id,
            ...drawn(view, id, 'deleted'),
        },
    );
}

export function rebuilt(view: View, id: string): Said {
    const from = machinefileName(view, id);
    const extras = extrasOf(view, id);
    return plain(
        id,
        {
            body: `Its disk is erased and made again from ${from}.`,
            title: `Rebuild ${id}?`,
            verb: 'Rebuild',
        },
        {
            consequences: [
                { text: 'Kept: its name, its address and its extension values', tone: 'ok' },
                {
                    text: `Reset: everything on its disk${extras.length > 0 ? `, including ${extras.join(', ')} installed by hand` : ''}`,
                    tone: 'bad',
                },
            ],
            danger: true,
            sentence: `Made again from ${from}.`,
            typed: id,
            ...drawn(view, id, 'rebuilt'),
        },
    );
}

// value: what forgetting a device leaves: each machine that runs there with the way to clear it, each extension set
// value: there, and its backups.
function leaving(view: View, id: string): readonly Consequence[] {
    const machines = servedOf(placed(view, id).device?.machines) ?? [];
    const extensions = view.extensions ?? [];
    const set = extensions.filter((one) => servedOf(one.levels)?.devices[id] !== undefined);
    const backups = servedOf(extensions.find((one) => one.id === 'backups')?.levels);
    const kept =
        backups !== undefined &&
        resolveLevel(backups, { device: id, id, isDevice: true }, false) !== undefined;
    const inherit = `${plural(machines.length, 'machine')} inherit${machines.length === 1 ? 's' : ''} it`;
    return [
        ...(machines.length > 0
            ? machines.map((one) => ({
                  route: `machine/${one.id}/overview`,
                  text: `${one.id} runs here`,
                  tone: 'warn' as const,
                  verb: 'Move or delete it',
              }))
            : [{ text: 'No machine runs here', tone: 'ok' as const }]),
        ...set.map((one) => ({
            text: `${one.name} is set here; ${inherit}`,
            tone: machines.length > 0 ? ('warn' as const) : ('ok' as const),
        })),
        ...(view.extensions === undefined
            ? []
            : [
                  {
                      text: kept ? 'Its backups stay where they are' : 'No backups kept on it',
                      tone: 'ok' as const,
                  },
              ]),
    ];
}

// value: an unlink, blocked while machines run on the device.
export function unlinked(view: View, id: string): Said {
    const { device } = placed(view, id);
    return plain(
        id,
        {
            body: 'Spwn forgets this device. The computer itself is not erased.',
            title: `Unlink ${device?.name ?? id}?`,
            verb: 'Unlink',
        },
        {
            blocked: (servedOf(device?.machines) ?? []).length > 0,
            consequences: leaving(view, id),
            danger: true,
            typed: id,
        },
    );
}
