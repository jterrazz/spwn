// usage: bun measure/load.ts <socket> <calls a second> <seconds>   asks engine.status on a connection of its own, at a steady pace
const [at = '', pace = '100', seconds = '30'] = process.argv.slice(2);
const line = '{"call":"engine.status","input":{}}\n';
let answered = 0;
let failed = 0;
let asked = 0;

async function ask(): Promise<void> {
    asked += 1;
    return await new Promise((resolve) => {
        let read = '';
        void Bun.connect({
            socket: {
                close(): void {
                    if (read.includes('"answer"')) {
                        answered += 1;
                    } else {
                        failed += 1;
                    }
                    resolve();
                },
                data(socket, part): void {
                    read += part.toString();
                    if (read.includes('\n')) {
                        socket.end();
                    }
                },
                open(socket): void {
                    socket.write(line);
                },
            },
            unix: at,
        }).catch(() => {
            failed += 1;
            resolve();
        });
    });
}

const pending: Promise<void>[] = [];
const every = 1000 / Number(pace);
const from = performance.now();
const total = Number(pace) * Number(seconds);
for (let sent = 0; sent < total; sent += 1) {
    const due = from + sent * every;
    const wait = due - performance.now();
    if (wait > 0) {
        await Bun.sleep(wait);
    }
    pending.push(ask());
}
await Promise.all(pending);
console.log(
    `asked=${asked} answered=${answered} failed=${failed} seconds=${((performance.now() - from) / 1000).toFixed(1)}`,
);
