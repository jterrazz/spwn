# image

The images a virtual machine is born from, fetched by digest, kept and removed.

An image is a guest of the engine's own hypervisor, named as the image, which a machine is made from, and known as the engine's only by its record in the kept store `machine.images`. An image fetched from a third party is fetched by the digest this build pins, never by a tag, and a delete is confirmed by the image's name alone (`--confirm <name>`).

```sh
.artifacts/go/spwn images list                        # every image this build knows: here, older or absent
.artifacts/go/spwn images update macos                # fetched by its digest, unless held at it already
.artifacts/go/spwn images delete macos --confirm macos
```

## Read it in five minutes

1. `contract/images.go`, `errors.go`: four calls and their refusals; `images.delete` names the image it loses.
2. `internal/domain/image.go`: `Fetched`, the images this build knows, each pinned by digest and saying whether a machine made from it is locked down before it reaches the network; an image as this Mac holds it.
3. `internal/application/images.go`: one use case per call. An update fetches only what is absent or held at another digest.
4. `internal/application/gateway/store.go`: what the brick needs from outside.
5. `internal/infrastructure/own/`: the images the engine fetches through `core/machine/hypervisor`: the record written before the guest is fetched and its time once it is, a fetch that fails taking both back, a guest made by hand under the name never deleted for it; `Released`, every call refused while the released Spwn keeps the images of this Mac.
6. `composition.go`: `Own` where the section `machines` says `tart`, `Released` everywhere else; `Lockdown`, what `core/machine/machine` reads of an image.
7. `specs/`: every call over the fake hypervisor, and the released refusals.

## Owns

- The images this build knows, their sources pinned by digest, and the record that says the engine fetched one, the store `machine.images`.
- The calls `images.list`, `images.show`, `images.update`, `images.delete`, and every error code that starts with `image.`.
- Whether a machine made from an image is locked down before it reaches the network.

## Never

- An image fetched by a tag, or a guest of the hypervisor with no record deleted or fetched over.
- A machine: `core/machine/machine` is made from an image, and never needed by this brick.
- Asking for the confirmation: `core/kernel/command` does, from the declaration's `Names`.

## What is a seed here

- `images.build` is owed to the lot of the Machinefile, S4-08, since an image is built from the Machinefile that declares it: until then no image of Linux is built here, so the only image is the fetched macOS one; the store's items under `store/images/` describe images and say no pin, and which of the two owns the source once an image is built is still open.
- Where the configuration says `released`, the default, every call is refused, `image.released`: the images of this Mac are still the released Spwn's.
- The fake hypervisor proves the calls; the real fetch, tens of gigabytes, is a case of the test account of the new engine.
