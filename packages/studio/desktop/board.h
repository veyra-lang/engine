/* A board owns its frame. Do not retain frame pointers across reset/free.
 * The generated game header declares vy_* if you also need the raw VM. */
#ifndef VEYRA_BOARD_H
#define VEYRA_BOARD_H

#include <stdint.h>
#include <stddef.h>

#ifdef __cplusplus
extern "C" {
#endif

typedef struct vg_game vg_game;

typedef struct {
    int32_t layer, row;
    uint32_t color;
    double x, y, x2, y2, width, height, radius;
    double angle, alpha, value, strokeWidth, glow, shadow;
} vg_shape;

/* Shared tick selection for the portable renderer and Quartz. Sprite
 * metadata is per layer, so vg_shape and the public frame ABI stay fixed. */
typedef struct {
    int columns, rows, first, count, ticks, mode;
    int left, top, right, bottom;
} vg_sheet;
typedef struct {
    double src[4], dst[4];
} vg_slice;

static inline int vg_sprite_cell(const vg_sheet *s, int tick, double value) {
    if (s->count <= 1 || s->ticks < 1)
        return s->first;
    int n = tick > 0 ? tick / s->ticks : 0;
    if (s->mode == 3)
        n = !(value > 0) ? 0 : value >= s->count ? s->count - 1 : (int)value;
    else if (s->mode == 2) {
        int span = (s->count - 1) * 2;
        n %= span;
        if (n >= s->count)
            n = span - n;
    } else if (s->mode == 1)
        n = n >= s->count ? s->count - 1 : n;
    else
        n %= s->count;
    return s->first + n;
}
static inline vg_slice vg_sprite_axis(int origin, int size, double target, int start, int end) {
    double scale = target < start + end && start + end ? target / (start + end) : 1;
    double first = start * scale, last = target - end * scale;
    const double u = (double)origin;
    vg_slice axis = {{u, u + start, u + size - end, u + size},
                     {0, first, last < first ? first : last, target}};
    return axis;
}
static inline void vg_sprite_layout(const vg_sheet *sheet, int tick, const vg_shape *s, int width,
                                    int height, vg_slice *x, vg_slice *y) {
    int cell = vg_sprite_cell(sheet, tick, s->value);
    int columns = sheet->columns > 0 ? sheet->columns : 1;
    int w = width / columns, h = height / (sheet->rows > 0 ? sheet->rows : 1);
    *x = vg_sprite_axis((cell % columns) * w, w, s->width, sheet->left, sheet->right);
    *y = vg_sprite_axis((cell / columns) * h, h, s->height, sheet->top, sheet->bottom);
}

typedef struct {
    int32_t kind, tick, serial;
    uint32_t seed;
    double x, y, dx, dy, value, age;
} vg_event;

/* Scene nodes are ordered parent first, like engine/scene. Positions are
 * already in world space. A board game has nodeCount == 0. */
typedef struct {
    float x, y, z;
    int32_t enabled, active;
} vg_node;

enum { VG_RUNNING = 0, VG_WON = 1, VG_LOST = 2 };
typedef struct {
    int32_t tick, result, width, height, hz;
    int32_t shapeCount, eventCount, valueCount;
    const vg_shape *shapes;
    const vg_event *events;
    const double *values;
    int32_t nodeCount;
    const vg_node *nodes;
} vg_frame;

/* Fixed, per-instance C storage. Excludes stack frames, artwork, graphics
 * resources, host objects and allocator overhead. */
size_t vg_simulation_bytes(void);
size_t vg_board_bytes(void);
vg_game *vg_create(void);
int vg_reset(vg_game *game);
int vg_step(vg_game *game, int32_t command);
int vg_status(const vg_game *game);
const vg_frame *vg_read(vg_game *game);
void vg_free(vg_game *game);

/* Ten action bits followed by the presence, contact and position of a
 * pointer. u and v are relative to the project rectangle, from 0 to 1. */
int32_t vg_command(uint32_t actions, int pointer, int down, double u, double v);
uint32_t vg_recorded_count(void);
int32_t vg_recorded_command(uint32_t tick);
/* -1 no recording, 0 exact match, 1 time or result, 2 count, 3+i value i. */
int vg_verify(const vg_frame *frame);
/* Same status as vg_verify. On mismatch, report only the first differing
 * field. Its ID is owned by the program and flags are 0 or 1. No match
 * detail is available for a null frame, no recording or a successful run. */
typedef struct {
    const char *field;
    double expected, actual;
} vg_difference;
int vg_verify_detail(const vg_frame *frame, vg_difference *detail);
const char *vg_metadata(void);

#ifdef __cplusplus
}
#endif
#endif
