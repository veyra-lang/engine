#!/bin/sh
set -eu
cd "$(dirname "$0")"
mkdir -p build
out=build/Game.app
mkdir "$out"
arch=$(uname -m)
target="$arch-apple-ios15.0-simulator"
for source in board game veyra_port; do
  xcrun --sdk iphonesimulator clang -target "$target" -std=c11 -O2 \
    -ffp-contract=off -fno-math-errno -c "Native/$source.c" -o "build/$source.o"
done
xcrun --sdk iphonesimulator clang -target "$target" \
  -fobjc-arc -DVEYRA_TEST=1 -Wno-deprecated-declarations -O2 -I Native GameApp.m \
  build/board.o build/game.o build/veyra_port.o \
  -framework Foundation -framework CoreGraphics -framework UIKit -framework QuartzCore \
  -lm -o "$out/Game"
cp Info.plist Native/art.bin Native/profile.json "$out/"
# Match the Xcode target's phone and tablet families. This standalone
# clang build does not have Xcode's Info.plist processing step.
plutil -insert UIDeviceFamily -json '[1,2]' "$out/Info.plist"
plutil -lint "$out/Info.plist"
codesign --force --sign - "$out"
codesign --verify --strict "$out"
echo "$out"
