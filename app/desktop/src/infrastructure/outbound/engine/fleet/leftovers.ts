import type { Answer, Fleet } from '../../../../application/fleet/gateway.ts';
import type { Call } from '../../../../application/fleet/model.ts';
import { servedOf } from '../../../../application/fleet/read.ts';
import { once } from '../deadline.ts';
import type { Link } from '../watched.ts';
import { shownOf } from './listed.ts';
import { placedOf, shownAs } from './placed.ts';
import type { Known } from './placed.ts';

// invariant: the inventory uses the same watch and machine details as the fleet. Unknown identities have no removal action.
export function leftoversOf(devices: Fleet['devices']): Fleet['leftovers'] {
    return (heard) =>
        devices((read) => {
            if (read.kind !== 'read') {
                heard(read);
                return;
            }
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

            heard({ ...read, value });
        });
}

async function verification(link: Link, id: string) {
    const told = await once(link, { call: 'machines.show', input: { name: id }, word: {} });
    return shownOf(told, id)?.leftover;
}

// value: what may be typed for a disk: the name its question showed, or the id of its machine.
const namesOf = (known: Known, { shown }: Call, id: string): readonly (string | undefined)[] => [
    id,
    shown?.name ?? shownAs(known, id),
];

export async function objection(
    link: Link,
    known: Known,
    call: Call,
    { answer, target }: { readonly answer: Answer; readonly target: string },
): Promise<string | undefined> {
    if (call.reviewedDisk) {
        const id = target;
        const local = (): boolean => placedOf(known, id)?.machine === id;
        if (
            call.name !== 'machines.delete' ||
            answer.kind !== 'typed' ||
            !namesOf(known, call, id).includes(answer.name) ||
            !local()
        ) {
            return 'Review this local disk and type the name of its machine.';
        }
        const disk = await verification(link, id);
        const expected = call.reviewedDisk;
        if (
            !disk ||
            !local() ||
            disk.origin !== expected.origin ||
            disk.creation !== expected.creation ||
            disk.disk !== expected.disk
        ) {
            return 'This disk changed or could not be verified. Review it again in Machines.';
        }
    }

    return undefined;
}
