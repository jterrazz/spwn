import { argv, stdout } from 'node:process';

// value: a subject that listens on the loopback's port 2222, dials itself there, says what it heard, and keeps the
// port long enough for a second cell and the guest to ask for the same one.
const heard = Promise.withResolvers<string>();
const listener = Bun.listen({
    hostname: '127.0.0.1',
    port: 2222,
    socket: {
        data: (_socket, data) => heard.resolve(data.toString()),
    },
});
const dialed = await Bun.connect({ hostname: '127.0.0.1', port: 2222, socket: { data: () => undefined } });
dialed.write(argv[2] ?? '');
stdout.write(`${await heard.promise}\n`);
await Bun.sleep(1500);
dialed.end();
listener.stop(true);
