import refusals from '../../../../outbound/engine/fleet/refusals.generated.json' with { type: 'json' };

// value: the computers whose list of software came.
export const listed = new Set<string>();

// value: what an engine refuses: a plan whose list has not come, or an installation that stops.
export function refusalOf(fault: string, call: string, id: string): string | undefined {
    if (fault.endsWith('coming') && call === 'machinefile.plan' && !listed.has(id)) {
        return refusals.listDownloading;
    }
    return fault.endsWith('stopped') && call === 'machinefile.apply'
        ? refusals.interrupted
        : undefined;
}
