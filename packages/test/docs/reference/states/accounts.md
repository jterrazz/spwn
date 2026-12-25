# accounts

The accounts a system knows, the user a run is, and that user's home.

It starts as `{"home":"","uid":0,"users":[]}`.

No program declares it.

Cases that start from it: `programs/id/cases/user-seeded-on-darwin.spec.yaml`, `programs/launchctl/cases/bootout-in-an-ssh-session-on-darwin.spec.yaml`, `programs/launchctl/cases/bootout-of-another-user-on-darwin.spec.yaml`, `programs/launchctl/cases/bootout-of-none-in-the-user-domain-on-darwin.spec.yaml`.
