import { listen } from 'bun';

// value: one listener of a case: it takes its address and its port, answers HTTP with one status when it is given one
// and holds what it takes unanswered otherwise, says `ready` once it listens, and ends with its input, so with the run that started it.
const [hostname = '', port = '', status = ''] = process.argv.slice(2);

const listener = listen({
    hostname,
    port: Number(port),
    socket: {
        data(socket) {
            if (status !== '') {
                socket.end(
                    `HTTP/1.1 ${status} Said\r\nContent-Length: 0\r\nConnection: close\r\n\r\n`,
                );
            }
        },
    },
});
process.stdout.write('ready\n');
await Bun.stdin.text();
listener.stop(true);
