import type { Answer, Fleet } from '../../../../application/fleet/gateway.ts';
import type { Call } from '../../../../application/fleet/model.ts';
import { servedOf } from '../../../../application/fleet/read.ts';
import { bounded } from '../deadline.ts';
import { heardOnce } from '../watched.ts';
import type { Link, Told } from '../watched.ts';
import { shownOf } from './listed.ts';
import { placedOf } from './placed.ts';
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
    const asked = { call: 'machines.show', input: { name: id }, word: {} };
    const told = await new Promise<Told | undefined>((resolve) => {
        bounded<Told>(link.timer, (answer) => heardOnce(link.transport, asked, answer), resolve, {
            report: (read) => {
                if (read.kind === 'unread') {
                    resolve(undefined);
                }
            },
        });
    });
    return told && shownOf(told, id)?.leftover;
}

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
            answer.name !== id ||
            !local()
        ) {
            return 'Review this local disk and type the machine ID.';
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
