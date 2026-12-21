import type { Answer, Fleet } from '../../../../application/fleet/gateway.ts';
import type { Call, Device, Leftover } from '../../../../application/fleet/model.ts';
import { servedOf } from '../../../../application/fleet/read.ts';
import type { Follow, Read, Served } from '../../../../application/fleet/read.ts';
import { once } from '../watched.ts';
import type { Link } from '../watched.ts';
import { shownOf } from './listed.ts';
import { placedOf } from './placed.ts';
import type { Known } from './placed.ts';

// invariant: the inventory uses the same watch and machine details as the fleet. Unknown identities have no removal action.
export function remembered(
    follow: Follow<readonly Device[]>,
    known: Known,
): Pick<Fleet, 'devices' | 'leftovers'> {
    type Inventory = Read<Served<readonly Leftover[]>>;
    const listeners = new Set<(read: Inventory) => void>();
    let latest: Inventory = { kind: 'waiting' };
    return {
        devices: (heard) =>
            follow((read) => {
                if (read.kind === 'read') {
                    known.devices = read.value;
                    const value = read.value.flatMap((device) =>
                        device.local
                            ? (servedOf(device.machines) ?? []).flatMap((machine) => {
                                  if (machine.life !== 'temporary' || machine.power !== 'stopped') {
                                      return [];
                                  }
                                  const disk = machine.leftover;
                                  return [
                                      {
                                          device: device.id,
                                          machine: machine.id,
                                          size: disk?.disk ?? machine.disk,
                                          ...(!read.kept && disk ? { review: disk } : {}),
                                      },
                                  ];
                              })
                            : [],
                    );
                    latest = { ...read, value };
                } else if (read.kind === 'unread') {
                    latest = read;
                }
                for (const tell of listeners) {
                    tell(latest);
                }
                heard(read);
            }),
        leftovers: (heard) => {
            listeners.add(heard);
            heard(latest);
            return () => {
                listeners.delete(heard);
            };
        },
    };
}

export async function objection(
    link: Link,
    known: Known,
    call: Call,
    { answer, target }: { readonly answer: Answer; readonly target: string },
): Promise<string | undefined> {
    if (call.reviewedDisk) {
        const id = target;
        if (
            call.name !== 'machines.delete' ||
            answer.kind !== 'typed' ||
            answer.name !== id ||
            placedOf(known, id)?.machine !== id
        ) {
            return 'Review this local disk and type the machine ID.';
        }
        const disk = shownOf(
            await once(link.transport, 'machines.show', { name: id }, {}),
            id,
        )?.leftover;
        const expected = call.reviewedDisk;
        if (
            !disk ||
            disk.origin !== expected.origin ||
            disk.creation !== expected.creation ||
            disk.disk !== expected.disk
        ) {
            return 'This disk changed or could not be verified. Review it again in Machines.';
        }
    }

    return undefined;
}
