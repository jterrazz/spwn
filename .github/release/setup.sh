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
    local package="$1-1.101.0-$2"
    fetch "https://static.rust-lang.org/dist/2026-12-24/$package.tar.xz" "$package.tar.xz" "$3"
    tar -xf "$package.tar.xz"
    sh "$package/install.sh" --prefix="$tools/rust" --disable-ldconfig
}

case "$(uname -s)-$(uname -m)" in
    Linux-aarch64)
        host=linux
        pnpm_sum=3e3801d54c2b399160a7c10ebdcaccc5d7ed2a4ccd97140b2546d1ed48285a73
        node_sum=445cbe20f8dd106dabd470c81bcb0f7758684dac81dc2b68dffcb8af6de927b5
        ;;
    Darwin-arm64)
        host=darwin
        pnpm_sum=169f92cff14d7633b832e7719d1c5218371d0581e9d6b3e18f2773dfb8abd5f3
        node_sum=61736b6519adcc3142aba5a7cffe0763cd750f96b58a27ea4c95f109d9fe6515
        ;;
    *) exit 2 ;;
esac

if [[ $profile == full || $profile == rust ]]; then
    if [[ $host == linux ]]; then
        echo "LD_LIBRARY_PATH=$tools/rust/lib" >> "$GITHUB_ENV"
        rust rustc aarch64-unknown-linux-gnu accc191a7172350b5e14938f3469e56eabd61be07633546dbd7d8191d226a16a
        rust cargo aarch64-unknown-linux-gnu 4fcfeadf7d1bf075a53fc34f2aa9bbecb8e31eb67b94703238b7c74ce6583dd8
        rust rust-std aarch64-unknown-linux-gnu dab6c2ead08407a4c2ab2b28939811caa30d52d5119ef514f38cbef621748926
    else
        rust rustc aarch64-apple-darwin 363255fc6383e76914f449499d3262fffa7cedbd1f3141f43a042656372ed1f4
        rust cargo aarch64-apple-darwin b0605e3bfa84d23e6566f91c8b7451b75f45ea20bb43ebb86c646c48ddfc6d37
    fi
    rust rust-std aarch64-apple-darwin 7122678529507c84881fe191fa2be6d28014b9cbf73723853d161680bffe2b0d
    if [[ $host == darwin ]]; then
        ln -s "$tools/rust/lib/libLLVM.dylib" "$tools/rust/lib/rustlib/aarch64-apple-darwin/lib/libLLVM.dylib"
    fi
    echo "$tools/rust/bin" >> "$GITHUB_PATH"
    if [[ $profile == rust ]]; then exit 0; fi
fi

node=node-v26.15.1-$host-arm64
fetch "https://nodejs.org/dist/v26.15.1/$node.tar.gz" node.tar.gz "$node_sum"
tar -xzf node.tar.gz
pnpm=exe.$host-arm64
fetch "https://registry.npmjs.org/@pnpm/$pnpm/-/$pnpm-12.31.0.tgz" pnpm.tgz "$pnpm_sum"
tar -xzf pnpm.tgz package/pnpm
ln -s "$tools/package/pnpm" "$node/bin/pnpm"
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
