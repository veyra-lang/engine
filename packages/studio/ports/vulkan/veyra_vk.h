/* Optional offscreen Vulkan renderer for a Veyra Stage Game ABI.
 * No Vulkan headers are required by an application using this interface.
 * Each renderer serializes one queue. Use handles from one thread at a time.
 */
#ifndef VEYRA_VK_H
#define VEYRA_VK_H
#include "veyra_port.h"

#ifdef __cplusplus
extern "C" {
#endif

typedef struct vgp_vk vgp_vk;
enum { VGP_VK_UNAVAILABLE = 32, VGP_VK_FAILURE = 33 };
typedef struct {
    char device[256];
    uint32_t api, calls, triangles;
    uint64_t frames, bytes, peak, budget;
    int32_t last_vk_result;
} vgp_vk_info;

/* Upload this project's art.bin once. A zero limit means 192 MiB of
 * explicit VkDeviceMemory. CPU game storage, driver and context overhead
 * are separate. No graphics window or network access is needed. */
VGP_API int vgp_vk_open(vgp_vk **out, const void *art, size_t bytes, uint64_t limit);
/* Render the current frame without advancing the game. Returns packed
 * top-down RGBA8 after the GPU fence. Width and height are vgp_size(game).
 * The borrowed image is valid until the next draw attempt or close.
 * A failed draw leaves the simulation and software path intact. */
VGP_API int vgp_vk_draw(vgp_vk *renderer, vgp_game *game, const uint8_t **rgba);
VGP_API const vgp_vk_info *vgp_vk_stats(const vgp_vk *renderer);
VGP_API void vgp_vk_close(vgp_vk *renderer);
#ifdef __cplusplus
}
#endif
#endif
