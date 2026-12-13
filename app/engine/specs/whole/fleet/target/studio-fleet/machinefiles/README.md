# machinefiles

One file per role or machine: a role is a use case, a machine is a Mac or a VM of his that extends one, and its tags tell them apart (`role`, `machine`). `base` holds the values every machine gets; a key a file does not hold comes from the files it extends, merged by name.
