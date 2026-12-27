# accounts

Sign a machine in to the services its tools need.

## Owns

- The [provider contract](contract/provider.ts) and [sign-in calls](contract/signins.ts).
- [Reading a provider](internal/domain/signin.ts), starting a sign-in and signing out
  through [the machine](internal/application/signins.ts).
- The `signins` key of a Machinefile.

## Never

- Treats a sign-in request, or an exit alone, as proof that someone is signed in.
- Shows, keeps or logs what a sign-in program prints. A person sees the code
  and the page its entry names, while it waits, and nothing else.
- Offers a paired Mac the sign-in or sign-out calls.

## Who performs a sign-in?

[Providers](extension.ts) are data. The extension registers each shipped
file by name. Adding a file alone does not register it.
It reaches tools only through the machine handle and has no credential store
or macOS permission grant of its own. A provider can still keep a session on
the target. The [`signins` key](internal/application/signins.ts) returns steps
for the core to plan and run. It does not apply its own plan.

## What proves that a machine is signed in?

- A name under `signins` in a Machinefile is a wish. It proves nothing.
- A secret that a file refers to, or that a job was granted, belongs to
  another part of Spwn. This extension neither reads nor checks it.
- `signed-in` in `spwn accounts list` is the one proof here. The provider's own
  program answered on that machine, at that moment. A sign-in asks it once its
  program has ended, and says you are signed in only on that answer.
- `signed-in` in an entry names what the program prints then: the account, or
  words of its own. An entry that gives an exit alone is refused.

## What can a provider reveal?

`spwn accounts list --on dev` asks each provider on the selected machine.
For example, the [GitHub entry](store/sign-in/gh.yaml) uses `gh`. An
unrecognized failure is unreadable. The [check](internal/application/signins.ts)
can report an expired sign-in separately.

To spare the network, it asks a
provider once in every [four hours of the day](internal/application/asked.ts),
then after a sign-in or a sign-out, or while the answer is expired. `spwn accounts list` asks again when the last answer is over two seconds
old. A window left open asks once a day, and after each sign-in or sign-out
made through Spwn. A sign-in that ends elsewhere is therefore a need
within four hours, while the provider can be reached. With no network, the last
answer stays, an expired one included, and the provider is asked again after 5,
10, 20 and 40 minutes, then each hour.

A successful account read can still omit
the name if it fails the shape checks. An email address can reveal its
first letter and domain. For an expired GitHub sign-in on `dev`,
run `spwn accounts sign-in gh --on dev`.

For npm, exit 1 alone leaves the state `unread`. The provider checks
both output streams on failure. `ENEEDAUTH` means `signed-out` and
`E401` means `expired`. The reply omits the diagnostic text.

## What do you see while you sign in?

`spwn accounts sign-in gh --on dev` shows the code and the page to use it at
while `gh` still waits, and the window opens a sheet with both. Use the code,
and the sign-in ends by itself.

The [entry](store/sign-in/gh.yaml) says under `asks` what may be shown: the
words before the code and its shape, the pages it may send you to, and how
many seconds you have. Everything else the program prints is dropped.

- A page the entry does not name is never shown, and ends the sign-in.
- A program that asks in words the entry does not know ends as
  `accounts.words-unknown`: run its command in a terminal of the machine.
- `uncopied` names the flag that keeps the code out of the machine's clipboard.
  It is given only to a program whose own help lists it.
- A code nobody used in time ends it too. Ask for a new one.
- Cancel in the window ends the program on the machine, and Spwn asks the
  machine whether it is over. If the machine does not confirm it, you are told:
  do not use the code, and restart the machine. If you used the code just before
  you cancelled, you read that the machine is signed in.
- Control-C, or closing the terminal that shows the code, ends it the same way.
- Closing the sheet in the window lets it go on until the code is used or over:
  its Cancel stays there.
- The program ends when Spwn does, even killed, and with its code at the latest.
- You can stop, restart or delete the machine while it waits. The sign-in ends
  with it.

## Which service asks its questions at a terminal?

An entry with `terminal: true` waits for a person, so its program never runs
inside the call. [Claude](store/sign-in/claude.yaml) is the one shipped.
At a terminal, `spwn accounts sign-in claude --on dev` checks the status,
then opens the declared words on `dev` and hands you the session. What you
type goes to the service alone. The journal says that the sign-in was asked
for, never that it opened or succeeded. Read the account again to know.

- With nobody at the terminal, under `--json` or from an apply, it is refused.
  The command line adds `--attended` itself. Leave it out.
- It is offered on machines Spwn runs, never on This Mac.
- A machine that is off, holds no Claude or is already signed in opens nothing.
- `spwn accounts list` says `terminal: true` on its row only when it is signed out or expired.
- When `ssh` ends without reaching the machine, the last line says so.

GitHub and npm sign in through the call above. A plugin's check can name an entry under
[`sign-in`](../../../core/plugin/check.ts), so its row serves the entry's key.

## What should a test check?

[Call specs](specs/accounts/calls/) exercise how the provider answers, including a
missing provider and an existing session. [Terminal specs](specs/accounts/terminal/)
prove who may open one and what is never run. [Output specs](specs/accounts/secrets/)
use synthetic data to check what reaches the reader. Signing out can
end the provider session on the target. For `spwn accounts sign-out gh --on dev`,
check the service and machine before adding bare `--yes`.
