// invariant: a guest is never this Mac: an address that is no host, or that names the loopback (`127.0.0.0/8`, `::1`,
// `localhost`), is no address of a guest, so the session is never carried to a port 22 of this Mac.
export function guest(address: string): boolean {
    const host = address.replace(/^\[(?<inner>.*)\]$/u, '$<inner>').toLowerCase();
    if (host === '' || /\s/u.test(host)) {
        return false;
    }
    return !(
        host === 'localhost' ||
        host.endsWith('.localhost') ||
        host === '::1' ||
        host === '0:0:0:0:0:0:0:1' ||
        host.startsWith('127.')
    );
}
