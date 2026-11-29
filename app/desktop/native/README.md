# native

The process the system runs for the desktop app: it holds the window and the link to the engine, and starts nothing.

It is the build named Spwn Next, `com.jterrazz.spwn.next`: a window, and a relay between its page and the socket of the engine the Mac already runs. It starts no engine, installs and updates nothing, shows no menu bar, and the one file it writes is its own log, under the folder the system gives this application. `src/footprint_test.rs` holds it to that.

| File                  | Is                                                                                                  |
| --------------------- | --------------------------------------------------------------------------------------------------- |
| `src/main.rs`         | the entry: the window, the commands of the relay, the supervisor of the link                        |
| `src/relay.rs`        | one exchange per request of the page, checked as the engine checks it, its secrets never logged     |
| `src/engine.rs`       | the link: a hello to the engine, said again when its socket changes, and never an engine started    |
| `src/socket_watch.rs` | the folder of the socket watched, so an engine that replaces another is heard at once               |
| `src/link_log.rs`     | the log of the link, the one file the process writes                                                |
| `src/window.rs`       | the window shown once its page has drawn, or after a cap                                            |
| `build.rs`            | the calls let through and the place of the socket, read from the adapter of the engine in `../src/` |
| `tauri.conf.json`     | the name, the identifier and the window of the application                                          |

Still an outline, this page alone: the engine started and ended with the application, the update, the menu bar of macOS in Swift under `macos/menubar/`, and what signs the application. The Linux side is an outline of an outline: nothing ships a Linux desktop, and the menu bar is of macOS alone.
