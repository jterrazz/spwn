import type { Check } from '../../../../../plugin/manifest.ts';
import { oneOf, same } from './reading.ts';
import type { Reading } from './reading.ts';

const yesNo = { accepts: oneOf('on', 'off'), meets: same };
export const sleep: Reading = {
    ...yesNo,
    asks: [['pmset', '-g', 'custom']],
    value: ([answer]) => {
        if (answer?.exit !== 0) {
            return;
        }
        const sections = answer.output.split(/^(?:AC|Battery|UPS) Power:[ \t]*\r?$/mu).slice(1);
        const times = sections.map(
            (section) => /^[ \t]*sleep[ \t]+(?<time>\d+)[ \t]*\r?$/mu.exec(section)?.groups?.time,
        );
        if (times.length === 0 || times.includes(undefined)) {
            return;
        }
        return times.every((time) => time === '0') ? 'on' : 'off';
    },
};

export const restart: Reading = {
    ...yesNo,
    asks: [['systemsetup', '-getrestartpowerfailure']],
    value: ([answer]) =>
        answer?.exit === 0
            ? /^Restart After Power Failure:\s*(?<state>On|Off)$/iu
                  .exec(answer.output.trim())
                  ?.groups?.state?.toLowerCase()
            : undefined,
};

export const encryption: Reading = {
    ...yesNo,
    asks: [['fdesetup', 'status']],
    value: ([answer]) =>
        answer?.exit === 0
            ? /^FileVault is (?<state>On|Off)\.?$/u
                  .exec(answer.output.trim())
                  ?.groups?.state?.toLowerCase()
            : undefined,
};

export const disk = 'disk-encrypted';

const checks: readonly Check[] = [
    {
        name: disk,
        summary: 'FileVault on the host backing this machine.',
        fix: 'Enable FileVault on the host in System Settings, Privacy & Security, then check again.',
    },
    {
        name: 'never-sleeps',
        summary: 'Sleep is disabled for every power source.',
        fix: 'Check Sleep in System Settings under Energy or Battery for every power source.',
    },
    {
        name: 'restart-after-power-cut',
        summary: 'The Mac restarts after a power failure.',
        fix: 'Check Start up automatically after a power failure under Energy in System Settings.',
    },
];

export const manual: ReadonlyMap<string, Check> = new Map(
    checks.map((given) => [given.name, given]),
);
