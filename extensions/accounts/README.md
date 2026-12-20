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

## What can a provider reveal?

`spwn accounts list --on dev` asks each provider on the selected machine.
For example, the [GitHub entry](store/sign-in/gh.yaml) uses `gh`. An
unrecognized failure is unreadable. A successful account read can still omit
the name if it fails the shape checks. An email address can reveal its
first letter and domain.

Sign-in is different. The provider's successful output can appear as the
sign-in code. Treat it as private, check the provider's instructions and
list the accounts again to confirm the result. A provider waiting for input
may never return a code through this call.

## What should a test check?

[Call specs](specs/accounts/calls/) exercise how the provider answers, including a
missing provider and an existing session. [Output specs](specs/accounts/secrets/)
use synthetic data to check what reaches the reader. A sign-out asks for consent.
