// Narrow, self-contained WebAssembly boundary for ufbx 0.25.0. The host
// creates a new instance per document and releases it after conversion.
// No filesystem, network, imports or pointers from the FBX reach the host.
#include <ufbx.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>

#define EX(name) __attribute__((export_name(name)))
#define MiB (1024u * 1024u)
#define PTR(p) ((uint32_t)(uintptr_t)(p))

static ufbx_scene *scene;
static ufbx_baked_anim *clip;
static uint32_t info[32];
static float numbers[32];
static uint32_t *indices;
static float *channel;
static unsigned used_triangles, used_parts, used_vertices;

typedef struct {
    float pos[3], normal[3], uv[2], color[4], weight[8];
    uint16_t joint[8];
} Corner;
_Static_assert(sizeof(Corner) == 96, "unexpected vertex layout");
static Corner *corners;

EX("metadata") uint32_t *metadata(void) { return info; }
EX("values") float *values(void) { return numbers; }
EX("reserve") void *reserve(unsigned bytes) {
    return bytes && bytes <= 10*MiB ? malloc(bytes) : NULL;
}
static void name_of(ufbx_string s) {
    info[16] = PTR(s.data);
    info[17] = s.length > 255 ? 255 : (uint32_t)s.length;
}
EX("load") int load_scene(uint8_t *data, uint32_t size) {
    if (!data || !size || size>10*MiB || scene) return 1;
    ufbx_load_opts opts = {0};
    opts.file_format = UFBX_FILE_FORMAT_FBX;
    opts.temp_allocator.memory_limit = 32*MiB;
    opts.result_allocator.memory_limit = 48*MiB;
    opts.temp_allocator.allocation_limit = 500000;
    opts.result_allocator.allocation_limit = 500000;
    opts.node_depth_limit = 64;
    opts.load_external_files = false;
    opts.generate_missing_normals = true;
    opts.normalize_normals = true;
    opts.index_error_handling = UFBX_INDEX_ERROR_HANDLING_ABORT_LOADING;
    opts.geometry_transform_handling = UFBX_GEOMETRY_TRANSFORM_HANDLING_HELPER_NODES;
    opts.inherit_mode_handling = UFBX_INHERIT_MODE_HANDLING_HELPER_NODES;
    opts.space_conversion = UFBX_SPACE_CONVERSION_MODIFY_GEOMETRY;
    opts.target_axes = ufbx_axes_right_handed_y_up;
    opts.target_unit_meters = 1.0;
    ufbx_error e;
    scene = ufbx_load_memory(data, size, &opts, &e);
    free(data);
    if (!scene) return 2;
    if (!scene->meshes.count || scene->nodes.count > 256 ||
        scene->anim_stacks.count > 32 || scene->materials.count > 128) return 3;
    info[0] = scene->nodes.count;
    info[1] = scene->anim_stacks.count;
    info[2] = scene->metadata.version;
    info[3] = scene->metadata.ascii;
    info[4] = scene->blend_deformers.count;
    info[5] = scene->textures.count;
    numbers[0] = scene->settings.unit_meters;
    return 0;
}
static void vec(float *p, ufbx_vec3 v) {
    p[0] = (float)v.x;
    p[1] = (float)v.y;
    p[2] = (float)v.z;
}
static void quat(float *p, ufbx_quat q) {
    p[0] = (float)q.x;
    p[1] = (float)q.y;
    p[2] = (float)q.z;
    p[3] = (float)q.w;
}
static ufbx_skin_deformer *skin(ufbx_mesh *mesh) {
    return mesh->skin_deformers.count ? mesh->skin_deformers.data[0] : NULL;
}
EX("node") int get_node(unsigned index) {
    if (!scene || index >= scene->nodes.count) return 1;
    const ufbx_node *node = scene->nodes.data[index];
    const ufbx_transform t = node->local_transform;
    name_of(node->name);
    info[0] = node->parent ? node->parent->typed_id + 1u : 0u;
    info[1] = info[2] = info[3] = info[4] = info[5] = 0;
    vec(numbers, t.translation);
    quat(numbers+3, t.rotation);
    vec(numbers+7, t.scale);
    ufbx_mesh *mesh = node->mesh;
    if (!mesh || !node->visible || !mesh->num_triangles) return 0;
    if (mesh->skin_deformers.count > 1) return 4;
    if (mesh->num_triangles > 100000 || mesh->num_indices > 500000 ||
        mesh->max_face_triangles > 8192 || mesh->material_parts.count > 256) return 3;
    info[1] = mesh->material_parts.count;
    ufbx_skin_deformer *s = skin(mesh);
    if (s) {
        if (s->clusters.count > 128 || !s->clusters.count) return 4;
        // Some exporters select blended skinning with all blend factors
        // at zero. That special case is exactly a linear skin.
        for (size_t i = 0; i < s->vertices.count; i++)
            if (s->vertices.data[i].dq_weight != 0) return 4;
        info[2] = s->clusters.count;
        info[3] = s->max_weights_per_vertex;
    }
    info[4] = mesh->vertex_uv.exists;
    info[5] = mesh->vertex_color.exists;
    return 0;
}
EX("bone") int bone(unsigned index, unsigned joint) {
    if (!scene || index >= scene->nodes.count || !scene->nodes.data[index]->mesh) return 1;
    ufbx_skin_deformer *s = skin(scene->nodes.data[index]->mesh);
    if (!s || joint >= s->clusters.count) return 1;
    const ufbx_skin_cluster *c = s->clusters.data[joint];
    if (!c->bone_node) return 4;
    info[0] = c->bone_node->typed_id;
    for (unsigned col=0; col<4; col++) {
        vec(numbers + col*4, c->geometry_to_bone.cols[col]);
        numbers[col*4+3] = col==3 ? 1.0f : 0.0f;
    }
    return 0;
}
static void shading(ufbx_material *m) {
    info[6] = m ? m->typed_id+1 : 0;
    info[7] = info[8] = 0;
    if (!m) return;
    name_of(m->name);
    ufbx_material_map c = m->pbr.base_color;
    if (!c.has_value && !c.texture) c = m->fbx.diffuse_color;
    vec(numbers,c.value_vec3);
    numbers[3] = m->pbr.metalness.has_value ? m->pbr.metalness.value_real : 0;
    numbers[4] = m->pbr.roughness.has_value ? m->pbr.roughness.value_real : 0.85f;
    if (!c.has_value) numbers[0]=numbers[1]=numbers[2]=1.0f;
    if (c.texture && c.texture_enabled) {
        info[7] = PTR(c.texture->content.data);
        info[8] = c.texture->content.size;
    }
}

static int fill(Corner *v, ufbx_mesh *mesh, ufbx_skin_deformer *s, unsigned i) {
    vec(v->pos, ufbx_get_vertex_vec3(&mesh->vertex_position,i));
    if (!mesh->vertex_normal.exists) return 2;
    vec(v->normal, ufbx_get_vertex_vec3(&mesh->vertex_normal,i));
    if (mesh->vertex_uv.exists) {
        ufbx_vec2 uv = ufbx_get_vertex_vec2(&mesh->vertex_uv,i);
        v->uv[0] = uv.x;
        v->uv[1] = 1.0 - uv.y;
    }
    if (mesh->vertex_color.exists) {
        ufbx_vec4 c = ufbx_get_vertex_vec4(&mesh->vertex_color,i);
        v->color[0] = c.x; v->color[1] = c.y;
        v->color[2] = c.z; v->color[3] = c.w;
    }
    if (s) {
        uint32_t p = mesh->vertex_indices.data[i];
        if (p >= s->vertices.count) return 4;
        ufbx_skin_vertex src = s->vertices.data[p];
        uint32_t n = src.num_weights < 8 ? src.num_weights : 8;
        if (n && (src.weight_begin >= s->weights.count ||
            n > s->weights.count - src.weight_begin)) return 4;
        double sum = 0.0;
        for (uint32_t j=0; j<n; j++) {
            ufbx_skin_weight w = s->weights.data[src.weight_begin+j];
            if (w.cluster_index >= s->clusters.count || !isfinite(w.weight) || w.weight < 0) return 4;
            sum += w.weight;
            v->joint[j] = w.weight > 0 ? w.cluster_index : 0;
            v->weight[j] = (float)w.weight;
        }
        if (sum>0) {
            for (uint32_t j=0; j<n; j++) v->weight[j] /= sum;
        } else {
            // Keep unweighted vertices rigid in their mesh node's space.
            v->joint[0] = (uint16_t)s->clusters.count;
            v->weight[0] = 1.0f;
            info[4] = 1;
        }
    }
    return 0;
}

static void clear_geometry(void) {
    free(indices); free(corners);
    indices = NULL; corners = NULL;
}
EX("part") int part(unsigned index,unsigned part) {
    if (!scene || index >= scene->nodes.count) return 1;
    const ufbx_node *node = scene->nodes.data[index];
    ufbx_mesh *mesh = node->mesh;
    if (!mesh || part >= mesh->material_parts.count) return 1;
    ufbx_mesh_part seg = mesh->material_parts.data[part];
    clear_geometry();
    info[0] = info[1] = info[2] = info[3] = info[4] = 0;
    if (!seg.num_triangles) return 0;
    if (++used_parts>256 || seg.num_triangles > 100000-used_triangles) return 3;
    used_triangles += seg.num_triangles;
    size_t cap = 3*seg.num_triangles;
    indices = malloc(cap*sizeof(uint32_t));
    corners = calloc(cap,sizeof(Corner));
    if (!indices || !corners) return 3;
    size_t count = 0;
    for (size_t i=0; i<seg.face_indices.count; i++) {
        ufbx_face face = mesh->faces.data[seg.face_indices.data[i]];
        if (face.num_indices<3) continue;
        if (face.num_indices-2>(cap-count)/3) return 2;
        uint32_t added = ufbx_triangulate_face(indices+count,cap-count,mesh,face);
        if (added> (cap-count)/3) return 2;
        count += added*3;
    }
    if (!count) return 2;
    ufbx_skin_deformer *s = skin(mesh);
    for (size_t i=0; i<count; i++) {
        if (indices[i]>=mesh->num_indices) return 2;
        int result=fill(corners+i,mesh,s,indices[i]);
        if (result) return result;
    }
    ufbx_vertex_stream stream = {corners,count,sizeof(Corner)};
    ufbx_allocator_opts limits={0};
    limits.memory_limit=20*MiB;
    ufbx_error err;
    size_t stored=ufbx_generate_indices(&stream,1,indices,count,&limits,&err);
    if (!stored || stored>160000-used_vertices) return 3;
    used_vertices+=stored;
    info[0]=stored;
    info[1]=PTR(corners);
    info[2]=count;
    info[3]=PTR(indices);
    shading(seg.index<node->materials.count?node->materials.data[seg.index]:NULL);
    return 0;
}

EX("animation") int animation(unsigned index, unsigned rate) {
    if (rate != 30 && rate != 60 && rate != 120) return 1;
    if (!scene || index>=scene->anim_stacks.count) return 1;
    clear_geometry();
    if (clip) {ufbx_free_baked_anim(clip);clip=NULL;}
    ufbx_anim_stack *stack=scene->anim_stacks.data[index];
    ufbx_bake_opts options={0};
    options.temp_allocator.memory_limit=16*MiB;
    options.result_allocator.memory_limit=16*MiB;
    options.resample_rate=rate;
    options.maximum_sample_rate=120;
    options.max_keyframe_segments=4096;
    options.trim_start_time=true;
    options.key_reduction_enabled=true;
    options.key_reduction_rotation=true;
    ufbx_error err;
    clip=ufbx_bake_anim(scene,stack->anim,&options,&err);
    if (!clip || clip->nodes.count>256) return 5;
    info[0]=clip->nodes.count;
    name_of(stack->name);
    numbers[0]=(float)clip->playback_duration;
    numbers[1]=(float)clip->key_time_min;
    return 0;
}
EX("track") int track(unsigned index, unsigned mode) {
    if (!clip || index>=clip->nodes.count || mode>2) return 1;
    const ufbx_baked_node *n=&clip->nodes.data[index];
    bool rotate=mode==1;
    const ufbx_baked_vec3_list list=mode==0?n->translation_keys:n->scale_keys;
    size_t count=rotate?n->rotation_keys.count:list.count;
    if (count>65536) return 5;
    free(channel);
    channel=NULL;
    info[0]=n->typed_id;
    info[1]=count;
    if (!count) return 0;
    size_t width=rotate?5:4;
    channel=malloc(width*count*sizeof(float));
    if (!channel) return 3;
    info[2]=PTR(channel);
    double base=clip->key_time_min<0?clip->key_time_min:0;
    for (size_t i=0;i<count;i++) {
        float *dst=channel+i*width;
        if (rotate) {
            const ufbx_baked_quat *q=&n->rotation_keys.data[i];
            dst[0]=(float)(q->time-base);
            quat(dst+1,q->value);
        } else {
            const ufbx_baked_vec3 *p=&list.data[i];
            dst[0]=(float)(p->time-base);
            vec(dst+1,p->value);
        }
    }
    return 0;
}
