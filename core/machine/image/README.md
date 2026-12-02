# image

The images a virtual machine is born from, fetched or built from a base by digest, kept and removed.

An image is a guest of the engine's own hypervisor, named as the image, which a machine is made from, and known as the engine's only by its record in the kept store `machine.images`. An image fetched from a third party is fetched by the digest this build pins, never by a tag; an image built here starts from the base its Machinefile's `vm.image.from` names, by its digest too. A delete is confirmed by the image's name alone (`--confirm <name>`).

```sh
.artifacts/go/spwn images list                        # every image this build knows or built: here, older or absent
.artifacts/go/spwn images update macos                # fetched by its digest, unless held at it already
.artifacts/go/spwn images build machines/dev.yaml     # the image dev, from the base that file pins, its image phase baked in
.artifacts/go/spwn images build @studio/development-linux  # the image development-linux, from a file of the Library
.artifacts/go/spwn images build                       # again, each image built here whose guest is gone or whose file changed
.artifacts/go/spwn images delete macos --confirm macos
```

## Read it in five minutes

1. `contract/images.go`, `errors.go`: five calls and their refusals; `images.delete` names the image it loses.
2. `internal/domain/image.go`: `Fetched`, the images this build knows, each pinned by digest and saying whether a machine made from it is locked down before it reaches the network; an image as this Mac holds it; the recipe of an image built from a Machinefile, named after the file, and the digest of that file.
3. `internal/application/images.go`: one use case per call. An update fetches only what is absent or held at another digest; a build reads every file named before it builds any.
4. `internal/application/gateway/store.go`: what the brick needs from outside.
5. `internal/infrastructure/own/`: the images the engine fetches and builds through `core/machine/hypervisor`: the record written before the guest is fetched and its time once it is, a fetch that fails taking both back, a guest made by hand under the name never deleted for it; a build in a guest of its own, `build-<image>`; `Released`, every call refused while the released Spwn keeps the images of this Mac.
6. `composition.go`: `Own` where the section `machines` says `tart`, `Released` everywhere else; `KeyOf`, the key `vm` of a Machinefile, handed the key that installs plugins; `Locks`, what `core/machine/machine` reads of an image, a built one by its record.
7. `specs/`: every call over the fake hypervisor, which records each thing it is asked, and the released refusals.

## Owns

- The images this build knows, their sources pinned by digest, and the record that says the engine fetched or built one, the store `machine.images`.
- The calls `images.list`, `images.show`, `images.update`, `images.build`, `images.delete`, and every error code that starts with `image.`.
- Whether a machine made from an image is locked down before it reaches the network. One made from an image built here is held to exactly what one made from a base of its system is: from a macOS base, the lockdown at each start, before the network; from a Linux base, a start behind the Mac, its base's own login locked by the build. A built image whose record says no system yet, its build not ended, is refused, `image.build-failed`, and nothing starts.
- The key `vm` of a Machinefile, the words the released Spwn gives it: `vm.image.from`, the base an image starts from, `<repository>@sha256:<digest>`, and `vm.image.bake`, the plugins baked into the image, by their Library names. A document under `vm` that says another word is refused whole; `vm.resources`, `vm.lifetime` and `vm.network`, which the released Spwn read, are refused each with what says it now, `machines create --cpus --memory --disk`, `--ephemeral` and `--network`, since a machine's size, lifetime and network are given when it is made. The key is planned in the image phase alone, which a build carries out on its build guest and an apply never reaches; what it bakes is installed by the key `plugins`, which `__legacy__/go/core/core.go` hands it (`KeyOf`), through that key's own path: the install record of each plugin written for the build guest before its manager runs and read again after, the digest of its app, and the refusal of a plugin whose app changed since. There is no default base: a file that names none makes no image, `image.no-recipe`, and a base named by a tag is `image.unpinned`, refused by the hypervisor's own rule before `tart` runs.
- A build, `images build <machinefile>...`: each file named by a Library name (`@studio/development-linux`, or a bare name of the owner's) or by a path of the project (`machines/dev.yaml`, `./dev`), read through `core/machine/machinefile`, its chain resolved, every one before anything runs; the image named after the file without its source and its extension, never one of the images this build fetches. In order: the build guest `build-<image>` written down as Spwn's by the record of `core/machine/machine`, then fetched from the base by its digest, booted behind the Mac and never onto the network, its image phase carried out by the Machinefile's own apply, so its admin steps go through the port of root of a guest Spwn made, `sudo -n`, as any machine's do; the login its base gave its user `admin` locked as its system asks, by `core/machine/machine` through the same port (`Fleet.Seal`), so no image keeps a login Spwn did not lock; stopped; the image held before deleted once stopped, the record of the new one written with no time, the image made from the build guest, the build guest deleted, then its record, and only then the image given its time. Bare, `images build` builds again each image built here whose guest is gone or whose file changed, the digest of the file as its chain resolves it. Nothing asks.
- A build that fails, `image.build-failed`: it leaves no image of its making, no build guest and no record of either; a guest is deleted before its record, so a build guest that could not be deleted keeps its record and stays a machine `machines delete` reaches. A guest made by hand under the image's name or the build guest's is never deleted nor marked for it.

## Never

- An image fetched by a tag, or a guest of the hypervisor with no record deleted or fetched over.
- A machine: `core/machine/machine` is made from an image, and never needed by this brick.
- Asking for the confirmation: `core/kernel/command` does, from the declaration's `Names`.

## What is a seed here

- The install records of what an image bakes are the build guest's, by its name: a machine made from the image holds what was baked, and its own first apply of the key `plugins` records it as held, never as added. The released Spwn's `run.image`, a script of the image phase, is no word here.
- The build guest is reached by the hypervisor's own `exec`, which a base of a registry answers only with its guest agent; the image key, the first login and the guest's own program of the released Spwn's recipe are not put in it. A base's own account `admin` stays in the image: on Linux its password locked by the build, on macOS its password kept until the lockdown of each machine made from the image takes it, which no key of this Mac can do yet (`machine.unlocked`, S4-04b).
- The store's items under `store/images/` describe images and say no pin, and which of them and a Machinefile owns the source of an image built is still open.
- Where the configuration says `released`, the default, every call is refused, `image.released`: the images of this Mac are still the released Spwn's, so no `tart` runs on a Mac before the swap.
- The fake hypervisor proves the calls; the real fetch and build, tens of gigabytes, are cases of the test account of the new engine.
