#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
bun run check
bun run build

# 在独立目录组装，避免把开发文件和本地配置打进包
stage="$PWD/.build/fpk"
rm -rf "$stage"
mkdir -p "$stage/app/server" "$stage/app/ui/images" "$stage/wizard"
cp -R fpk/. "$stage/"
cp -R dist "$stage/app/www"
CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -ldflags="-s -w" -o "$stage/app/server/manager" ./server

# 固定官方 Linux 启动器及配套 frpc
archive=".build/launcher-3.1.9.tar.zst"
if [[ ! -f "$archive" ]]; then
    curl -fLsS --retry 3 https://nya.globalslb.net/natfrp/client/launcher-unix/3.1.9/natfrp-service_linux_amd64.tar.zst -o "$archive"
fi
echo "43130a2066c37b636459785ed33215e2bfb4af6b5f7480c2fb079e2667a0b8ac  $archive" | shasum -a 256 -c -
zstd -dc "$archive" | tar -xf - -C "$stage/app/server" frpc natfrp-service
chmod 755 "$stage/app/server/"*
bun -e '
import {Resvg} from "@resvg/resvg-js"
const svg = await Bun.file("src/sakura.svg").text()
for (const width of [64,256]) {
    const icon = new Resvg(svg, {fitTo:{mode:"width",value:width}}).render().asPng()
    await Bun.write(".build/fpk/" + (width === 64 ? "ICON.PNG" : "ICON_256.PNG"), icon)
    await Bun.write(`.build/fpk/app/ui/images/icon_${width}.png`, icon)
}'
# 本地默认调试打包，签名时将证书和私钥路径直接传给 fnpack
if [[ $# -eq 0 ]]; then
    set -- --nosign
fi
fnpack build --directory "$stage" "$@"
file="$(awk '$1 == "appname" {print $3}' "$stage/manifest").fpk"
shasum -a 256 "$file" > "$file.sha256"
