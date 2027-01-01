// Independent numerical check. This executable never reads the generated
// GLB. Native ufbx directly evaluates a scene and skin in double precision,
// with the unit and axis conversion held on the root node.
#include "ufbx.h"
#include <stdio.h>
#include <stdlib.h>
#include <math.h>

static int positions(ufbx_scene *scene) {
    int count=0;
    putchar('[');
    for (size_t i=0;i<scene->nodes.count;i++) {
        ufbx_node *node=scene->nodes.data[i];
        ufbx_mesh *mesh=node->mesh;
        if (!mesh || !node->visible || !mesh->num_triangles) continue;
        if (mesh->num_indices>4096) return 5;
        for (size_t j=0;j<mesh->num_indices;j++) {
            ufbx_vec3 p=ufbx_get_vertex_vec3(&mesh->skinned_position,j);
            if (mesh->skinned_is_local)
                p=ufbx_transform_position(&node->geometry_to_world,p);
            if (count++) putchar(',');
            printf("[%.16g,%.16g,%.16g]",p.x,p.y,p.z);
        }
    }
    putchar(']');
    return 0;
}
int main(int argc,char **argv) {
    if (argc!=2) return 2;
    ufbx_load_opts opts={0};
    opts.file_format=UFBX_FILE_FORMAT_FBX;
    opts.target_axes=ufbx_axes_right_handed_y_up;
    opts.target_unit_meters=1.0;
    opts.evaluate_skinning=true;
    opts.load_external_files=false;
    opts.temp_allocator.memory_limit=32<<20;
    opts.result_allocator.memory_limit=48<<20;
    ufbx_scene *world=ufbx_load_file(argv[1],&opts,NULL);
    if (!world || world->anim_stacks.count>16) return 3;
    printf("[{\"t\":0,\"clip\":-1,\"points\":");
    if (positions(world)) return 5;
    putchar('}');
    for (size_t i=0;i<world->anim_stacks.count;i++) {
        ufbx_anim_stack *clip=world->anim_stacks.data[i];
        ufbx_evaluate_opts eval={0};
        eval.evaluate_skinning=true;
        for (unsigned step=0;step<=128;step++) {
            double elapsed=(clip->time_end-clip->time_begin)*step/128.0;
            ufbx_scene *pose=ufbx_evaluate_scene(world,clip->anim,clip->time_begin+elapsed,&eval,NULL);
            if (!pose) return 4;
            printf(",{\"t\":%.16g,\"clip\":%zu,\"points\":",elapsed,i);
            if (positions(pose)) return 5;
            putchar('}');
            ufbx_free_scene(pose);
        }
    }
    puts("]");
    ufbx_free_scene(world);
    return 0;
}
