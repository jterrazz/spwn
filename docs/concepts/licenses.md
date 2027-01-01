# Licenses

Spwn is under the [MIT license](../../LICENSE). It is built with the work of other people, and each
part keeps its own license. This page names what a release holds, and what Spwn downloads later.

The app carries the text of each of these licenses in its own bundle. To read them, choose
**About Spwn** in the menu of the app. `make licenses` writes that file and the tables of this page
from the lockfiles, and a test compares them with every entry of the lockfiles, so a part that comes,
goes or moves turns it red.

## In the engine and the command

| Part                                                             | License                                                                                                                             | Where it is                                   |
| ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| [Bun](https://github.com/oven-sh/bun/blob/bun-v1.5.0/LICENSE.md) | MIT, with parts under [LGPL-2](../_assets/lgpl-2.txt), [LGPL-2.1](../_assets/lgpl-2.1.txt) and [others](../_assets/bun-license.txt) | The runtime inside each program               |
| `ssh2 1.17.0`, with [one patch](../../specs/adapters/ssh2)       | MIT                                                                                                                                 | The link between machines                     |
| `asn1 0.2.6`, `safer-buffer 2.1.2`                               | MIT                                                                                                                                 | Used by `ssh2`                                |
| `bcrypt-pbkdf 1.0.2`                                             | BSD-3-Clause                                                                                                                        | Used by `ssh2`                                |
| `tweetnacl 0.14.5`                                               | Unlicense                                                                                                                           | Used by `bcrypt-pbkdf`                        |
| go-yaml 3.0.5                                                    | [MIT and Apache-2.0](../_assets/go-yaml-license.txt)                                                                                | Its reader, written again in TypeScript       |
| `libc 0.2.192`                                                   | Apache-2.0 OR MIT                                                                                                                   | The [native door](../../packages/native/door) |
| Rust standard library                                            | Apache-2.0 OR MIT                                                                                                                   | The native door, and the app                  |

`ssh2` can also use `cpu-features`, `buildcheck` and `nan`, all MIT. They are installed with it
when you work on Spwn.

## Inside Bun

Bun is one program made of many parts. The engine and the `spwn` command each hold a copy of it. These are
the parts of Bun 1.5.0 for macOS and Linux on arm64. `make bun-parts` reads their licenses from the source
of the commit Bun pins, and the app carries each text.

A name without a version is a project whose version Bun does not say, most often one it wrote again in
its own code. Its text is the one its owner gives today, except for these:

- `uSockets`, `uWebsockets`, `typescript-go`, `clap`, `Mozilla root certificates` and
  `files Bun copied`: the text in Bun's own source at 1.5.0.
- `Tigerbeetle's IO code` and `LLVM libc++abi`: the text at the version Bun links to.
- `postcss-media-query-parser`, `postcss-values-parser` and `@handlebars/parser`: we found no text of
  their own, so the app carries the standard text of the license named here.

For Linux, Bun also holds SQLite, which is in the public domain.

| License                                   | Parts of Bun                                                                                                                                                                                                                                                                                         |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MIT                                       | `Node.js 26.12.1`, [`ls-qpack 91567706c4`](https://github.com/litespeedtech/ls-qpack/tree/91567706c41c0d97ab8dc576873ecd472d7869fa), `abort-controller 3.0.0`, `asn1.js 4.10.1`, `assert 2.1.0`, `available-typed-arrays 1.0.7`, `base64-js 1.5.1`, `bn.js 4.12.2`, `bn.js 5.2.2`, `brorand 1.1.0`   |
| MIT                                       | `browserify-aes 1.2.0`, `browserify-cipher 1.0.1`, `browserify-des 1.0.2`, `browserify-rsa 4.1.1`, `browserify-zlib 0.2.0`, `buffer 5.0.5`, `buffer 6.0.3`, `buffer-xor 1.0.3`, `builtin-status-codes 3.0.0`, `call-bind 1.0.8`, `call-bind-apply-helpers 1.0.2`, `call-bound 1.0.4`                 |
| MIT                                       | `cipher-base 1.0.7`, `core-util-is 1.0.3`, `create-ecdh 4.0.4`, `create-hash 1.2.0`, `create-hmac 1.1.7`, `crypto-browserify 3.12.1`, `define-data-property 1.1.4`, `define-properties 1.2.1`, `des.js 1.1.0`, `diffie-hellman 5.0.3`, `dunder-proto 1.0.1`, `elliptic 6.6.1`                        |
| MIT                                       | `es-define-property 1.0.1`, `es-errors 1.3.0`, `es-object-atoms 1.1.1`, `event-target-shim 5.0.1`, `events 3.3.0`, `evp_bytestokey 1.0.3`, `for-each 0.3.5`, `function-bind 1.1.2`, `generator-function 2.0.1`, `get-intrinsic 1.3.0`, `get-proto 1.0.1`, `gopd 1.2.0`                               |
| MIT                                       | `has-property-descriptors 1.0.2`, `has-symbols 1.1.0`, `has-tostringtag 1.0.2`, `hash-base 3.0.5`, `hash-base 3.1.2`, `hash.js 1.1.7`, `hasown 2.0.2`, `hmac-drbg 1.0.1`, `https-browserify 1.0.0`, `is-arguments 1.2.0`, `is-callable 1.2.7`, `is-generator-function 1.1.2`, `is-nan 1.3.2`         |
| MIT                                       | `is-regex 1.2.1`, `is-typed-array 1.1.15`, `isarray 1.0.0`, `isarray 2.0.5`, `math-intrinsics 1.1.0`, `md5.js 1.3.5`, `miller-rabin 4.0.1`, `minimalistic-crypto-utils 1.0.1`, `object-is 1.1.6`, `object-keys 1.1.1`, `object.assign 4.1.7`, `pbkdf2 3.1.5`, `possible-typed-array-names 1.1.0`     |
| MIT                                       | `process 0.11.10`, `process-nextick-args 2.0.1`, `public-encrypt 4.0.3`, `punycode 2.3.1`, `querystring-es3 1.0.0-0`, `randombytes 2.1.0`, `randomfill 1.0.4`, `react-refresh 0.17.0`, `readable-stream 2.3.8`, `readable-stream 3.6.2`, `readable-stream 4.7.0`, `ripemd160 2.0.3`                  |
| MIT                                       | `safe-buffer 5.1.2`, `safe-buffer 5.2.1`, `safe-regex-test 1.1.0`, `set-function-length 1.2.2`, `stream-http 3.2.0`, `string_decoder 1.1.1`, `string_decoder 1.3.0`, `to-buffer 1.2.2`, `typed-array-buffer 1.0.3`, `util 0.12.5`, `util-deprecate 1.0.2`, `which-typed-array 1.1.19`, `xtend 4.0.2` |
| MIT                                       | `bcrypt 0.19.0`, `blake2b_simd 1.0.4`, `darling 0.21.3`, `darling_core 0.21.3`, `darling_macro 0.21.3`, `derive_more 2.1.1`, `derive_more-impl 2.1.1`, `generic-array 0.14.7`, `new_debug_unreachable 1.0.6`, `phf 0.13.1`, `phf_generator 0.13.1`, `phf_macros 0.13.1`, `phf_shared 0.13.1`         |
| MIT                                       | `precomputed-hash 0.1.1`, `strum 0.26.3`, `strum_macros 0.26.4`, `brotli`, `llhttp`, `ls-hpack`, `mimalloc`, `rcedit`, `c-ares`, `libuv`, `libdeflate`, `uucode`, `ESLint`, `typescript-eslint`, `@eslint-community/regexpp`, `@eslint-community/eslint-utils`, `levn`, `natural-compare`            |
| MIT                                       | `ts-api-utils`, `@eslint/eslintrc`, `ajv`, `acorn`, `optionator`, `globals`, `is-core-module`, `ignore`, `is-glob`, `is-extglob`, `eslint-plugin-react-hooks`, `eslint-plugin-import`, `eslint-plugin-n`, `eslint-plugin-es-x`, `eslint-plugin-react`, `eslint-plugin-prettier`, `jsx-ast-utils`     |
| MIT                                       | `prettier-linter-helpers`, `oxlint`, `tsgolint`, `eslint-plugin-unicorn`, `eslint-plugin-react-perf`, `eslint-plugin-jsx-a11y`, `@next/eslint-plugin-next`, `eslint-plugin-jest`, `@vitest/eslint-plugin`, `Prettier`, `oxc_formatter`, `Biome`, `postcss`, `postcss-scss`, `postcss-less`           |
| MIT                                       | `postcss-selector-parser`, `postcss-media-query-parser`, `postcss-values-parser`, `angular-html-parser`, `graphql-js`, `@glimmer/syntax`, `simple-html-tokenizer`, `@angular/compiler`, `yaml-unist-parser`, `angular-estree-parser`, `jest-docblock`, `sort-package-json`, `oxc-toml`               |
| MIT                                       | `@babel/generator`, `micromark`, `editorconfig-without-wasm`, `emoji-regex`, `get-east-asian-width`, `narrow-emojis`, `prettier-plugin-tailwindcss`, `prettier-plugin-svelte`, `Svelte`, `git-hooks-list`, `acorn-walk`, `constants-browserify`, `os-browserify`, `path-browserify`                  |
| MIT                                       | `stream-browserify`, `timers-browserify`, `tty-browserify`, `url`, `vm-browserify`, `@types/node`, `undici-types`, `jest-mock`                                                                                                                                                                       |
| Apache-2.0 OR MIT                         | `allocator-api2 0.2.21`, `arrayvec 0.7.6`, `base64 0.22.1`, `bitflags 2.11.1`, `blake2 0.10.6`, `block-buffer 0.10.4`, `blowfish 0.9.1`, `bstr 1.12.1`, `cfg-if 1.0.4`, `cipher 0.4.4`, `cpufeatures 0.2.17`, `crossbeam-utils 0.8.21`, `crypto-common 0.1.7`, `digest 0.10.7`, `dtoa 1.0.11`        |
| Apache-2.0 OR MIT                         | `enum-map 2.7.3`, `enum-map-derive 0.17.0`, `enumset 1.1.10`, `enumset_derive 0.14.0`, `equivalent 1.0.2`, `fastrand 2.4.1`, `fnv 1.0.7`, `getrandom 0.4.2`, `hashbrown 0.15.5`, `hashbrown 0.16.1`, `heck 0.5.0`, `ident_case 1.0.1`, `inout 0.1.4`, `itoa 1.0.18`, `keccak 0.1.6`, `libc 0.2.186`  |
| Apache-2.0 OR MIT                         | `log 0.4.29`, `mime 0.3.17`, `paste 1.0.15`, `proc-macro2 1.0.106`, `quote 1.0.45`, `rust-argon2 3.0.0`, `rustc-hash 2.1.2`, `rustversion 1.0.22`, `scopeguard 1.2.0`, `serde 1.0.228`, `serde_core 1.0.228`, `serde_derive 1.0.228`, `servo_arc 0.4.3`, `sha3 0.10.9`, `siphasher 1.0.3`            |
| Apache-2.0 OR MIT                         | `smallvec 1.15.1`, `stable_deref_trait 1.2.1`, `syn 2.0.117`, `thiserror 2.0.18`, `thiserror-impl 2.0.18`, `typenum 1.20.0`, `unicode-xid 0.2.6`, `zeroize 1.8.2`                                                                                                                                    |
| Apache-2.0                                | `uSockets`, `uWebsockets`, `typescript-go`, `simdutf`, `Tigerbeetle's IO code`, `@eslint/plugin-kit, @eslint/config-array, @eslint/config-helpers and @eslint/compat`, `diff-match-patch`, `fast-diff`, `aria-query`, `@trivago/prettier-plugin-sort-imports`, `@ianvs/prettier-plugin-sort-imports` |
| Apache-2.0                                | `TypeScript`, `expect-type`                                                                                                                                                                                                                                                                          |
| ISC                                       | `browserify-sign 4.2.5`, `inherits 2.0.4`, `minimalistic-assert 1.0.1`, `parse-asn1 5.1.9`, `glob-parent`, `eslint-plugin-promise`, `@handlebars/parser`, `yaml`                                                                                                                                     |
| BSD-3-Clause                              | `ieee754 1.2.1`, `lol_html 2.7.2`, `subtle 2.6.1`, `libwebp`, `esquery`, `V8`, `diff`                                                                                                                                                                                                                |
| Zlib                                      | `const_format 0.2.36`, `const_format_proc_macros 0.2.34`, `foldhash 0.1.5`, `foldhash 0.2.0`, `konst 0.2.20`, `konst_macro_rules 0.2.19`, `zlib-ng`                                                                                                                                                  |
| MPL-2.0                                   | [`Mozilla root certificates`](https://github.com/oven-sh/bun/blob/bun-v1.5.0/packages/bun-usockets/certdata.txt), [`cssparser 0.36.0`](https://crates.io/crates/cssparser/0.36.0), [`cssparser-macros 0.6.1`](https://crates.io/crates/cssparser-macros/0.6.1)                                       |
| MPL-2.0                                   | [`dtoa-short 0.3.5`](https://crates.io/crates/dtoa-short/0.3.5), [`selectors 0.33.0`](https://crates.io/crates/selectors/0.33.0)                                                                                                                                                                     |
| BSD-2-Clause                              | `arrayref 0.3.9`, `libbase64`, `libspng`, `espree`                                                                                                                                                                                                                                                   |
| MIT OR Unlicense                          | `byteorder 1.5.0`, `memchr 2.8.0`                                                                                                                                                                                                                                                                    |
| (Apache-2.0 OR MIT) AND BSD-3-Clause      | `encoding_rs 0.8.35`                                                                                                                                                                                                                                                                                 |
| (MIT OR Apache-2.0) AND Unicode-3.0       | `unicode-ident 1.0.24`                                                                                                                                                                                                                                                                               |
| Apache-2.0 and others                     | [`boringssl 3b0ec9f1c4`](https://github.com/oven-sh/boringssl/tree/3b0ec9f1c48faf732ff266a876053a503da3cb2d)                                                                                                                                                                                         |
| Apache-2.0 OR BSD-3-Clause                | [`highway 2607d3b5b0`](https://github.com/google/highway/tree/2607d3b5b0113992fe84d3848859eae13b3b52c1)                                                                                                                                                                                              |
| Apache-2.0 OR CC0-1.0 OR MIT-0            | `constant_time_eq 0.4.2`                                                                                                                                                                                                                                                                             |
| Apache-2.0 with LLVM exception            | `LLVM libc++abi`                                                                                                                                                                                                                                                                                     |
| Artistic-1.0-Perl OR MIT                  | `picohttpparser`                                                                                                                                                                                                                                                                                     |
| Artistic-2.0                              | `domain-browser 4.23.0`                                                                                                                                                                                                                                                                              |
| BSD-2-Clause and others                   | `libarchive`                                                                                                                                                                                                                                                                                         |
| BSD-2-Clause, MIT, LGPL-2.1 and others    | `files Bun copied`                                                                                                                                                                                                                                                                                   |
| BSD-3-Clause OR GPL-2.0                   | `zstd`                                                                                                                                                                                                                                                                                               |
| BSD-3-Clause, IJG and Zlib                | `libjpeg-turbo`                                                                                                                                                                                                                                                                                      |
| LGPL-2, LGPL-2.1, BSD-2-Clause and others | [`WebKit 98ba515597`](https://github.com/oven-sh/WebKit/tree/98ba5155977261a0fdb17431816ab17b7fff031b)                                                                                                                                                                                               |
| LGPL-2.1                                  | [`tinycc 05f0fafaa3`](https://github.com/oven-sh/tinycc/tree/05f0fafaa3be31e31d7b4b5c17dc60f62c991171)                                                                                                                                                                                               |
| MIT and BSD-3-Clause                      | [`lsquic f52c00172e`](https://github.com/litespeedtech/lsquic/tree/f52c00172e04f9b889ab9e28d21e5d1805133cfb)                                                                                                                                                                                         |
| MIT AND BSD-3-Clause                      | `sha.js 2.4.12`                                                                                                                                                                                                                                                                                      |
| MIT AND Zlib                              | `pako 1.0.11`                                                                                                                                                                                                                                                                                        |
| MIT or public domain                      | `stb_image`                                                                                                                                                                                                                                                                                          |
| Unicode-3.0 and others                    | `ICU 79.1`                                                                                                                                                                                                                                                                                           |
| Unlicense                                 | `clap`                                                                                                                                                                                                                                                                                               |

## The LGPL parts of Bun

Bun links two libraries under the LGPL statically: WebKit, with its engine JavaScriptCore, and
tinycc. You may change them and use your own version in Spwn.

- **Their source** is public, at the commits Bun 1.5.0 is built from:
  [WebKit](https://github.com/oven-sh/WebKit/tree/98ba5155977261a0fdb17431816ab17b7fff031b) and
  [tinycc](https://github.com/oven-sh/tinycc/tree/05f0fafaa3be31e31d7b4b5c17dc60f62c991171). So is
  [Bun's own source](https://github.com/oven-sh/bun/tree/bun-v1.5.0). The Bun project hosts all
  three. Spwn keeps no copy of them.
- **To relink Bun**, take its source at that version and follow its
  [page on licenses](https://github.com/oven-sh/bun/blob/bun-v1.5.0/LICENSE.md): clone WebKit into
  `vendor/WebKit`, run `bun sync-webkit-source`, make your change, then run `bun run build:local`. Bun's build
  names the commit of tinycc in `scripts/build/deps/tinycc.ts`.
- **To put that Bun in Spwn**, write its SHA-256 for your system in
  [strike.ts](../../specs/shipped/__setup__/strike.ts), which refuses any other runtime, and
  [build Spwn](../guides/develop.md) with it. Spwn's source is public under the MIT license.

Spwn changes the Bun it ships. Each change is in [struck.ts](../../specs/shipped/__setup__/struck.ts).

## In the window

| Part                                                         | License                                                                    | Where it is                                                       |
| ------------------------------------------------------------ | -------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `react 19.3.1`, `react-dom 19.3.1`, `scheduler 0.28.0`       | MIT                                                                        | The pages                                                         |
| `@jterrazz/design 0.5.1`                                     | UNLICENSED                                                                 | Graphite, with the package’s font and software notices in Credits |
| `@tauri-apps/api 2.13.0`                                     | Apache-2.0 OR MIT                                                          | The calls to the app                                              |
| [Geist and Geist Mono](https://github.com/vercel/geist-font) | [OFL-1.1](../../packages/ui/components/package/src/graphite/fonts/LICENSE) | The letters                                                       |

The shared kit includes Hanken Grotesk and Geist Mono under OFL-1.1. Its bundled notices
travel with the app. The lockfile also resolves optional peers and their dependencies
for tools such as the Workshop. Some are used only during development. A package that
ships in the app also appears in the versioned tables.

<details>
<summary>Optional packages in the lockfile</summary>

- **@andrewbranch** `@andrewbranch/untar.js`
- **@arethetypeswrong** `@arethetypeswrong/cli`, `@arethetypeswrong/core`
- **@babel** `@babel/code-frame`, `@babel/compat-data`, `@babel/core`, `@babel/generator`, `@babel/helper-annotate-as-pure`, `@babel/helper-compilation-targets`, `@babel/helper-create-class-features-plugin`, `@babel/helper-globals`, `@babel/helper-member-expression-to-functions`, `@babel/helper-module-imports`, `@babel/helper-module-transforms`, `@babel/helper-optimise-call-expression`, `@babel/helper-plugin-utils`, `@babel/helper-replace-supers`, `@babel/helper-skip-transparent-expression-wrappers`, `@babel/helper-string-parser`, `@babel/helper-validator-identifier`, `@babel/helper-validator-option`, `@babel/helpers`, `@babel/parser`, `@babel/plugin-proposal-decorators`, `@babel/plugin-syntax-decorators`, `@babel/plugin-syntax-jsx`, `@babel/plugin-syntax-typescript`, `@babel/plugin-transform-destructuring`, `@babel/plugin-transform-explicit-resource-management`, `@babel/plugin-transform-modules-commonjs`, `@babel/plugin-transform-react-display-name`, `@babel/plugin-transform-react-jsx`, `@babel/plugin-transform-react-jsx-development`, `@babel/plugin-transform-react-pure-annotations`, `@babel/plugin-transform-typescript`, `@babel/preset-react`, `@babel/preset-typescript`, `@babel/template`, `@babel/traverse`, `@babel/types`
- **@cacheable** `@cacheable/memory`, `@cacheable/utils`
- **@eslint-community** `@eslint-community/eslint-utils`, `@eslint-community/regexpp`
- **@eslint** `@eslint/config-array`, `@eslint/config-helpers`, `@eslint/core`, `@eslint/object-schema`, `@eslint/plugin-kit`
- **@humanfs** `@humanfs/core`, `@humanfs/node`, `@humanfs/types`
- **@humanwhocodes** `@humanwhocodes/module-importer`, `@humanwhocodes/retry`
- **@inquirer** `@inquirer/ansi`, `@inquirer/checkbox`, `@inquirer/confirm`, `@inquirer/core`, `@inquirer/editor`, `@inquirer/expand`, `@inquirer/external-editor`, `@inquirer/figures`, `@inquirer/input`, `@inquirer/number`, `@inquirer/password`, `@inquirer/prompts`, `@inquirer/rawlist`, `@inquirer/search`, `@inquirer/select`, `@inquirer/type`
- **@isaacs** `@isaacs/nonrecursive-glob-match`
- **@jridgewell** `@jridgewell/gen-mapping`, `@jridgewell/resolve-uri`, `@jridgewell/sourcemap-codec`, `@jridgewell/trace-mapping`
- **@jterrazz** `@jterrazz/typescript`
- **@keyv** `@keyv/bigmap`, `@keyv/serialize`
- **@loaderkit** `@loaderkit/resolve`
- **@ls-lint** `@ls-lint/ls-lint`
- **@napi-rs** `@napi-rs/canvas`
- **@oxc-project** `@oxc-project/types`
- **@publint** `@publint/pack`
- **@puppeteer** `@puppeteer/browsers`
- **@quansync** `@quansync/fs`
- **@rolldown** `@rolldown/pluginutils`
- **@sec-ant** `@sec-ant/readable-stream`
- **@sindresorhus** `@sindresorhus/is`, `@sindresorhus/merge-streams`
- **@standard-schema** `@standard-schema/spec`
- **@stryker-mutator** `@stryker-mutator/api`, `@stryker-mutator/core`, `@stryker-mutator/instrumenter`, `@stryker-mutator/util`, `@stryker-mutator/vitest-runner`
- **@types** `@types/chai`, `@types/deep-eql`, `@types/estree`, `@types/gensync`, `@types/jsesc`, `@types/json-schema`
- **@typescript-eslint** `@typescript-eslint/project-service`, `@typescript-eslint/scope-manager`, `@typescript-eslint/tsconfig-utils`, `@typescript-eslint/types`, `@typescript-eslint/typescript-estree`, `@typescript-eslint/utils`, `@typescript-eslint/visitor-keys`
- **@typescript** `@typescript/old@typescript`, `@typescript/typescript6`
- **@vitest** `@vitest/mocker`, `@vitest/spy`
- **A** `acorn`, `acorn-jsx`, `acorn-jsx-walk`, `acorn-loose`, `acorn-walk`, `ajv`, `angular-html-parser`, `ansi-escapes`, `ansi-regex`, `ansi-styles`, `any-promise`, `assertion-error`, `async-function`, `async-generator-function`
- **B** `balanced-match`, `baseline-browser-mapping`, `brace-expansion`, `browserslist`, `buildcheck`
- **C** `cac`, `cacheable`, `call-bind-apply-helpers`, `call-bound`, `caniuse-lite`, `chai`, `chalk`, `char-regex`, `chardet`, `chromium-bidi`, `cjs-module-lexer`, `cli-highlight`, `cli-table3`, `cli-width`, `cliui`, `color-convert`, `color-name`, `commander`, `convert-source-map`, `cpu-features`, `cross-spawn`
- **D** `debug`, `deep-is`, `defu`, `dependency-cruiser`, `des.js`, `detect-libc`, `devtools-protocol`, `diff-match-patch`, `dunder-proto`
- **E** `electron-to-chromium`, `emoji-regex`, `emojilib`, `empathic`, `enhanced-resolve`, `environment`, `es-define-property`, `es-errors`, `es-module-lexer`, `es-object-atoms`, `escalade`, `escape-string-regexp`, `eslint`, `eslint-plugin-perfectionist`, `eslint-scope`, `eslint-visitor-keys`, `espree`, `esquery`, `estraverse`, `estree-walker`, `esutils`, `execa`, `expect-type`
- **F** `fast-deep-equal`, `fast-json-stable-stringify`, `fast-levenshtein`, `fast-string-truncated-width`, `fast-string-width`, `fast-uri`, `fast-wrap-ansi`, `fd-package-json`, `fdir`, `fflate`, `figures`, `file-entry-cache`, `find-up`, `flat-cache`, `flatted`, `flru`, `formatly`, `function-bind`
- **G** `generator-function`, `gensync`, `get-caller-file`, `get-east-asian-width`, `get-intrinsic`, `get-proto`, `get-stream`, `get-tsconfig`, `glob-parent`, `global-directory`, `globster`, `gopd`, `graceful-fs`
- **H** `has-flag`, `has-symbols`, `hashery`, `hasown`, `highlight.js`, `hookable`, `hookified`, `human-signals`
- **I** `iconv-lite`, `ignore`, `import-meta-resolve`, `import-without-cache`, `imurmurhash`, `inherits`, `ini`, `inspect-webkit`, `interpret`, `is-core-module`, `is-extglob`, `is-fullwidth-code-point`, `is-glob`, `is-installed-globally`, `is-path-inside`, `is-plain-obj`, `is-stream`, `is-unicode-supported`, `isexe`
- **J** `jiti`, `js-md4`, `js-tokens`, `jsesc`, `json-rpc-2.0`, `json-schema-traverse`, `json-stable-stringify-without-jsonify`, `json5`, `jsonc-parser`
- **K** `keyv`, `kleur`, `knip`
- **L** `levn`, `lightningcss`, `locate-path`, `lodash.groupby`, `lru-cache`
- **M** `magic-string`, `marked`, `marked-terminal`, `math-intrinsics`, `minimalistic-assert`, `minimatch`, `minimist`, `mitt`, `modern-tar`, `mri`, `ms`, `mutation-server-protocol`, `mutation-testing-elements`, `mutation-testing-metrics`, `mutation-testing-report-schema`, `mute-stream`, `mz`
- **N** `nan`, `nanoid`, `natural-compare`, `natural-orderby`, `node-emoji`, `node-releases`, `npm-run-path`
- **O** `object-assign`, `object-inspect`, `obug`, `optionator`, `oxc-parser`, `oxc-resolver`, `oxfmt`, `oxlint`
- **P** `p-limit`, `p-locate`, `package-manager-detector`, `parse-ms`, `parse-standard-args`, `parse5`, `parse5-htmlparser2-tree-adapter`, `path-exists`, `path-key`, `path-parse`, `picocolors`, `picomatch`, `postcss`, `prelude-ls`, `pretty-ms`, `progress`, `prompts`, `publint`, `punycode`, `puppeteer-core`
- **Q** `qified`, `qs`, `quansync`
- **R** `react`, `react-dom`, `rechoir`, `regexp-tree`, `require-directory`, `require-from-string`, `resolve`, `resolve-pkg-maps`, `rolldown`, `rolldown-plugin-dts`, `rxjs`
- **S** `sade`, `safe-regex`, `safer-buffer`, `scheduler`, `semver`, `serve-sim`, `shebang-command`, `shebang-regex`, `side-channel`, `side-channel-list`, `side-channel-map`, `side-channel-weakmap`, `signal-exit`, `sisteransi`, `skin-tone`, `smol-toml`, `sonner`, `source-map`, `source-map-js`, `std-env`, `string-width`, `strip-ansi`, `strip-bom`, `strip-final-newline`, `strip-json-comments`, `supports-color`, `supports-hyperlinks`, `supports-preserve-symlinks-flag`
- **T** `tapable`, `thenify`, `thenify-all`, `tinybench`, `tinyexec`, `tinyglobby`, `tinypool`, `tinyps`, `tree-kill`, `ts-api-utils`, `tsconfig-paths`, `tsconfig-paths-webpack-plugin`, `tsdown`, `tslib`, `tsrs`, `tunnel`, `type-check`, `typed-inject`, `typed-query-selector`, `typed-rest-client`, `typescript`
- **U** `unbash`, `unconfig-core`, `underscore`, `unicode-emoji-modifier-base`, `unicorn-magic`, `update-browserslist-db`, `uri-js`
- **V** `validate-npm-package-name`, `verkit`, `vite`, `vitest`
- **W** `walk-up-path`, `watskeburt`, `weapon-regex`, `webdriver-bidi-protocol`, `which`, `why-is-node-running`, `word-wrap`, `wrap-ansi`, `ws`
- **Y** `y18n`, `yaml`, `yargs`, `yargs-parser`, `yocto-queue`, `yoctocolors`, `yuku`
- **Z** `zod`

</details>

## In the app around it

The app is written in Rust with [Tauri](https://tauri.app). These are the crates its build for
an Apple silicon Mac takes, with their license. The crates under MPL-2.0 link to their source at that
version, and Spwn uses them unchanged.

| License                             | Crates                                                                                                                                                                                                                                                                                               |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Apache-2.0 OR MIT                   | `adler32furious 0.1.2`, `anyhow 1.0.105`, `base64 0.21.7`, `base64 0.23.1`, `bit-set 0.11.1`, `bit-vec 0.10.2`, `bitflags 2.13.2`, `block-buffer 0.12.3`, `camino 1.2.6`, `cargo-platform 0.3.5`, `cfg-if 1.0.5`, `const-oid 0.10.3`, `cookie 0.18.4`, `core-foundation 0.10.1`                      |
| Apache-2.0 OR MIT                   | `core-foundation-sys 0.8.7`, `core-graphics 0.25.0`, `core-graphics-types 0.2.0`, `cpufeatures 0.3.2`, `crc32fast 1.5.6`, `crossbeam-channel 0.5.17`, `crossbeam-utils 0.8.23`, `crypto-common 0.2.2`, `ctor 1.0.15`, `deranged 0.5.9`, `digest 0.11.3`, `dirs 7.0.0`, `dirs-sys 0.5.0`              |
| Apache-2.0 OR MIT                   | `displaydoc 0.2.7`, `dtoa 1.0.11`, `dyn-clone 1.0.20`, `embed_plist 1.2.2`, `equivalent 1.0.3`, `erased-serde 0.4.12`, `fastrand 2.5.0`, `fdeflate 0.3.7`, `flate2 1.2.0`, `fnv 1.0.7`, `foreign-types 0.5.0`, `foreign-types-macros 0.2.4`, `foreign-types-shared 0.3.1`, `form_urlencoded 1.2.3`   |
| Apache-2.0 OR MIT                   | `getrandom 0.3.4`, `getrandom 0.4.4`, `glob 0.3.4`, `hashbrown 0.17.2`, `heck 0.5.0`, `html5ever 0.40.1`, `http 1.6.0`, `hybrid-array 0.4.16`, `ident_case 1.0.1`, `idna 1.1.0`, `idna_adapter 1.2.2`, `indexmap 2.15.0`, `itoa 1.0.19`, `json-patch 5.0.0`, `jsonptr 0.8.2`, `keyboard-types 0.8.3` |
| Apache-2.0 OR MIT                   | `libc 0.2.192`, `lock_api 0.4.14`, `log 0.4.35`, `markup5ever 0.40.0`, `mime 0.3.18`, `muda 0.22.3`, `num-conv 0.2.2`, `parking_lot 0.12.5`, `parking_lot_core 0.9.12`, `percent-encoding 2.3.2`, `pin-project-lite 0.2.19`, `png 0.18.1`, `powerfmt 0.2.1`, `proc-macro2 1.0.113`, `quote 1.0.47`   |
| Apache-2.0 OR MIT                   | `regex 1.13.2`, `regex-automata 0.4.19`, `regex-syntax 0.8.12`, `rustc-hash 2.1.5`, `scopeguard 1.2.0`, `semver 1.0.28`, `serde 1.0.230`, `serde_core 1.0.230`, `serde_derive 1.0.230`, `serde_derive_internals 0.29.1`, `serde_json 1.0.157`, `serde_repr 0.1.21`, `serde_spanned 1.1.3`            |
| Apache-2.0 OR MIT                   | `serde_with 3.25.0`, `serde_with_macros 3.25.0`, `serde-untagged 0.1.9`, `serialize-to-javascript 0.1.2`, `serialize-to-javascript-impl 0.1.2`, `servo_arc 0.5.0`, `sha2 0.11.3`, `siphasher 1.0.6`, `sirocco 0.4.3`, `smallvec 1.16.7`, `socket2 0.6.7`, `stable_deref_trait 1.2.1`                 |
| Apache-2.0 OR MIT                   | `string_cache 0.11.0`, `swift-rs 1.0.9`, `syn 2.0.119`, `syn 3.0.12`, `tauri 2.13.1`, `tauri-codegen 2.8.1`, `tauri-macros 2.8.1`, `tauri-runtime 2.13.1`, `tauri-runtime-wry 2.14.0`, `tauri-utils 2.11.1`, `tendril 0.5.1`, `thiserror 2.0.27`, `thiserror-impl 2.0.27`, `time 0.3.55`             |
| Apache-2.0 OR MIT                   | `time-core 0.1.9`, `time-macros 0.2.32`, `toml 1.2.3+spec-1.1.0`, `toml_datetime 1.1.3+spec-1.1.0`, `toml_parser 1.1.7+spec-1.1.0`, `toml_writer 1.2.0+spec-1.1.0`, `tray-icon 0.27.0`, `typeid 1.0.3`, `typenum 1.20.1`, `url 2.5.9`, `utf_types 1.0.0`, `utf8_iter 1.1.0`, `uuid 1.30.0`           |
| Apache-2.0 OR MIT                   | `web_atoms 0.3.0`, `web-time 1.1.0`, `window-vibrancy 0.8.1`, `wry 0.58.2`                                                                                                                                                                                                                           |
| MIT                                 | `block2 0.6.2`, `bytes 1.12.2`, `cargo_metadata 0.23.1`, `cfb 0.14.0`, `darling 0.24.1`, `darling_core 0.24.1`, `darling_macro 0.24.1`, `derive_more 2.1.1`, `derive_more-impl 2.1.1`, `dom_query 0.30.1`, `ico 0.6.0`, `infer 0.22.0`, `mio 1.2.6`, `new_debug_unreachable 1.0.6`, `objc2 0.6.5`    |
| MIT                                 | `objc2-encode 4.1.0`, `objc2-foundation 0.3.2`, `phf 0.14.0`, `phf_generator 0.14.0`, `phf_macros 0.14.0`, `phf_shared 0.14.0`, `plist 1.11.0`, `precomputed-hash 0.1.1`, `quick-xml 0.42.0`, `schemars 0.8.22`, `schemars_derive 0.8.22`, `simd-adler32 0.3.10`, `strsim 0.11.1`                    |
| MIT                                 | `synstructure 0.14.0`, `tokio 1.55.1`, `urlpattern 0.6.0`, `winnow 1.0.5`, `zmij 1.0.23`                                                                                                                                                                                                             |
| Unicode-3.0                         | `icu_collections 2.4.0`, `icu_locale_core 2.4.0`, `icu_normalizer 2.4.0`, `icu_normalizer_data 2.4.0`, `icu_properties 2.4.0`, `icu_properties_data 2.4.0`, `icu_provider 2.4.0`, `litemap 0.8.3`, `potential_utf 0.1.6`, `tinystr 0.8.5`, `writeable 0.6.4`, `yoke 0.8.4`, `yoke-derive 0.8.4`      |
| Unicode-3.0                         | `zerofrom 0.1.8`, `zerofrom-derive 0.1.8`, `zerotrie 0.2.5`, `zerovec 0.11.9`, `zerovec-derive 0.11.7`                                                                                                                                                                                               |
| Apache-2.0 OR MIT OR Zlib           | `dispatch2 0.3.1`, `miniz_oxide 0.8.9`, `miniz_oxide 0.9.1`, `objc2-app-kit 0.3.2`, `objc2-core-foundation 0.3.2`, `objc2-core-graphics 0.3.2`, `objc2-exception-helper 0.1.1`, `objc2-io-surface 0.3.2`, `objc2-quartz-core 0.3.2`, `objc2-web-kit 0.3.2`, `raw-window-handle 0.6.2`                |
| MIT OR Unlicense                    | `aho-corasick 1.1.5`, `byteorder 1.5.1`, `memchr 2.8.4`, `same-file 1.0.6`, `walkdir 2.5.1`                                                                                                                                                                                                          |
| MPL-2.0                             | [`cssparser 0.38.0`](https://crates.io/crates/cssparser/0.38.0), [`cssparser-macros 0.7.1`](https://crates.io/crates/cssparser-macros/0.7.1), [`dtoa-short 0.3.5`](https://crates.io/crates/dtoa-short/0.3.5), [`option-ext 0.2.0`](https://crates.io/crates/option-ext/0.2.0)                       |
| MPL-2.0                             | [`selectors 0.41.0`](https://crates.io/crates/selectors/0.41.0)                                                                                                                                                                                                                                      |
| BSD-3-Clause                        | `alloc-no-stdlib 3.0.0`, `alloc-stdlib 0.3.0`                                                                                                                                                                                                                                                        |
| Zlib                                | `foldhash 0.2.0`, `zlib-rs 0.6.10`                                                                                                                                                                                                                                                                   |
| (MIT OR Apache-2.0) AND Unicode-3.0 | `unicode-ident 1.0.27`                                                                                                                                                                                                                                                                               |
| 0BSD OR Apache-2.0 OR MIT           | `adler2 2.0.1`                                                                                                                                                                                                                                                                                       |
| Apache-2.0                          | `tao 0.38.0`                                                                                                                                                                                                                                                                                         |
| Apache-2.0 AND MIT                  | `dpi 0.1.2`                                                                                                                                                                                                                                                                                          |
| Apache-2.0 OR CC0-1.0 OR MIT-0      | `dunce 1.0.5`                                                                                                                                                                                                                                                                                        |
| BSD-3-Clause AND MIT                | `brotli 9.1.6`                                                                                                                                                                                                                                                                                       |
| BSD-3-Clause OR MIT                 | `brotli-decompressor 6.4.2`                                                                                                                                                                                                                                                                          |

## Downloaded later, from its publisher

Spwn does not ship these. It fetches them when you need them, and their own terms apply:

- **[Tart](https://github.com/openai/tart/blob/2.43.0/LICENSE) 2.43.0** runs the virtual machines.
  Its license is FSL-1.1-ALv2, which is not an open source license. Its file is kept beside the program.
- **A system image** is Ubuntu or macOS, under the terms of Canonical or Apple.
- **A program that a plugin installs** comes from its own publisher. A plugin holds a recipe, not
  the program.

## Next

- [What Spwn trusts](trust.md) says what the engine takes for granted on your Mac.
- [Plugin manifest](../reference/plugin-manifest.md) says what a plugin's recipe may ask a machine to install.
