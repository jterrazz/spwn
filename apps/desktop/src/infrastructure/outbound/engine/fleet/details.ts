import type { Pending } from '../../../../application/fleet/read.ts';
import type { Link, Told } from '../watched.ts';
import { whenAvailable } from './asked.ts';
import { shownOf, THIS_DEVICE } from './listed.ts';
import type { Listed, Shown } from './listed.ts';

type Stop = () => void;

// value: what machines.show says of each guest, asked again once its state changes.
export function detailsOf(link: Link, status: (id: string, read?: Pending) => void) {
    const details = new Map<string, { listed: Listed; stop: Stop }>();
    const shown = new Map<string, Shown>();
    function update(machines: readonly Listed[]) {
        const guests = machines.filter((one) => one.kind !== THIS_DEVICE);
        for (const [id, { listed, stop }] of details) {
            const next = guests.find((one) => one.id === id);
            if (next?.state !== listed.state || next.ephemeral !== listed.ephemeral) {
                stop();
                details.delete(id);
                shown.delete(id);
                status(id);
            }
        }
        for (const listed of guests) {
            const { id } = listed;
            if (details.has(id)) {
                continue;
            }
            const show = (told: Told) => {
                const value = shownOf(told, id);
                if (value) {
                    shown.set(id, value);
                }
                status(id);
            };
            const stop = whenAvailable(
                link,
                { call: 'machines.show', input: { name: id }, word: {} },
                show,
                {
                    report: (read) => {
                        status(id, read);
                    },
                },
            );
            details.set(id, { listed, stop });
        }
    }
    return { shown, update };
}
