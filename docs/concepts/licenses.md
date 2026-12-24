# Licenses

Spwn is under the [MIT license](../../LICENSE). It is built with the work of other people, and each
part keeps its own license. This page names what a release holds, and what Spwn downloads later.

The app carries the text of each of these licenses in its own bundle. To read them, choose
**About Spwn** in the menu of the app. `make licenses` writes that file and the table of the crates
from the lockfiles, and a test keeps them equal, so a version that moves turns it red.

## In the engine and the command

| Part                                                             | License                                                                                                                             | Where it is                             |
| ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| [Bun](https://github.com/oven-sh/bun/blob/bun-v1.4.5/LICENSE.md) | MIT, with parts under [LGPL-2](../_assets/lgpl-2.txt), [LGPL-2.1](../_assets/lgpl-2.1.txt) and [others](../_assets/bun-license.txt) | The runtime inside each program         |
| `ssh2 1.17.0`, with [one patch](../../specs/port/ssh-settle)     | MIT                                                                                                                                 | The link between machines               |
| `asn1 0.2.6`, `safer-buffer 2.1.2`                               | MIT                                                                                                                                 | Used by `ssh2`                          |
| `bcrypt-pbkdf 1.0.2`                                             | BSD-3-Clause                                                                                                                        | Used by `ssh2`                          |
| `tweetnacl 0.14.5`                                               | Unlicense                                                                                                                           | Used by `bcrypt-pbkdf`                  |
| go-yaml 3.0.5                                                    | [MIT and Apache-2.0](../_assets/go-yaml-license.txt)                                                                                | Its reader, written again in TypeScript |
| `libc 0.2.191`                                                   | Apache-2.0 OR MIT                                                                                                                   | The [native door](../../native/door)    |
| Rust standard library                                            | Apache-2.0 OR MIT                                                                                                                   | The native door, and the app            |

`ssh2` can also use `cpu-features`, `buildcheck` and `nan`, all MIT. They are installed with it
when you work on Spwn.

## In the window

| Part                                                         | License                                                           | Where it is          |
| ------------------------------------------------------------ | ----------------------------------------------------------------- | -------------------- |
| `react 19.3.1`, `react-dom 19.3.1`, `scheduler 0.28.0`       | MIT                                                               | The pages            |
| `@tauri-apps/api 2.13.0`                                     | Apache-2.0 OR MIT                                                 | The calls to the app |
| [Geist and Geist Mono](https://github.com/vercel/geist-font) | [OFL-1.1](../../ui/components/package/src/graphite/fonts/LICENSE) | The letters          |

## In the app around it

The app is written in Rust with [Tauri](https://tauri.app). These are the crates its build for
an Apple silicon Mac takes, with their license.

| License                             | Crates                                                                                                                                                                                                                                                                                               |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Apache-2.0 OR MIT                   | `anyhow 1.0.105`, `base64 0.21.7`, `base64 0.23.1`, `bit-set 0.11.1`, `bit-vec 0.10.2`, `bitflags 2.13.2`, `block-buffer 0.12.1`, `bs58 0.5.1`, `camino 1.2.6`, `cargo-platform 0.3.3`, `cfg-if 1.0.5`, `chrono 0.4.45`, `const-oid 0.10.3`, `cookie 0.18.3`, `core-foundation 0.10.1`               |
| Apache-2.0 OR MIT                   | `core-foundation-sys 0.8.7`, `core-graphics 0.25.0`, `core-graphics-types 0.2.0`, `cpufeatures 0.3.1`, `crc32fast 1.5.6`, `crossbeam-channel 0.5.17`, `crossbeam-utils 0.8.23`, `crypto-common 0.2.2`, `ctor 1.0.14`, `deranged 0.5.9`, `digest 0.11.3`, `dirs 7.0.0`, `dirs-sys 0.5.0`              |
| Apache-2.0 OR MIT                   | `displaydoc 0.2.7`, `dtoa 1.0.11`, `dyn-clone 1.0.20`, `embed_plist 1.2.2`, `equivalent 1.0.3`, `erased-serde 0.4.11`, `fastrand 2.5.0`, `fdeflate 0.3.7`, `flate2 1.1.11`, `foreign-types 0.5.0`, `foreign-types-macros 0.2.4`, `foreign-types-shared 0.3.1`, `form_urlencoded 1.2.3`               |
| Apache-2.0 OR MIT                   | `getrandom 0.3.4`, `getrandom 0.4.3`, `glob 0.3.4`, `hashbrown 0.12.3`, `hashbrown 0.17.2`, `heck 0.5.0`, `hex 0.4.3`, `html5ever 0.40.1`, `http 1.5.0`, `hybrid-array 0.4.15`, `iana-time-zone 0.1.65`, `ident_case 1.0.1`, `idna 1.1.0`, `idna_adapter 1.2.2`, `indexmap 1.9.3`, `indexmap 2.14.2` |
| Apache-2.0 OR MIT                   | `itoa 1.0.19`, `json-patch 5.0.0`, `jsonptr 0.8.2`, `keyboard-types 0.8.3`, `libc 0.2.191`, `lock_api 0.4.14`, `log 0.4.35`, `markup5ever 0.40.0`, `mime 0.3.18`, `muda 0.22.0`, `num-conv 0.2.2`, `num-traits 0.2.19`, `parking_lot 0.12.5`, `parking_lot_core 0.9.12`, `percent-encoding 2.3.2`    |
| Apache-2.0 OR MIT                   | `pin-project-lite 0.2.18`, `png 0.18.1`, `powerfmt 0.2.1`, `proc-macro2 1.0.107`, `quote 1.0.47`, `ref-cast 1.0.27`, `ref-cast-impl 1.0.27`, `regex 1.13.2`, `regex-automata 0.4.19`, `regex-syntax 0.8.12`, `rustc-hash 2.1.3`, `scopeguard 1.2.0`, `semver 1.0.28`, `serde 1.0.229`                |
| Apache-2.0 OR MIT                   | `serde_core 1.0.229`, `serde_derive 1.0.229`, `serde_derive_internals 0.29.1`, `serde_json 1.0.154`, `serde_repr 0.1.21`, `serde_spanned 1.1.3`, `serde_with 3.25.0`, `serde_with_macros 3.25.0`, `serde-untagged 0.1.9`, `serialize-to-javascript 0.1.2`, `serialize-to-javascript-impl 0.1.2`      |
| Apache-2.0 OR MIT                   | `servo_arc 0.5.0`, `sha2 0.11.2`, `siphasher 1.0.4`, `smallvec 1.16.6`, `socket2 0.6.5`, `stable_deref_trait 1.2.1`, `string_cache 0.11.0`, `swift-rs 1.0.9`, `syn 2.0.119`, `syn 3.0.10`, `tauri 2.13.0`, `tauri-codegen 2.8.0`, `tauri-macros 2.8.0`, `tauri-runtime 2.13.0`                       |
| Apache-2.0 OR MIT                   | `tauri-runtime-wry 2.13.0`, `tauri-utils 2.11.0`, `tendril 0.5.1`, `thiserror 2.0.21`, `thiserror-impl 2.0.21`, `time 0.3.55`, `time-core 0.1.9`, `time-macros 0.2.32`, `toml 1.2.3+spec-1.1.0`, `toml_datetime 1.1.3+spec-1.1.0`, `toml_parser 1.1.7+spec-1.1.0`, `toml_writer 1.2.0+spec-1.1.0`    |
| Apache-2.0 OR MIT                   | `tray-icon 0.27.0`, `typeid 1.0.3`, `typenum 1.20.1`, `url 2.5.9`, `utf_types 1.0.0`, `utf8_iter 1.1.0`, `uuid 1.29.3`, `web_atoms 0.3.0`, `web-time 1.1.0`, `window-vibrancy 0.8.1`, `wry 0.58.2`                                                                                                   |
| MIT                                 | `block2 0.6.2`, `bytes 1.12.2`, `cargo_metadata 0.23.1`, `cfb 0.14.0`, `darling 0.24.1`, `darling_core 0.24.1`, `darling_macro 0.24.1`, `derive_more 2.1.1`, `derive_more-impl 2.1.1`, `dom_query 0.30.0`, `ico 0.6.0`, `infer 0.22.0`, `mio 1.2.5`, `new_debug_unreachable 1.0.6`, `objc2 0.6.5`    |
| MIT                                 | `objc2-encode 4.1.0`, `objc2-foundation 0.3.2`, `phf 0.14.0`, `phf_generator 0.14.0`, `phf_macros 0.14.0`, `phf_shared 0.14.0`, `plist 1.10.5`, `precomputed-hash 0.1.1`, `quick-xml 0.42.0`, `schemars 0.8.22`, `schemars 0.9.0`, `schemars 1.2.3`, `schemars_derive 0.8.22`, `simd-adler32 0.3.10` |
| MIT                                 | `strsim 0.11.1`, `synstructure 0.14.0`, `tokio 1.54.1`, `urlpattern 0.6.0`, `winnow 1.0.5`, `zmij 1.0.23`                                                                                                                                                                                            |
| Unicode-3.0                         | `icu_collections 2.4.0`, `icu_locale_core 2.4.0`, `icu_normalizer 2.4.0`, `icu_normalizer_data 2.4.0`, `icu_properties 2.4.0`, `icu_properties_data 2.4.0`, `icu_provider 2.4.0`, `litemap 0.8.3`, `potential_utf 0.1.6`, `tinystr 0.8.5`, `writeable 0.6.4`, `yoke 0.8.4`, `yoke-derive 0.8.4`      |
| Unicode-3.0                         | `zerofrom 0.1.8`, `zerofrom-derive 0.1.8`, `zerotrie 0.2.5`, `zerovec 0.11.9`, `zerovec-derive 0.11.7`                                                                                                                                                                                               |
| Apache-2.0 OR MIT OR Zlib           | `dispatch2 0.3.1`, `miniz_oxide 0.8.9`, `miniz_oxide 0.9.1`, `objc2-app-kit 0.3.2`, `objc2-core-foundation 0.3.2`, `objc2-core-graphics 0.3.2`, `objc2-exception-helper 0.1.1`, `objc2-io-surface 0.3.2`, `objc2-quartz-core 0.3.2`, `objc2-web-kit 0.3.2`, `raw-window-handle 0.6.2`                |
| Apache-2.0 OR MIT OR Zlib           | `tinyvec 1.13.3`                                                                                                                                                                                                                                                                                     |
| MIT OR Unlicense                    | `aho-corasick 1.1.5`, `byteorder 1.5.0`, `jiff 0.2.46`, `jiff 1.0.3`, `jiff-core 0.1.8`, `jiff-core 1.0.2`, `memchr 2.8.3`, `same-file 1.0.6`, `walkdir 2.5.1`                                                                                                                                       |
| MPL-2.0                             | `cssparser 0.38.0`, `cssparser-macros 0.7.1`, `dtoa-short 0.3.5`, `option-ext 0.2.0`, `selectors 0.41.0`                                                                                                                                                                                             |
| BSD-3-Clause                        | `alloc-no-stdlib 3.0.0`, `alloc-stdlib 0.3.0`                                                                                                                                                                                                                                                        |
| Zlib                                | `foldhash 0.2.0`, `zlib-rs 0.6.9`                                                                                                                                                                                                                                                                    |
| MIT OR Apache-2.0                   | `fnv 1.0.7`                                                                                                                                                                                                                                                                                          |
| (MIT OR Apache-2.0) AND Unicode-3.0 | `unicode-ident 1.0.27`                                                                                                                                                                                                                                                                               |
| 0BSD OR Apache-2.0 OR MIT           | `adler2 2.0.1`                                                                                                                                                                                                                                                                                       |
| Apache-2.0                          | `tao 0.38.0`                                                                                                                                                                                                                                                                                         |
| Apache-2.0 AND MIT                  | `dpi 0.1.2`                                                                                                                                                                                                                                                                                          |
| Apache-2.0 OR CC0-1.0 OR MIT-0      | `dunce 1.0.5`                                                                                                                                                                                                                                                                                        |
| BSD-3-Clause AND MIT                | `brotli 9.1.3`                                                                                                                                                                                                                                                                                       |
| BSD-3-Clause OR MIT                 | `brotli-decompressor 6.4.0`                                                                                                                                                                                                                                                                          |

## Downloaded later, from its publisher

Spwn does not ship these. It fetches them when you need them, and their own terms apply:

- **[Tart](https://github.com/openai/tart/blob/2.42.0/LICENSE) 2.42.0** runs the virtual machines.
  Its license is FSL-1.1-ALv2, which is not an open source license. Its file is kept beside the program.
- **A system image** is Ubuntu or macOS, under the terms of Canonical or Apple.
- **A program that a plugin installs** comes from its own publisher. A plugin holds a recipe, not
  the program.
