// value: an answer of `ports.list` with every field of its contract, each list that says a port is open holding some.
export const EXPOSING = {
    at: '2026-12-13T10:00:00Z',
    declared: [{ port: 3001, via: 'cloudflare-tunnel' }],
    https: true,
    listening: [{ on: ['0.0.0.0'], port: 3002, reach: 'needs-you' }],
    machine: 'm1',
    owed: [
        { port: 3003, served: 3003, to: 'public' },
        { port: 3004, served: 3004, to: 'private' },
    ],
    shares: [
        { link: 'https://m1.example.ts.net/', port: 3005, to: 'public' },
        { link: 'https://m1.example.ts.net:8443/', port: 3006, to: 'private' },
    ],
};
