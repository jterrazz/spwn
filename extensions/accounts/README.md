# accounts

Sign a machine in to the services its tools need.

## Owns

- The [provider contract](contract/provider.ts) and [sign-in calls](contract/signins.ts).
- [Reading a provider](internal/domain/signin.ts), starting a sign-in and signing out
  through [the machine](internal/application/signins.ts).
- The `signins` key of a Machinefile.

## Never

- Treats a sign-in request as proof that the provider has signed the user in.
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
  program answered on that machine, at that moment. A sign-in step that ended
  well is not that proof, so list the accounts again after it.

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

Sign-in is different. The provider's successful output can appear as the
sign-in code. Treat it as private, check the provider's instructions and
list the accounts again to confirm the result. A provider waiting for input
may never return a code through this call.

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

GitHub and npm keep the call above. A plugin's check can name an entry under
[`sign-in`](../../core/plugin/check.ts), so its row serves the entry's key.

## What should a test check?

[Call specs](specs/accounts/calls/) exercise how the provider answers, including a
missing provider and an existing session. [Terminal specs](specs/accounts/terminal/)
prove who may open one and what is never run. [Output specs](specs/accounts/secrets/)
use synthetic data to check what reaches the reader. Signing out can
end the provider session on the target. For `spwn accounts sign-out gh --on dev`,
check the service and machine before adding bare `--yes`.
