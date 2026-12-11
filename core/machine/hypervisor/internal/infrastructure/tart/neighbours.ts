import type { Files } from '../../../../../engine/system/contract/files.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Neighbour } from '../../domain/fresh.ts';
import type { Runs } from './run.ts';
import { hardwareOf } from './system.ts';

// value: a hardware address as six numbers, so one written with the zeros its octets lead with, as `tart` writes it,
// is the one `arp` writes without them; anything else is none.
export function octets(written: string): string {
    const parts = written.trim().toLowerCase().split(':');
    if (parts.length !== 6 || !parts.every((part) => /^[0-9a-f]{1,2}$/u.test(part))) {
        return '';
    }
    return parts.map((part) => Number.parseInt(part, 16).toString(16)).join(':');
}

// value: a time left as `arp -l` writes it, `1h2m3s`, `18m3s` or `45s`, in seconds; `expired`, `(none)` or anything
// else is none.
function seconds(written: string): number {
    const match = /^(?:(?<hours>\d+)h)?(?:(?<minutes>\d+)m)?(?:(?<rest>\d+)s)?$/u.exec(written);
    if (match === null || written === '') {
        return 0;
    }
    const { hours = '0', minutes = '0', rest = '0' } = match.groups ?? {};
    return Number(hours) * 3600 + Number(minutes) * 60 + Number(rest);
}

// invariant: the entries of a table `arp -anl` printed whose hardware address is the one given, each at its address
// with the longer of its two times left; the header, an entry still incomplete and every other address are left out.
export function neighboursOf(table: string, hardware: string): readonly Neighbour[] {
    const own = octets(hardware);
    return table
        .split('\n')
        .map((line) => line.trim().split(/\s+/u))
        .filter(([, linked = '']) => own !== '' && octets(linked) === own)
        .map(([address = '', , outgoing = '', incoming = '']) => ({
            address,
            expires: Math.max(seconds(outgoing), seconds(incoming)),
        }));
}

// invariant: a guest's neighbours are the entries of the Mac's own table on the interface given for the hardware
// address its configuration holds; a table the system's `arp` cannot read, or an address that is none, is a failure
// that says why.
export async function neighboursIn(
    context: Context,
    at: { readonly files: Files | undefined; readonly runs: Runs },
    name: string,
    onto: string,
): Promise<readonly Neighbour[]> {
    const hardware = await hardwareOf(context, at.files, name);
    if (octets(hardware) === '') {
        throw new Error(`tart get ${name}: its hardware address is no address: ${hardware}`);
    }
    const ran = await at.runs.neighbours(context, onto);
    if (ran.exit !== 0) {
        throw new Error(`arp -anl -i ${onto} exited ${String(ran.exit)}: ${ran.errors.trim()}`);
    }
    return neighboursOf(ran.output, hardware);
}

// value: how long a probe waits for its echo, in seconds, and the status `ping` ends with when none came back.
const probeFor = 2;
const unanswered = 2;

// invariant: a probe asks one echo of an address of four numbers out of an interface named by letters and digits
// alone, so no word reaches `ping` as an option, and ends within its seconds; an echo or none is no failure, a `ping`
// that ended otherwise is one that says why.
export async function probed(
    context: Context,
    runs: Runs,
    onto: string,
    address: string,
): Promise<void> {
    if (!/^[a-z][a-z0-9]*$/u.test(onto) || !/^\d{1,3}(?:\.\d{1,3}){3}$/u.test(address)) {
        throw new Error(`a probe of ${address} out of ${onto}: no address out of no interface`);
    }
    const ran = await runs.echo(context, onto, address, probeFor);
    if (ran.exit !== 0 && ran.exit !== unanswered) {
        throw new Error(`ping ${address} exited ${String(ran.exit)}: ${ran.errors.trim()}`);
    }
}

// invariant: the default interface is the one the Mac's table of routes says; a Mac with no default route has none.
// invariant: an interface is the Mac's Wi-Fi only where `networksetup -listallhardwareports` names it the device of a
// port called `Wi-Fi`; any other port, or an interface it does not list, is none.
export function wirelessIn(ports: string, onto: string): boolean {
    let port = '';
    for (const line of ports.split('\n').map((one) => one.trim())) {
        if (line.startsWith('Hardware Port: ')) {
            port = line.slice('Hardware Port: '.length).trim();
        } else if (line.startsWith('Device: ') && line.slice('Device: '.length).trim() === onto) {
            return port === 'Wi-Fi';
        }
    }
    return false;
}

// value: whether the interface given is the Mac's Wi-Fi; a list of ports the system's program cannot give is none.
export async function wirelessOnto(context: Context, runs: Runs, onto: string): Promise<boolean> {
    const ran = await runs.ports(context);
    return ran.exit === 0 && wirelessIn(ran.output, onto);
}

export async function routedOnto(context: Context, runs: Runs): Promise<string> {
    const ran = await runs.route(context);
    if (ran.exit !== 0) {
        return '';
    }
    const line = ran.output
        .split('\n')
        .map((one) => one.trim())
        .find((one) => one.startsWith('interface: '));
    return line === undefined ? '' : line.slice('interface: '.length).trim();
}
