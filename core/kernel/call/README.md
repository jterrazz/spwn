# call

A call declared once, with its name, its summary, its example, its inputs and the ways it fails.

A call fails by a mode its declaration lists; anything else it throws is told as `call.undeclared-failure`, except a panic, which the engine answers as `command.call-broke`. A panic is what no code threw on purpose: a value that is no error, or JavaScript's own error for a slip of the code (a `TypeError`, a `RangeError`, ...), outside any declared failure's chain. An error the platform throws on I/O is no panic: one that carries a string `code` (a system call's `ENOENT`, Bun's fetch's `ConnectionRefused`) or a `DOMException` (an abort). A brick that does I/O declares the modes its I/O fails by and wraps the platform's error as their cause.
