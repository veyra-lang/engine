/* Render a single Stage frame through Vulkan into a portable RGB file.
 * The optional tick index is counted from the beginning of the recording. */
#include "veyra_vk.h"
#include <stdio.h>
#include <stdlib.h>
#include <errno.h>

int main(int argc, char **argv) {
    if (argc < 2 || argc > 3) {
        fprintf(stderr, "Use veyra_vulkan frame.ppm [tick]\n");
        return 1;
    }
    char *end = NULL;
    errno = 0;
    unsigned long tick = argc == 3 ? strtoul(argv[2], &end, 10) : 0;
    if (argc == 3 && (errno || end == argv[2] || *end || tick > vgp_recorded_count())) {
        fprintf(stderr, "Tick outside the recorded range.\n");
        return 1;
    }
    vgp_options options;
    vgp_layout size;
    vgp_defaults(&options);
    if (vgp_measure(&options, &size) != VGP_OK)
        return 2;
    FILE *f = fopen("art.bin", "rb");
    if (!f) {
        fprintf(stderr, "Run from the directory that holds art.bin.\n");
        return 2;
    }
    uint8_t *art = malloc((size_t)size.artwork);
    int ok = art && fread(art, 1, (size_t)size.artwork, f) == size.artwork && fgetc(f) == EOF;
    fclose(f);
    vgp_game *game = NULL;
    vgp_vk *renderer = NULL;
    int status = ok ? vgp_open(&game, &options, art, (size_t)size.artwork) : VGP_ARTWORK;
    if (!status)
        status = vgp_vk_open(&renderer, art, (size_t)size.artwork, 0);
    free(art);
    for (uint32_t i = 0; !status && i < tick; i++)
        status = vgp_step(game, vgp_recorded_command(i));
    const uint8_t *image = NULL;
    if (!status)
        status = vgp_vk_draw(renderer, game, &image);
    if (!status) {
        const vgp_vk_info *info = vgp_vk_stats(renderer);
        fprintf(stderr, "%s, %u by %u, %u draw calls, %llu bytes allocated\n", info->device, size.width,
                size.height, info->calls, (unsigned long long)info->bytes);
        f = fopen(argv[1], "wbx");
        if (!f) {
            perror("Choose a new output file");
            status = 1;
        } else {
            if (fprintf(f, "P6\n%u %u\n255\n", size.width, size.height) < 0)
                status = 1;
            for (size_t i = 0; !status && i < (size_t)size.width * size.height; i++)
                if (fwrite(image + i * 4, 1, 3, f) != 3)
                    status = 1;
            if (fclose(f))
                status = 1;
        }
    } else
        fprintf(stderr, "Veyra Vulkan status %d. Check the Vulkan device, game and resource limits.\n",
                status);
    vgp_vk_close(renderer);
    vgp_close(game);
    return status ? 3 : 0;
}
