/* Optional cross-check against a system LZ4 library. The caller supplies
   the source bytes, dictionary and generated block in that order. */
#include <lz4.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static int size_arg(const char *s) {
    char *end = NULL;
    const long value = strtol(s, &end, 10);
    if (!end || *end || value < 0 || value > (8 << 20)) exit(2);
    return (int)value;
}

static char *chunk(int n) {
    char *p = malloc(n ? (size_t)n : 1);
    if (!p || fread(p, 1, (size_t)n, stdin) != (size_t)n) exit(3);
    return p;
}
int main(int argc, char **argv) {
    if (argc == 1) {
        puts(LZ4_versionString());
        return 0;
    }
    if (argc != 4) return 2;
    const int n = size_arg(argv[1]), prefix = size_arg(argv[2]), size = size_arg(argv[3]);
    char *raw = chunk(n), *dict = chunk(prefix), *block = chunk(size);
    const int bound = LZ4_compressBound(n);
    char *output = malloc((size_t)bound);
    LZ4_stream_t *stream = LZ4_createStream();
    if (!output || !stream || getchar() != EOF) return 4;
    int count = LZ4_decompress_safe_usingDict(block, output, size, n, dict, prefix);
    if (count != n || memcmp(raw, output, (size_t)n)) return 5;
    if (prefix) LZ4_loadDict(stream, dict, prefix);
    count = LZ4_compress_fast_continue(stream, raw, output, n, bound, 1);
    if (!count || fwrite(output, 1, (size_t)count, stdout) != (size_t)count) return 6;
    LZ4_freeStream(stream);
    free(output);
    free(block);
    free(dict);
    free(raw);
    return 0;
}
