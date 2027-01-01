/* Timing and regression host for a compiled game. No graphics window.
 * Every measurement advances to a different tick. The timed region ends
 * only when either returned frame can be read in host memory. */
#define _POSIX_C_SOURCE 200809L
#include "veyra_vk.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <inttypes.h>

#define REQUIRE(test)                                                                                      \
    do {                                                                                                   \
        if (!(test)) {                                                                                     \
            fprintf(stderr, "Failure at line %d: %s\n", __LINE__, #test);                                  \
            exit(1);                                                                                       \
        }                                                                                                  \
    } while (0)
#define CHECK(call)                                                                                        \
    do {                                                                                                   \
        int result_ = (call);                                                                              \
        if (result_) {                                                                                     \
            fprintf(stderr, "Line %d %s returned %d\n", __LINE__, #call, result_);                         \
            exit(1);                                                                                       \
        }                                                                                                  \
    } while (0)

static double now(void) {
    struct timespec t;
    REQUIRE(!clock_gettime(CLOCK_MONOTONIC, &t));
    return t.tv_sec * 1000.0 + t.tv_nsec / 1e6;
}
static uint32_t digest(const uint32_t *image, size_t pixels) {
    uint32_t hash = UINT32_C(2166136261);
    for (size_t i = 0; i < pixels; i++)
        hash = (hash ^ image[i]) * UINT32_C(16777619);
    return hash;
}
static void dump(const char *name, const uint8_t *pixels, size_t bytes) {
    FILE *file = fopen(name, "wb");
    REQUIRE(file && fwrite(pixels, 1, bytes, file) == bytes);
    REQUIRE(fclose(file) == 0);
}
static void render(vgp_vk *r, vgp_game *game, int series, int order, const char *name) {
    const vgp_layout *layout = vgp_size(game);
    const int tick = vgp_read(game)->tick;
    size_t count = (size_t)layout->width * layout->height;
    const uint32_t *ref = NULL;
    const uint8_t *pixels = NULL;
    double ms[2] = {0};
    for (int j = 0; j < 2; j++) {
        int pass = (order + j) & 1;
        double t = now();
        if (pass)
            CHECK(vgp_vk_draw(r, game, &pixels));
        else
            ref = vgp_pixels(game);
        ms[pass] = now() - t;
    }
    REQUIRE(pixels && ref && vgp_read(game)->tick == tick);
    if (series < 0)
        return;
    uint64_t error = 0;
    uint32_t changed = 0, above = 0, peak = 0;
    for (size_t i = 0; i < count; i++) {
        uint32_t local = 0;
        REQUIRE(pixels[4 * i + 3] == 255 && (ref[i] >> 24) == 255);
        for (int j = 0; j < 3; j++) {
            uint32_t diff = (uint32_t)abs((int)pixels[i * 4 + j] - ((int)(ref[i] >> (16 - j * 8)) & 255));
            error += diff;
            if (local < diff)
                local = diff;
        }
        if (local)
            changed++;
        if (local > 3)
            above++;
        if (peak < local)
            peak = local;
    }
    const vgp_vk_info *info = vgp_vk_stats(r);
    printf("{\"test\":\"%s\",\"tick\":%d,\"width\":%u,\"height\":%u,\"cpu\":%.8f,\"gpu\":%.8f,"
           "\"order\":%d,\"changed\":%u,\"above\":%u,\"peak\":%u,\"mae\":%.8f,\"bytes\":%" PRIu64 ","
           "\"calls\":%u,\"triangles\":%u,\"cpuFrame\":\"%08x\"}\n",
           name ? name : "measure", tick, layout->width, layout->height, ms[0], ms[1], order & 1, changed,
           above, peak, (double)error / (3 * count), info->bytes, info->calls, info->triangles,
           digest(ref, count));
    if (name && series == 0) {
        char path[100];
        snprintf(path, sizeof path, "%s-gpu.rgba", name);
        dump(path, pixels, count * 4);
        uint8_t *rgba = malloc(count * 4);
        REQUIRE(rgba);
        CHECK(vgp_copy(game, rgba, count * 4, layout->width * 4, VGP_RGBA8));
        snprintf(path, sizeof path, "%s-cpu.rgba", name);
        dump(path, rgba, count * 4);
        free(rgba);
    }
}
static void advance(vgp_game *game, uint32_t to) {
    for (uint32_t i = (uint32_t)vgp_read(game)->tick; i < to; i++)
        CHECK(vgp_step(game, vgp_recorded_command(i)));
}
int main(int argc, char **argv) {
    int rounds = argc > 1 ? atoi(argv[1]) : 21;
    int width = argc > 2 ? atoi(argv[2]) : 960;
    int height = argc > 3 ? atoi(argv[3]) : 540;
    int launch = argc > 4 ? atoi(argv[4]) : 0;
    vgp_options options;
    vgp_defaults(&options);
    REQUIRE(rounds >= 3 && rounds <= 49 && width >= 320 && height >= 300 && width <= 4096 &&
            height <= 4096);
    /* 4K RGBA plus reference depth, light map, host and stage data. */
    options.max_bytes = UINT64_C(128) * 1024 * 1024;
    options.max_width = (uint32_t)width;
    options.max_height = (uint32_t)height;
    vgp_layout shape;
    CHECK(vgp_measure(&options, &shape));
    const size_t bytes = (size_t)shape.artwork;
    unsigned char *art = malloc(bytes);
    FILE *file = fopen("art.bin", "rb");
    REQUIRE(file && bytes > 0 && art && fread(art, 1, bytes, file) == bytes && fgetc(file) == EOF);
    fclose(file);
    vgp_game *game = NULL;
    CHECK(vgp_open(&game, &options, art, bytes));
    vgp_vk *r = NULL;
    art[bytes - 1] ^= 1;
    REQUIRE(vgp_vk_open(&r, art, bytes, 0) == VGP_ARTWORK && !r);
    art[bytes - 1] ^= 1;
    double begin = now();
    CHECK(vgp_vk_open(&r, art, bytes, 0));
    double startup = now() - begin;
    const vgp_vk_info *info = vgp_vk_stats(r);
    uint64_t fixed = info->bytes;
    printf("{\"startup\":%.6f,\"api\":%u,\"baseBytes\":%" PRIu64 ",\"art\":%zu,\"project\":\"%s\"}\n",
           startup, info->api, fixed, bytes, vgp_project());
    fprintf(stderr, "Veyra Vulkan device: %s\n", info->device);
    REQUIRE(vgp_vk_draw(NULL, game, NULL) == VGP_INVALID);
    const uint8_t *pixels = (const uint8_t *)1;
    REQUIRE(vgp_vk_draw(NULL, game, &pixels) == VGP_INVALID && !pixels);
    uint32_t total = vgp_recorded_count();
    REQUIRE(total > (uint32_t)(rounds + 10));
    render(r, game, 0, launch, "start");
    for (int n = 1; n <= 6; n++) {
        advance(game, (uint32_t)n);
        render(r, game, -1, n + launch, NULL);
    }
    for (int i = 0; i < rounds; i++) {
        advance(game, 6 + (total - 7) * (i + 1) / (rounds + 1));
        render(r, game, i + 1, i + launch, NULL);
    }
    advance(game, total);
    CHECK(vgp_verify(game));
    render(r, game, 0, launch, "end");
    CHECK(vgp_viewport(game, 390, 844));
    render(r, game, 0, launch + 1, "portrait");
    CHECK(vgp_viewport(game, 844, 390));
    render(r, game, 0, launch + 2, "wide");
    CHECK(vgp_viewport(game, 0, 0));
    render(r, game, 1, launch, "restored");
    CHECK(vgp_verify(game));
    size_t n = (size_t)shape.width * shape.height;
    uint32_t before = digest(vgp_pixels(game), n);
    uint64_t peak = info->peak, frames = info->frames;
    REQUIRE(peak <= info->budget && frames == (uint32_t)(rounds + 11));
    vgp_vk_close(r);
    r = NULL;
    if (launch == 0) {
        REQUIRE(vgp_vk_open(&r, art, bytes, 1) == VGP_LIMIT && !r);
        CHECK(vgp_vk_open(&r, art, bytes, fixed + 1024 * 512));
        pixels = (const uint8_t *)1;
        REQUIRE(vgp_vk_draw(r, game, &pixels) == VGP_LIMIT && !pixels);
        REQUIRE(vgp_vk_stats(r)->bytes == fixed);
        REQUIRE(digest(vgp_pixels(game), n) == before);
        CHECK(vgp_viewport(game, 160, 96));
        CHECK(vgp_vk_draw(r, game, &pixels));
        REQUIRE(pixels && vgp_vk_stats(r)->bytes <= fixed + 1024 * 512);
        CHECK(vgp_viewport(game, 0, 0));
        REQUIRE(digest(vgp_pixels(game), n) == before);
        CHECK(vgp_verify(game));
        vgp_vk_close(r);
    }
    printf("{\"peakBytes\":%" PRIu64 ",\"frames\":%" PRIu64 ",\"won\":true,\"recovered\":%s}\n", peak,
           frames, launch == 0 ? "true" : "false");
    free(art);
    vgp_close(game);
    return 0;
}
