#!/bin/bash
set -euo pipefail

# value: native builds use both targets. The test router needs only the host's Bun,
# and the window report reads its JSON with Node and pnpm alone.
profile=${1:-full}
case "$profile" in
    full|rust|javascript|node) ;;
    *) echo "unknown toolchain: $profile" >&2; exit 2 ;;
esac

version=$(cat .bun-version)
tools=$(mktemp -d "$RUNNER_TEMP/toolchain.XXXXXX")
cd "$tools"

fetch() {
    curl -fsSL --retry 3 --proto '=https' "$1" -o "$2"
    echo "$3  $2" | shasum -a 256 -c -
}

rust() {
    local package="$1-1.100.1-$2"
    fetch "https://static.rust-lang.org/dist/2026-11-27/$package.tar.xz" "$package.tar.xz" "$3"
    tar -xf "$package.tar.xz"
    sh "$package/install.sh" --prefix="$tools/rust" --disable-ldconfig
}

case "$(uname -s)-$(uname -m)" in
    Linux-aarch64)
        host=linux
        node_sum=445cbe20f8dd106dabd470c81bcb0f7758684dac81dc2b68dffcb8af6de927b5
        ;;
    Darwin-arm64)
        host=darwin
        node_sum=61736b6519adcc3142aba5a7cffe0763cd750f96b58a27ea4c95f109d9fe6515
        ;;
    *) exit 2 ;;
esac

if [[ $profile == full || $profile == rust ]]; then
    if [[ $host == linux ]]; then
        echo "LD_LIBRARY_PATH=$tools/rust/lib" >> "$GITHUB_ENV"
        rust rustc aarch64-unknown-linux-gnu 1c195c642704e29d908f784e4df6b3fd90bc792f8ac8a1b222b1dfa36c8f9e40
        rust cargo aarch64-unknown-linux-gnu c1996df187de68a3b637a211424ad17988c78eed483199067333081f38989ee9
        rust rust-std aarch64-unknown-linux-gnu 0d3133492cb063e54073458f05dc59d7ec05a944f6942f47854b6aef74b6ec26
    else
        rust rustc aarch64-apple-darwin 48a4996564c1abca4cc127fb6c4a074fa3f30a5a4e28541352410507dd994201
        rust cargo aarch64-apple-darwin cac3f5071773bce283547d7077c6503762d416f30eaf6cfdb0fca7664bd1887f
    fi
    rust rust-std aarch64-apple-darwin 8095a1b29a4ea8cc9233515a47aacc7708c2ff79a5b9b914242ce4dff1627b84
    if [[ $host == darwin ]]; then
        ln -s "$tools/rust/lib/libLLVM.dylib" "$tools/rust/lib/rustlib/aarch64-apple-darwin/lib/libLLVM.dylib"
    fi
    echo "$tools/rust/bin" >> "$GITHUB_PATH"
    if [[ $profile == rust ]]; then exit 0; fi
fi

node=node-v26.15.1-$host-arm64
fetch "https://nodejs.org/dist/v26.15.1/$node.tar.gz" node.tar.gz "$node_sum"
tar -xzf node.tar.gz
fetch https://registry.npmjs.org/pnpm/-/pnpm-10.34.10.tgz pnpm.tgz e1e379211d52c551571212c14ec5def5de6634ca3833e522088ae0ef9b796bc9
tar -xzf pnpm.tgz
ln -s "$tools/package/bin/pnpm.cjs" "$node/bin/pnpm"
echo "$tools/$node/bin" >> "$GITHUB_PATH"
if [[ $profile == node ]]; then exit 0; fi

runtime() {
    if [[ $profile == javascript && $1 != "$host" ]]; then return 0; fi
    local name=bun-$1-aarch64
    fetch "https://github.com/oven-sh/bun/releases/download/bun-v$version/$name.zip" "$name.zip" "$2"
    unzip -q "$name.zip"
    echo "$3  $name/bun" | shasum -a 256 -c -
    cp "$name/bun" "$tools/cache/$name-v$version"
}
mkdir cache
runtime linux 24f0230bcb70747cf48920197a22ba4e057d67636381a3a764b6a77f7062f159 7f88e16aa5cf5a683d25b6896d10f1c9bd3d3c060055f668c309904da4d04a29
runtime darwin f194c2c97c18cf3b1e55b5be86bcc6f31d8fb614e196da266986df44027e6e67 1a41a4c12c8d5ea97ae760da50fdd914a8c912214ac12581026530f75f3a3a00
echo "$tools/bun-$host-aarch64" >> "$GITHUB_PATH"
echo "BUN_INSTALL_CACHE_DIR=$tools/cache" >> "$GITHUB_ENV"
