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
- `signed-in` in `accounts list` is the one proof here. The provider's own
  program answered on that machine, at that moment. A sign-in step that ended
  well is not that proof, so list the accounts again after it.

## What can a provider reveal?

`spwn accounts list --on dev` asks each provider on the selected machine.
For example, the [GitHub entry](store/sign-in/gh.yaml) uses `gh`. An
unrecognized failure is unreadable. The [check](internal/application/signins.ts)
can report an expired sign-in separately. A successful account read can still omit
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

## What should a test check?

[Call specs](specs/accounts/calls/) exercise how the provider answers, including a
missing provider and an existing session. [Output specs](specs/accounts/secrets/)
use synthetic data to check what reaches the reader. Signing out can
end the provider session on the target. For `spwn accounts sign-out gh --on dev`,
check the service and machine before adding bare `--yes`.
