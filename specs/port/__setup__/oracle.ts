// value: the oracle's module from the root, where the Go of a zone stands at the zone's own path.
export const oracle = '__legacy__/go';

// value: the one place a proof of the port names where a file of the Go oracle stands.
export function oracleFile(pathInTheRework: string): string {
    return `${oracle}/${pathInTheRework}`;
}

// value: the brick of a Go test: the folder just under the zone that holds it in the oracle's module, or the zone when it
// holds it directly.
export function brickOf(zone: string, path: string): string {
    const [first = '', ...rest] = path.slice(oracle.length + zone.length + 2).split('/');
    return rest.length === 0 ? zone : `${zone}/${first}`;
}
