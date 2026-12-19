#!/bin/bash
set -euo pipefail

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
        echo "LD_LIBRARY_PATH=$tools/rust/lib" >> "$GITHUB_ENV"
        node_sum=95c264150aceb7f3437a29fd6984924f5f8d1511ea3cbd6c508b83f6c555dae2
        rust rustc aarch64-unknown-linux-gnu 1c195c642704e29d908f784e4df6b3fd90bc792f8ac8a1b222b1dfa36c8f9e40
        rust cargo aarch64-unknown-linux-gnu c1996df187de68a3b637a211424ad17988c78eed483199067333081f38989ee9
        rust rust-std aarch64-unknown-linux-gnu 0d3133492cb063e54073458f05dc59d7ec05a944f6942f47854b6aef74b6ec26
        ;;
    Darwin-arm64)
        host=darwin
        node_sum=aa9549349e47dffaa42dcf95d6e06ade8c4bdafc980979883b88767670df385a
        rust rustc aarch64-apple-darwin 48a4996564c1abca4cc127fb6c4a074fa3f30a5a4e28541352410507dd994201
        rust cargo aarch64-apple-darwin cac3f5071773bce283547d7077c6503762d416f30eaf6cfdb0fca7664bd1887f
        ;;
    *) exit 2 ;;
esac
rust rust-std aarch64-apple-darwin 8095a1b29a4ea8cc9233515a47aacc7708c2ff79a5b9b914242ce4dff1627b84
if [[ $host == darwin ]]; then
    ln -s "$tools/rust/lib/libLLVM.dylib" "$tools/rust/lib/rustlib/aarch64-apple-darwin/lib/libLLVM.dylib"
fi
echo "$tools/rust/bin" >> "$GITHUB_PATH"
if [[ ${1:-} == rust ]]; then exit 0; fi

node=node-v24.22.2-$host-arm64
fetch "https://nodejs.org/dist/v24.22.2/$node.tar.gz" node.tar.gz "$node_sum"
tar -xzf node.tar.gz
fetch https://registry.npmjs.org/pnpm/-/pnpm-10.34.5.tgz pnpm.tgz ccb5c479cab1b00621325bfe7d4c9a8a8031e7a525d7249e275ecbec81b08db2
tar -xzf pnpm.tgz
ln -s "$tools/package/bin/pnpm.cjs" "$node/bin/pnpm"
echo "$tools/$node/bin" >> "$GITHUB_PATH"

runtime() {
    local name=bun-$1-aarch64
    fetch "https://github.com/oven-sh/bun/releases/download/bun-v$version/$name.zip" "$name.zip" "$2"
    unzip -q "$name.zip"
    echo "$3  $name/bun" | shasum -a 256 -c -
    cp "$name/bun" "$tools/cache/$name-v$version"
}
mkdir cache
runtime linux 18656a3bf0ea5641f5796ae4213b75255579a70a0fded2f337933785568cdf84 04778f1f42399a69d086853e9c7af4acf574b2f21a43d0dc673853d8b84a2923
runtime darwin b5d6bc2e13caf14e57c89661e89efd073ff16165b41bfe43882616410609cd10 e2984124f1514e1e6bbda20adedbf07a02c443c6a5828853a15c7c7abf78e19f
echo "$tools/bun-$host-aarch64" >> "$GITHUB_PATH"
echo "BUN_INSTALL_CACHE_DIR=$tools/cache" >> "$GITHUB_ENV"
