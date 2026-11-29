# findings

What needs the owner: ranked, counted per scope, and cleared only from this Mac.

## Contract

- Owns: the one list of what needs the owner, from every check of every part; its ranking; its count per machine, per space and for the whole; the clearing of a finding.
- Imports: `core/kernel`, for `call`, and `device` through its contract.
- Imported by: `engine`, which hands it the checks; a face reads it through `findings.list`.
- For an extension: nothing new; a check it gives through the API answers findings, and they are ranked here.

A device never clears a finding about itself. A finding about a device lives in the book of `device`, it survives a clean reconnection of that device, and `findings.clear` is a local call: asked from afar, it is refused.

A required permission that is missing is a finding, given by the check of `permissions`.
