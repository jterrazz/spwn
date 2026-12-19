# call

A call declared once, with its name, its summary, its example, its inputs and the ways it fails.

A call marked `confirm` can require a plain yes for selected values of a single required argument. `yesFor` lists those values for the engine, help and generated skill. The engine compares the decoded argument before the handler runs. A name, typed word or erasing switch cannot share this condition.

A call fails by a mode its declaration lists; anything else it throws is told as `call.undeclared-failure`, except a panic, which the engine answers as `command.call-broke`. A panic is what no code threw on purpose: a value that is no error, JavaScript's own error for a slip of the code (a `TypeError`, a `RangeError`, ...), a Node error whose `code` opens with `ERR_` (an argument slip, whose words echo the value handed) and a failed assertion, outside any declared failure's chain; it crosses with no words but the call's name. An error the platform throws on I/O is no panic: one that carries another string `code` (a system call's `ENOENT`, Bun's fetch's `ConnectionRefused`) or a `DOMException` (an abort). A brick that does I/O declares the modes its I/O fails by and wraps the platform's error as their cause.
