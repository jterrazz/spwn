# image

The images a virtual machine is born from, fetched or built from a base by digest, kept and removed.

An image is a guest of the engine's own hypervisor, named as the image, which a machine is made from, and known as the engine's only by its record in the kept store `machine.images`. An image fetched from a third party is fetched by the digest this build pins, never by a tag; an image built here starts from the base its Machinefile's `vm.image.from` names, by its digest too. A delete is confirmed by the image's name alone (`--confirm <name>`).

```sh
spwn images list                        # every image this build knows or built: here, older or absent
spwn images update macos                # fetched by its digest, unless held at it already
spwn images update ubuntu-24.04         # an image of the Library: built from its file, unless built from it already
spwn images build machines/dev.yaml     # the image dev, from the base that file pins, its image phase baked in
spwn images build @studio/development-linux  # the image development-linux, from a file of the Library
spwn images build                       # again, each image built here whose guest is gone or whose file changed
spwn images delete macos --confirm macos
```

## Read it in five minutes

1. `contract/images.ts`, `modes.ts`, `inputs.ts`, `documents.ts`: five calls and their refusals; `images.delete` names the image it loses.
2. `internal/domain/image.ts`: `fetched`, the images this build knows, each pinned by digest and saying whether a machine made from it is locked down before it reaches the network; an image's name and its grammar; an image as this Mac holds it; the recipe of an image built from a Machinefile, named after the file.
3. `internal/application/images.ts`: one use case per call, and the digest of a Machinefile. An update fetches only what is absent or held at another digest; a build reads every file named before it builds any.
4. `internal/application/gateway/store.ts`: what the brick needs from outside.
5. `internal/infrastructure/own/`: the images the engine fetches and builds through `core/machine/hypervisor`: the record (`record.ts`) written before the guest is fetched and its time once it is, a failed fetch taking back its provisional record, a guest made by hand under the name never deleted for it (`store.ts`); a build in a guest of its own, `build-<image>`, undone only for guests whose identity the build can still prove (`build.ts`).
6. `composition.ts`: `own`, the images of the engine's own hypervisor; `over`, the five calls over any store; `keyOf`, the key `vm` of a Machinefile, handed the key that installs plugins; `locks`, what `core/machine/machine` reads of an image, a built one by its record.
7. `specs/image/`: every call over the hypervisor on the fake technology, which records each thing it is asked.

## Owns

- The images this build knows, their sources pinned by digest, and the record that says the engine fetched or built one, the store `machine.images`.
- The calls `images.list`, `images.show`, `images.update`, `images.build`, `images.delete`, and every error code that starts with `image.`.
- The name of an image: small letters, digits, dots and dashes, a letter or a digit first, at most 63, and at most 57 for an image built here, whose build guest is `build-<image>`, each dot a dash since the guest is named as a machine is. A name outside it, asked or kept as the key of a record, is no image, and never reaches the hypervisor.
- The images of the Library (`kind: image`, the store's `store/images/` among them): each listed by `images list`, absent until built, named after the whole last word of its Library name (`@spwn/ubuntu-24.04` makes `ubuntu-24.04`) and known by the base its file pins; `images update <it>` builds it from its file, as `images build <its Library name>` does.
- Whether a machine made from an image is locked down before it reaches the network. One made from an image built here is held to exactly what one made from a base of its system is: from a macOS base, the lockdown at each start, before the network; from a Linux base, a start behind the Mac, its base's own login locked by the build. A built image whose record says no system yet, its build not ended, is refused, `image.build-failed`, and nothing starts.
- The key `vm` of a Machinefile: `vm.image.from`, the base an image starts from, `<repository>@sha256:<digest>`, and `vm.image.bake`, the plugins baked into the image, by their Library names. A document under `vm` that says another word is refused whole; `vm.resources`, `vm.lifetime` and `vm.network` are refused each with what says it now, `machines create --cpus --memory --disk`, `--ephemeral` and `--network`, since a machine's size, lifetime and network are given when it is made. The key is planned in the image phase alone, which a build carries out on its build guest and an apply never reaches; what it bakes is installed by the key `plugins` (`keyOf`), through that key's own path. There is no default base: a file that names none makes no image, `image.no-recipe`, and a base named by a tag is `image.unpinned`, refused by the hypervisor's own rule before `tart` runs.
- A build, `images build <machinefile>...`: each file named by a Library name or by a path of the project, read through `core/machine/machinefile`, its chain resolved, every one before anything runs; the image named after a file of the project without its extension, or after the whole last word of a Library name, never one of the images this build fetches. In order: the build guest `build-<image>` written down as Spwn's by the record of `core/machine/machine`, then fetched from the base by its digest, booted behind the Mac and never onto the network, its image phase carried out by the Machinefile's own apply; the login its base gave its user `admin` locked as its system asks; stopped; the image held before deleted once stopped, the record of the new one written with no time, the image made from the build guest, the build guest deleted, then its record, and only then the image given its time. Bare, `images build` builds again each image built here whose guest is gone or whose file changed, the digest of the file as its chain resolves it. Nothing asks.
- A build that fails, `image.build-failed`: the build holds separate receipts for its build guest and its final image. It uses each only while the guest still matches. Each image handoff and rollback retries an inconclusive receipt check once with cancellation detached. The check never repeats a dispatched command. If cleanup cannot be verified, the error names the guest for manual review. A build guest whose removal failed keeps its record for investigation. Ordinary machine commands hide build guests. An unfinished image record never permits a later fetch or build to replace the occupant. A failed clone may leave a guest requiring manual review. Neither a provisional record nor a guest appearing at the name proves who made it. A guest made by hand under the image's name or the build guest's is never deleted nor marked for it.

## Never

- An image fetched by a tag, or a guest of the hypervisor with no record deleted or fetched over.
- A machine: `core/machine/machine` is made from an image, and never needed by this brick.
- Asking for the confirmation: `core/kernel/command` does, from the declaration's `names`.

## What is a seed here

- The install records of what an image bakes are the build guest's, by its name: a machine made from the image holds what was baked, and its own first apply of the key `plugins` records it as held, never as added.
- The build guest is reached by the hypervisor's own `exec`, which a base of a registry answers only with its guest agent. A base's own account `admin` stays in the image: on Linux its password locked by the build, on macOS its password kept until the lockdown of each machine made from the image takes it.
- No engine composes the brick yet: the Machine composition will, beside the machines.
- The fake hypervisor proves the calls; the real fetch and build, tens of gigabytes, are cases of the test account of the new engine.
