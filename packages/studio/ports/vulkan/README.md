# Render the game offscreen with Vulkan

This directory is optional. It applies to Stage exports. The ordinary C11 library and its software renderer have no graphics SDK dependency.

Use a Vulkan development kit, loader and graphics device with a graphics queue, D32 float depth sampling and an RGBA8 colour attachment with blending. On macOS use the Vulkan loader with a configured MoltenVK driver, or link the MoltenVK library directly. The implementation uses Vulkan 1.0 and opts into the advertised portability subset. No window or display surface is required.

From the ABI directory run

```sh
cmake -S . -B build -DVEYRA_VULKAN=ON
cmake --build build --config Release
cd build
./veyra_vulkan frame.ppm 0
```

With a multi-configuration generator the program may live in a Release subdirectory. Run it with the directory containing art.bin as its working directory. Use a new name for each output. The last argument is a tick from the attached replay. It defaults to zero.

With a system compiler and a standard Vulkan loader, the equivalent build from the ABI directory is

```sh
cc -std=c11 -O2 -fno-math-errno -ffp-contract=off -I. game.c board.c veyra_port.c vulkan/veyra_vk.c vulkan/sample.c -lm -lvulkan -o veyra_vulkan
./veyra_vulkan frame.ppm
```

## In a host

Create a game with `vgp_open`, then call `vgp_vk_open(&renderer, art, bytes, budget)` with the same unmodified artwork. Both objects copy the data during opening. Call `vgp_vk_draw(renderer, game, &rgba)` at the desired ticks. It draws without advancing time. A successful call returns a borrowed, tightly packed RGBA8 image in top-down order. Use `vgp_size(game)` for dimensions after any viewport change. The buffer is valid until the next draw attempt or close.

This path synchronizes to host memory for display by another toolkit, screenshots and offline comparison. A window system or swapchain is external. On error, use `vgp_pixels` or `vgp_copy` on the same handle to continue in software. A lost device requires a fresh renderer. Call `vgp_vk_close` and `vgp_close` at teardown. Keep each handle on a single thread or serialize access externally.

The default budget is 192 MiB and limits explicit device allocations. The callback-free host, driver and pipeline metadata are outside it. The live scene pose, water, light map and opaque meshes require three draws. Transparent materials add a fourth. Submitted triangle counts include geometry rejected by the shader. Rasterization at edges and floating-point texture or shadow coordinates can differ from the software renderer. Simulation and replays remain independent.

The generated shaders.h is ready to compile. From the engine checkout run `node tools/vulkan-shaders.mjs` to regenerate the SPIR-V arrays after a GLSL change. Use `--check` to verify the array contents. The application does not link the development shader compiler.
