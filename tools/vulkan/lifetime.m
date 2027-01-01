/* On macOS, query Metal's own device allocation counter in addition to
 * the VkDeviceMemory limit enforced by the C renderer. */
#import <Foundation/Foundation.h>
#import <Metal/Metal.h>
#include "veyra_vk.h"
#include "port_config.h"

#define REQUIRE(c)                                                                                         \
    do {                                                                                                   \
        if (!(c)) {                                                                                        \
            fprintf(stderr, "Verification failed on line %d\n", __LINE__);                                 \
            return 1;                                                                                      \
        }                                                                                                  \
    } while (0)

int main(void) {
    @autoreleasepool {
        id<MTLDevice> gpu = MTLCreateSystemDefaultDevice();
        REQUIRE(gpu != nil);
        NSData *art = [NSData dataWithContentsOfFile:@"art.bin"];
        REQUIRE(art && art.length == VGP_ART_BYTES);
        vgp_options o;
        vgp_defaults(&o);
        vgp_game *game = NULL;
        REQUIRE(vgp_open(&game, &o, art.bytes, art.length) == VGP_OK);
        printf("{\"initial\":%llu,\"rounds\":[", (unsigned long long)[gpu currentAllocatedSize]);
        for (int i = 0; i < 12; i++) {
            unsigned long long during = 0, reserved = 0;
            @autoreleasepool {
                vgp_vk *r = NULL;
                REQUIRE(vgp_vk_open(&r, art.bytes, art.length, 0) == VGP_OK);
                for (int k = 0; k < 15; k++) {
                    @autoreleasepool {
                        const uint8_t *pixels = NULL;
                        REQUIRE(vgp_viewport(game, k % 3 == 1 ? 390 : 0, k % 3 == 1 ? 844 : 0) == VGP_OK);
                        REQUIRE(vgp_vk_draw(r, game, &pixels) == VGP_OK && pixels);
                        REQUIRE(vgp_step(game, vgp_recorded_command((uint32_t)(i * 15 + k))) == VGP_OK);
                    }
                }
                reserved = vgp_vk_stats(r)->bytes;
                during = [gpu currentAllocatedSize];
                vgp_vk_close(r);
            }
            printf("%s{\"explicit\":%llu,\"during\":%llu,\"after\":%llu}", i ? "," : "", reserved, during,
                   (unsigned long long)[gpu currentAllocatedSize]);
        }
        vgp_close(game);
        printf("],\"frames\":180,\"final\":%llu}\n", (unsigned long long)[gpu currentAllocatedSize]);
    }
    return 0;
}
