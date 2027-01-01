/* Portable, opt-in Vulkan 1.0 renderer for the native Game ABI.
 * One submission per frame. Geometry and textures share the exported
 * 40-byte vertex stream / RGBA buffer. Only poses and frame uniforms
 * change between ticks. The C renderer is always available separately. */
#include "veyra_vk.h"
#include "port_config.h"
#include "display.h"

#if !IS_STAGE
int vgp_vk_open(vgp_vk **out, const void *art, size_t bytes, uint64_t limit) {
    (void)art;
    (void)bytes;
    (void)limit;
    if (!out)
        return VGP_INVALID;
    *out = NULL;
    return VGP_VK_UNAVAILABLE;
}
int vgp_vk_draw(vgp_vk *r, vgp_game *game, const uint8_t **rgba) {
    (void)r;
    (void)game;
    if (rgba)
        *rgba = NULL;
    return VGP_VK_UNAVAILABLE;
}
const vgp_vk_info *vgp_vk_stats(const vgp_vk *r) {
    (void)r;
    return NULL;
}
void vgp_vk_close(vgp_vk *r) {
    (void)r;
}
#else

#include <vulkan/vulkan.h>
#include "scene-render.h"
#include "shaders.h"

typedef struct {
    float x, y, z, w;
} Quad;
typedef struct {
    Quad center, right, up, eye, east, north, light, dimensions;
    Quad sky, horizon, sun, surface, accent;
    StageBank banks[18];
} Uniforms;
typedef struct {
    Quad x, y, z, origin, glow;
    uint32_t image[4];
} Instance;
_Static_assert(sizeof(Uniforms) == 496 && sizeof(Instance) == 96, "Shader layout mismatch");
_Static_assert(sizeof(Vertex) == 40 && offsetof(Vertex, part) == 36 && SHADOW == 480,
               "Stage layout mismatch");

typedef struct {
    VkDeviceMemory handle;
    VkDeviceSize size;
    void *mapped;
    int coherent;
} Memory;
typedef struct {
    VkBuffer buffer;
    Memory mem;
} Buffer;
typedef struct {
    VkImage image;
    VkImageView view;
    Memory mem;
} Attachment;
typedef struct {
    Attachment color, depth;
    Buffer pixels;
    VkFramebuffer framebuffer;
    uint32_t width, height;
} Surface;
enum { LIGHT_PASS, WATER_PASS, SOLID_PASS, BLEND_PASS, PASSES };

struct vgp_vk {
    VkInstance instance;
    VkPhysicalDevice physical;
    VkPhysicalDeviceMemoryProperties memory;
    VkDevice device;
    VkQueue queue;
    uint32_t family, vertices;
    int translucent, failed;
    VkDescriptorPool descriptors;
    VkDescriptorSetLayout setLayout;
    VkDescriptorSet set;
    VkPipelineLayout layout;
    VkRenderPass lightPass, mainPass;
    VkPipeline pipelines[PASSES];
    VkSampler sampler;
    VkCommandPool pool;
    VkCommandBuffer command;
    VkFence fence;
    Buffer art, uniforms, poses;
    Attachment shadow;
    VkFramebuffer shadowBuffer;
    Surface surface;
    vgp_vk_info info;
    float radius[PART_COUNT];
};

static int vkFailure(vgp_vk *r, VkResult result) {
    r->info.last_vk_result = (int32_t)result;
    if (result == VK_ERROR_DEVICE_LOST)
        r->failed = 1;
    if (result == VK_ERROR_OUT_OF_DEVICE_MEMORY || result == VK_ERROR_OUT_OF_HOST_MEMORY)
        return VGP_MEMORY;
    if (result == VK_ERROR_INCOMPATIBLE_DRIVER || result == VK_ERROR_EXTENSION_NOT_PRESENT ||
        result == VK_ERROR_FEATURE_NOT_PRESENT || result == VK_ERROR_FORMAT_NOT_SUPPORTED)
        return VGP_VK_UNAVAILABLE;
    return VGP_VK_FAILURE;
}
#define VK_TRY(x)                                                                                          \
    do {                                                                                                   \
        VkResult result_ = (x);                                                                            \
        if (result_ != VK_SUCCESS)                                                                         \
            return vkFailure(r, result_);                                                                  \
    } while (0)
#define TRY(x)                                                                                             \
    do {                                                                                                   \
        int status_ = (x);                                                                                 \
        if (status_ != VGP_OK)                                                                             \
            return status_;                                                                                \
    } while (0)

static int extension(VkPhysicalDevice gpu, const char *name) {
    VkExtensionProperties p[512];
    uint32_t count = 512;
    VkResult status = gpu ? vkEnumerateDeviceExtensionProperties(gpu, NULL, &count, p)
                          : vkEnumerateInstanceExtensionProperties(NULL, &count, p);
    if (status != VK_SUCCESS && status != VK_INCOMPLETE)
        return 0;
    for (uint32_t i = 0; i < count; i++)
        if (!strcmp(p[i].extensionName, name))
            return 1;
    return 0;
}

static int openDevice(vgp_vk *r) {
    const char *ext[2];
    uint32_t n = 0;
    VkInstanceCreateFlags flags = 0;
#ifdef VK_KHR_PORTABILITY_ENUMERATION_EXTENSION_NAME
    if (extension(NULL, VK_KHR_PORTABILITY_ENUMERATION_EXTENSION_NAME)) {
        flags |= VK_INSTANCE_CREATE_ENUMERATE_PORTABILITY_BIT_KHR;
        ext[n++] = VK_KHR_PORTABILITY_ENUMERATION_EXTENSION_NAME;
    }
#endif
    if (extension(NULL, "VK_KHR_get_physical_device_properties2"))
        ext[n++] = "VK_KHR_get_physical_device_properties2";
    const VkApplicationInfo app = {.sType = VK_STRUCTURE_TYPE_APPLICATION_INFO,
                                   .pApplicationName = "Veyra native stage",
                                   .pEngineName = "Veyra",
                                   .apiVersion = VK_API_VERSION_1_0};
    const VkInstanceCreateInfo ci = {.sType = VK_STRUCTURE_TYPE_INSTANCE_CREATE_INFO,
                                     .flags = flags,
                                     .pApplicationInfo = &app,
                                     .enabledExtensionCount = n,
                                     .ppEnabledExtensionNames = ext};
    VK_TRY(vkCreateInstance(&ci, NULL, &r->instance));
    VkPhysicalDevice devices[32];
    n = 32;
    VkResult found = vkEnumeratePhysicalDevices(r->instance, &n, devices);
    if (found != VK_SUCCESS && found != VK_INCOMPLETE)
        return vkFailure(r, found);
    int preferred = 0;
    for (uint32_t i = 0; i < n; i++) {
        VkPhysicalDevice gpu = devices[i];
        VkPhysicalDeviceProperties p;
        VkFormatProperties d, c;
        vkGetPhysicalDeviceProperties(gpu, &p);
        vkGetPhysicalDeviceFormatProperties(gpu, VK_FORMAT_D32_SFLOAT, &d);
        vkGetPhysicalDeviceFormatProperties(gpu, VK_FORMAT_R8G8B8A8_UNORM, &c);
        const VkFormatFeatureFlags need =
            VK_FORMAT_FEATURE_DEPTH_STENCIL_ATTACHMENT_BIT | VK_FORMAT_FEATURE_SAMPLED_IMAGE_BIT;
        if ((d.optimalTilingFeatures & need) != need ||
            !(c.optimalTilingFeatures & VK_FORMAT_FEATURE_COLOR_ATTACHMENT_BLEND_BIT) ||
            p.limits.maxStorageBufferRange < ART_LENGTH ||
            p.limits.maxStorageBufferRange < sizeof(Instance) * PART_COUNT)
            continue;
        int rank = p.deviceType == VK_PHYSICAL_DEVICE_TYPE_DISCRETE_GPU     ? 3
                   : p.deviceType == VK_PHYSICAL_DEVICE_TYPE_INTEGRATED_GPU ? 2
                                                                            : 1;
        if (rank <= preferred)
            continue;
        VkQueueFamilyProperties q[64];
        uint32_t count = 64;
        vkGetPhysicalDeviceQueueFamilyProperties(gpu, &count, q);
        for (uint32_t j = 0; j < count; j++)
            if (q[j].queueCount && (q[j].queueFlags & VK_QUEUE_GRAPHICS_BIT)) {
                preferred = rank;
                r->physical = gpu;
                r->family = j;
                memcpy(r->info.device, p.deviceName, sizeof r->info.device - 1);
                r->info.api = p.apiVersion;
                break;
            }
    }
    if (!r->physical)
        return VGP_VK_UNAVAILABLE;
    const char *portability = "VK_KHR_portability_subset";
    const float priority = 1.0f;
    VkDeviceQueueCreateInfo q = {.sType = VK_STRUCTURE_TYPE_DEVICE_QUEUE_CREATE_INFO,
                                 .queueFamilyIndex = r->family,
                                 .queueCount = 1,
                                 .pQueuePriorities = &priority};
    VkDeviceCreateInfo dc = {.sType = VK_STRUCTURE_TYPE_DEVICE_CREATE_INFO,
                             .queueCreateInfoCount = 1,
                             .pQueueCreateInfos = &q,
                             .enabledExtensionCount = extension(r->physical, portability) ? 1 : 0,
                             .ppEnabledExtensionNames = &portability};
    VK_TRY(vkCreateDevice(r->physical, &dc, NULL, &r->device));
    vkGetDeviceQueue(r->device, r->family, 0, &r->queue);
    vkGetPhysicalDeviceMemoryProperties(r->physical, &r->memory);
    VkCommandPoolCreateInfo pool = {.sType = VK_STRUCTURE_TYPE_COMMAND_POOL_CREATE_INFO,
                                    .queueFamilyIndex = r->family,
                                    .flags = VK_COMMAND_POOL_CREATE_RESET_COMMAND_BUFFER_BIT};
    VK_TRY(vkCreateCommandPool(r->device, &pool, NULL, &r->pool));
    VkCommandBufferAllocateInfo cb = {.sType = VK_STRUCTURE_TYPE_COMMAND_BUFFER_ALLOCATE_INFO,
                                      .commandPool = r->pool,
                                      .level = VK_COMMAND_BUFFER_LEVEL_PRIMARY,
                                      .commandBufferCount = 1};
    VK_TRY(vkAllocateCommandBuffers(r->device, &cb, &r->command));
    VkFenceCreateInfo fence = {.sType = VK_STRUCTURE_TYPE_FENCE_CREATE_INFO};
    VK_TRY(vkCreateFence(r->device, &fence, NULL, &r->fence));
    return VGP_OK;
}

static int allocate(vgp_vk *r, Memory *m, VkMemoryRequirements req, int host) {
    if (req.size > r->info.budget - r->info.bytes)
        return VGP_LIMIT;
    uint32_t selected = UINT32_MAX, best = 0;
    for (uint32_t i = 0; i < r->memory.memoryTypeCount; i++) {
        if (!(req.memoryTypeBits & (1u << i)))
            continue;
        VkMemoryPropertyFlags f = r->memory.memoryTypes[i].propertyFlags;
        if (host && !(f & VK_MEMORY_PROPERTY_HOST_VISIBLE_BIT))
            continue;
        if (f & VK_MEMORY_PROPERTY_LAZILY_ALLOCATED_BIT)
            continue;
        uint32_t score = 1;
        if (host) {
            if (f & VK_MEMORY_PROPERTY_HOST_COHERENT_BIT)
                score += 4;
            if (host == 2 && (f & VK_MEMORY_PROPERTY_HOST_CACHED_BIT))
                score += 8;
        }
        if (f & VK_MEMORY_PROPERTY_DEVICE_LOCAL_BIT)
            score++;
        if (score > best) {
            best = score;
            selected = i;
        }
    }
    if (selected == UINT32_MAX)
        return VGP_VK_UNAVAILABLE;
    VkMemoryAllocateInfo a = {.sType = VK_STRUCTURE_TYPE_MEMORY_ALLOCATE_INFO,
                              .allocationSize = req.size,
                              .memoryTypeIndex = selected};
    VK_TRY(vkAllocateMemory(r->device, &a, NULL, &m->handle));
    m->size = req.size;
    r->info.bytes += req.size;
    if (r->info.bytes > r->info.peak)
        r->info.peak = r->info.bytes;
    m->coherent = !!(r->memory.memoryTypes[selected].propertyFlags & VK_MEMORY_PROPERTY_HOST_COHERENT_BIT);
    return VGP_OK;
}
static void releaseMemory(vgp_vk *r, Memory *m) {
    if (!m->handle)
        return;
    if (m->mapped)
        vkUnmapMemory(r->device, m->handle);
    vkFreeMemory(r->device, m->handle, NULL);
    r->info.bytes -= m->size;
    *m = (Memory){0};
}
static int syncMemory(vgp_vk *r, Memory *m, int read) {
    if (m->coherent)
        return VGP_OK;
    const VkMappedMemoryRange range = {.sType = VK_STRUCTURE_TYPE_MAPPED_MEMORY_RANGE,
                                       .memory = m->handle,
                                       .offset = 0,
                                       .size = VK_WHOLE_SIZE};
    VK_TRY(read ? vkInvalidateMappedMemoryRanges(r->device, 1, &range)
                : vkFlushMappedMemoryRanges(r->device, 1, &range));
    return VGP_OK;
}
static int makeBuffer(vgp_vk *r, Buffer *b, VkDeviceSize size, VkBufferUsageFlags usage) {
    const VkBufferCreateInfo info = {.sType = VK_STRUCTURE_TYPE_BUFFER_CREATE_INFO,
                                     .size = size,
                                     .usage = usage,
                                     .sharingMode = VK_SHARING_MODE_EXCLUSIVE};
    VK_TRY(vkCreateBuffer(r->device, &info, NULL, &b->buffer));
    VkMemoryRequirements req;
    vkGetBufferMemoryRequirements(r->device, b->buffer, &req);
    TRY(allocate(r, &b->mem, req, usage == VK_BUFFER_USAGE_TRANSFER_DST_BIT ? 2 : 1));
    VK_TRY(vkBindBufferMemory(r->device, b->buffer, b->mem.handle, 0));
    VK_TRY(vkMapMemory(r->device, b->mem.handle, 0, VK_WHOLE_SIZE, 0, &b->mem.mapped));
    return VGP_OK;
}
static void releaseBuffer(vgp_vk *r, Buffer *b) {
    if (b->buffer)
        vkDestroyBuffer(r->device, b->buffer, NULL);
    releaseMemory(r, &b->mem);
    *b = (Buffer){0};
}
static int attachment(vgp_vk *r, Attachment *a, uint32_t w, uint32_t h, int type) {
    const VkFormat format = type ? VK_FORMAT_D32_SFLOAT : VK_FORMAT_R8G8B8A8_UNORM;
    const VkImageUsageFlags usage =
        type ? (VK_IMAGE_USAGE_DEPTH_STENCIL_ATTACHMENT_BIT | (type == 2 ? VK_IMAGE_USAGE_SAMPLED_BIT : 0))
             : (VK_IMAGE_USAGE_COLOR_ATTACHMENT_BIT | VK_IMAGE_USAGE_TRANSFER_SRC_BIT);
    VkImageCreateInfo info = {.sType = VK_STRUCTURE_TYPE_IMAGE_CREATE_INFO,
                              .imageType = VK_IMAGE_TYPE_2D,
                              .format = format,
                              .extent = {w, h, 1},
                              .mipLevels = 1,
                              .arrayLayers = 1,
                              .samples = VK_SAMPLE_COUNT_1_BIT,
                              .tiling = VK_IMAGE_TILING_OPTIMAL,
                              .usage = usage,
                              .sharingMode = VK_SHARING_MODE_EXCLUSIVE,
                              .initialLayout = VK_IMAGE_LAYOUT_UNDEFINED};
    VK_TRY(vkCreateImage(r->device, &info, NULL, &a->image));
    VkMemoryRequirements req;
    vkGetImageMemoryRequirements(r->device, a->image, &req);
    TRY(allocate(r, &a->mem, req, 0));
    VK_TRY(vkBindImageMemory(r->device, a->image, a->mem.handle, 0));
    VkImageViewCreateInfo view = {
        .sType = VK_STRUCTURE_TYPE_IMAGE_VIEW_CREATE_INFO,
        .image = a->image,
        .viewType = VK_IMAGE_VIEW_TYPE_2D,
        .format = format,
        .subresourceRange = {type ? VK_IMAGE_ASPECT_DEPTH_BIT : VK_IMAGE_ASPECT_COLOR_BIT, 0, 1, 0, 1}};
    VK_TRY(vkCreateImageView(r->device, &view, NULL, &a->view));
    return VGP_OK;
}
static void releaseAttachment(vgp_vk *r, Attachment *a) {
    if (a->view)
        vkDestroyImageView(r->device, a->view, NULL);
    if (a->image)
        vkDestroyImage(r->device, a->image, NULL);
    releaseMemory(r, &a->mem);
    *a = (Attachment){0};
}

static int renderPass(vgp_vk *r, int shadow) {
    const VkAttachmentDescription color = {.format = VK_FORMAT_R8G8B8A8_UNORM,
                                           .samples = VK_SAMPLE_COUNT_1_BIT,
                                           .loadOp = VK_ATTACHMENT_LOAD_OP_CLEAR,
                                           .storeOp = VK_ATTACHMENT_STORE_OP_STORE,
                                           .stencilLoadOp = VK_ATTACHMENT_LOAD_OP_DONT_CARE,
                                           .stencilStoreOp = VK_ATTACHMENT_STORE_OP_DONT_CARE,
                                           .initialLayout = VK_IMAGE_LAYOUT_UNDEFINED,
                                           .finalLayout = VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL};
    const VkAttachmentDescription depth = {
        .format = VK_FORMAT_D32_SFLOAT,
        .samples = VK_SAMPLE_COUNT_1_BIT,
        .loadOp = VK_ATTACHMENT_LOAD_OP_CLEAR,
        .storeOp = shadow ? VK_ATTACHMENT_STORE_OP_STORE : VK_ATTACHMENT_STORE_OP_DONT_CARE,
        .stencilLoadOp = VK_ATTACHMENT_LOAD_OP_DONT_CARE,
        .stencilStoreOp = VK_ATTACHMENT_STORE_OP_DONT_CARE,
        .initialLayout = VK_IMAGE_LAYOUT_UNDEFINED,
        .finalLayout = shadow ? VK_IMAGE_LAYOUT_DEPTH_STENCIL_READ_ONLY_OPTIMAL
                              : VK_IMAGE_LAYOUT_DEPTH_STENCIL_ATTACHMENT_OPTIMAL};
    const VkAttachmentDescription all[] = {color, depth};
    const VkAttachmentReference c = {0, VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL};
    const VkAttachmentReference z = {shadow ? 0u : 1u, VK_IMAGE_LAYOUT_DEPTH_STENCIL_ATTACHMENT_OPTIMAL};
    const VkSubpassDescription sub = {.pipelineBindPoint = VK_PIPELINE_BIND_POINT_GRAPHICS,
                                      .colorAttachmentCount = shadow ? 0u : 1u,
                                      .pColorAttachments = shadow ? NULL : &c,
                                      .pDepthStencilAttachment = &z};
    const VkPipelineStageFlags tests =
        VK_PIPELINE_STAGE_EARLY_FRAGMENT_TESTS_BIT | VK_PIPELINE_STAGE_LATE_FRAGMENT_TESTS_BIT;
    const VkSubpassDependency deps[] = {
        {.srcSubpass = VK_SUBPASS_EXTERNAL,
         .dstSubpass = 0,
         .srcStageMask = VK_PIPELINE_STAGE_TOP_OF_PIPE_BIT,
         .dstStageMask = tests | VK_PIPELINE_STAGE_COLOR_ATTACHMENT_OUTPUT_BIT,
         .dstAccessMask = VK_ACCESS_COLOR_ATTACHMENT_WRITE_BIT | VK_ACCESS_COLOR_ATTACHMENT_READ_BIT |
                          VK_ACCESS_DEPTH_STENCIL_ATTACHMENT_READ_BIT |
                          VK_ACCESS_DEPTH_STENCIL_ATTACHMENT_WRITE_BIT},
        {.srcSubpass = 0,
         .dstSubpass = VK_SUBPASS_EXTERNAL,
         .srcStageMask = shadow ? tests : VK_PIPELINE_STAGE_COLOR_ATTACHMENT_OUTPUT_BIT,
         .dstStageMask = shadow ? VK_PIPELINE_STAGE_FRAGMENT_SHADER_BIT : VK_PIPELINE_STAGE_TRANSFER_BIT,
         .srcAccessMask =
             shadow ? VK_ACCESS_DEPTH_STENCIL_ATTACHMENT_WRITE_BIT : VK_ACCESS_COLOR_ATTACHMENT_WRITE_BIT,
         .dstAccessMask = shadow ? VK_ACCESS_SHADER_READ_BIT : VK_ACCESS_TRANSFER_READ_BIT}};
    const VkRenderPassCreateInfo info = {.sType = VK_STRUCTURE_TYPE_RENDER_PASS_CREATE_INFO,
                                         .attachmentCount = shadow ? 1u : 2u,
                                         .pAttachments = shadow ? &depth : all,
                                         .subpassCount = 1,
                                         .pSubpasses = &sub,
                                         .dependencyCount = 2,
                                         .pDependencies = deps};
    VK_TRY(vkCreateRenderPass(r->device, &info, NULL, shadow ? &r->lightPass : &r->mainPass));
    return VGP_OK;
}

static int frameBuffer(vgp_vk *r, VkFramebuffer *out, VkRenderPass pass, uint32_t w, uint32_t h,
                       VkImageView color, VkImageView depth) {
    const VkImageView views[] = {color, depth};
    const VkFramebufferCreateInfo info = {.sType = VK_STRUCTURE_TYPE_FRAMEBUFFER_CREATE_INFO,
                                          .renderPass = pass,
                                          .attachmentCount = color ? 2u : 1u,
                                          .pAttachments = color ? views : views + 1,
                                          .width = w,
                                          .height = h,
                                          .layers = 1};
    VK_TRY(vkCreateFramebuffer(r->device, &info, NULL, out));
    return VGP_OK;
}
static void releaseSurface(vgp_vk *r) {
    Surface *s = &r->surface;
    if (s->framebuffer)
        vkDestroyFramebuffer(r->device, s->framebuffer, NULL);
    releaseAttachment(r, &s->depth);
    releaseAttachment(r, &s->color);
    releaseBuffer(r, &s->pixels);
    *s = (Surface){0};
}
static int resize(vgp_vk *r, uint32_t w, uint32_t h) {
    Surface *s = &r->surface;
    if (s->width == w && s->height == h)
        return VGP_OK;
    if (!w || !h || w > 4096 || h > 4096)
        return VGP_LIMIT;
    // The preceding draw waited on the fence. Free the old attachments
    // first, so resizing never needs a double framebuffer budget.
    releaseSurface(r);
    TRY(attachment(r, &s->color, w, h, 0));
    TRY(attachment(r, &s->depth, w, h, 1));
    TRY(makeBuffer(r, &s->pixels, (VkDeviceSize)w * h * 4, VK_BUFFER_USAGE_TRANSFER_DST_BIT));
    TRY(frameBuffer(r, &s->framebuffer, r->mainPass, w, h, s->color.view, s->depth.view));
    s->width = w;
    s->height = h;
    return VGP_OK;
}

static int bindings(vgp_vk *r) {
    const VkShaderStageFlags both = VK_SHADER_STAGE_VERTEX_BIT | VK_SHADER_STAGE_FRAGMENT_BIT;
    const VkDescriptorSetLayoutBinding fields[] = {
        {0, VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER, 1, both, NULL},
        {1, VK_DESCRIPTOR_TYPE_STORAGE_BUFFER, 1, both, NULL},
        {2, VK_DESCRIPTOR_TYPE_STORAGE_BUFFER, 1, VK_SHADER_STAGE_FRAGMENT_BIT, NULL},
        {3, VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER, 1, VK_SHADER_STAGE_FRAGMENT_BIT, NULL},
    };
    VkDescriptorSetLayoutCreateInfo ci = {.sType = VK_STRUCTURE_TYPE_DESCRIPTOR_SET_LAYOUT_CREATE_INFO,
                                          .bindingCount = 4,
                                          .pBindings = fields};
    VK_TRY(vkCreateDescriptorSetLayout(r->device, &ci, NULL, &r->setLayout));
    const VkPushConstantRange params = {VK_SHADER_STAGE_VERTEX_BIT, 0, sizeof(uint32_t)};
    VkPipelineLayoutCreateInfo pl = {.sType = VK_STRUCTURE_TYPE_PIPELINE_LAYOUT_CREATE_INFO,
                                     .setLayoutCount = 1,
                                     .pSetLayouts = &r->setLayout,
                                     .pushConstantRangeCount = 1,
                                     .pPushConstantRanges = &params};
    VK_TRY(vkCreatePipelineLayout(r->device, &pl, NULL, &r->layout));
    const VkDescriptorPoolSize sizes[] = {{VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER, 1},
                                          {VK_DESCRIPTOR_TYPE_STORAGE_BUFFER, 2},
                                          {VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER, 1}};
    VkDescriptorPoolCreateInfo dc = {.sType = VK_STRUCTURE_TYPE_DESCRIPTOR_POOL_CREATE_INFO,
                                     .maxSets = 1,
                                     .poolSizeCount = 3,
                                     .pPoolSizes = sizes};
    VK_TRY(vkCreateDescriptorPool(r->device, &dc, NULL, &r->descriptors));
    VkDescriptorSetAllocateInfo ds = {.sType = VK_STRUCTURE_TYPE_DESCRIPTOR_SET_ALLOCATE_INFO,
                                      .descriptorPool = r->descriptors,
                                      .descriptorSetCount = 1,
                                      .pSetLayouts = &r->setLayout};
    VK_TRY(vkAllocateDescriptorSets(r->device, &ds, &r->set));
    const VkSamplerCreateInfo sc = {.sType = VK_STRUCTURE_TYPE_SAMPLER_CREATE_INFO,
                                    .magFilter = VK_FILTER_NEAREST,
                                    .minFilter = VK_FILTER_NEAREST,
                                    .mipmapMode = VK_SAMPLER_MIPMAP_MODE_NEAREST,
                                    .addressModeU = VK_SAMPLER_ADDRESS_MODE_CLAMP_TO_EDGE,
                                    .addressModeV = VK_SAMPLER_ADDRESS_MODE_CLAMP_TO_EDGE,
                                    .addressModeW = VK_SAMPLER_ADDRESS_MODE_CLAMP_TO_EDGE,
                                    .maxLod = 0};
    VK_TRY(vkCreateSampler(r->device, &sc, NULL, &r->sampler));
    const VkDescriptorBufferInfo buffers[] = {{r->uniforms.buffer, 0, sizeof(Uniforms)},
                                              {r->poses.buffer, 0, sizeof(Instance) * PART_COUNT},
                                              {r->art.buffer, 0, ART_LENGTH}};
    const VkDescriptorImageInfo image = {r->sampler, r->shadow.view,
                                         VK_IMAGE_LAYOUT_DEPTH_STENCIL_READ_ONLY_OPTIMAL};
    VkWriteDescriptorSet writes[4];
    for (uint32_t i = 0; i < 4; i++)
        writes[i] = (VkWriteDescriptorSet){.sType = VK_STRUCTURE_TYPE_WRITE_DESCRIPTOR_SET,
                                           .dstSet = r->set,
                                           .dstBinding = i,
                                           .descriptorCount = 1,
                                           .descriptorType = fields[i].descriptorType,
                                           .pBufferInfo = i < 3 ? buffers + i : NULL,
                                           .pImageInfo = i == 3 ? &image : NULL};
    vkUpdateDescriptorSets(r->device, 4, writes, 0, NULL);
    return VGP_OK;
}

static int pipeline(vgp_vk *r, int pass, const VkShaderModule *modules) {
    const int water = pass == WATER_PASS, shadow = pass == LIGHT_PASS;
    const VkPipelineShaderStageCreateInfo stages[] = {
        {.sType = VK_STRUCTURE_TYPE_PIPELINE_SHADER_STAGE_CREATE_INFO,
         .stage = VK_SHADER_STAGE_VERTEX_BIT,
         .module = modules[water ? 3 : 0],
         .pName = "main"},
        {.sType = VK_STRUCTURE_TYPE_PIPELINE_SHADER_STAGE_CREATE_INFO,
         .stage = VK_SHADER_STAGE_FRAGMENT_BIT,
         .module = modules[water    ? 4
                           : shadow ? 2
                                    : 1],
         .pName = "main"}};
    const VkVertexInputBindingDescription bind = {0, sizeof(Vertex), VK_VERTEX_INPUT_RATE_VERTEX};
    const VkVertexInputAttributeDescription attributes[] = {
        {0, 0, VK_FORMAT_R32G32B32_SFLOAT, offsetof(Vertex, p)},
        {1, 0, VK_FORMAT_R32G32B32_SFLOAT, offsetof(Vertex, n)},
        {2, 0, VK_FORMAT_R32G32_SFLOAT, offsetof(Vertex, u)},
        {3, 0, VK_FORMAT_R8G8B8A8_UNORM, offsetof(Vertex, rgba)},
        {4, 0, VK_FORMAT_R32_UINT, offsetof(Vertex, part)}};
    VkPipelineVertexInputStateCreateInfo input = {
        .sType = VK_STRUCTURE_TYPE_PIPELINE_VERTEX_INPUT_STATE_CREATE_INFO,
        .vertexBindingDescriptionCount = water ? 0u : 1u,
        .pVertexBindingDescriptions = water ? NULL : &bind,
        .vertexAttributeDescriptionCount = water ? 0u : 5u,
        .pVertexAttributeDescriptions = water ? NULL : attributes};
    VkPipelineInputAssemblyStateCreateInfo assembly = {
        .sType = VK_STRUCTURE_TYPE_PIPELINE_INPUT_ASSEMBLY_STATE_CREATE_INFO,
        .topology = VK_PRIMITIVE_TOPOLOGY_TRIANGLE_LIST};
    VkPipelineViewportStateCreateInfo screen = {.sType =
                                                    VK_STRUCTURE_TYPE_PIPELINE_VIEWPORT_STATE_CREATE_INFO,
                                                .viewportCount = 1,
                                                .scissorCount = 1};
    VkPipelineRasterizationStateCreateInfo raster = {
        .sType = VK_STRUCTURE_TYPE_PIPELINE_RASTERIZATION_STATE_CREATE_INFO,
        .polygonMode = VK_POLYGON_MODE_FILL,
        .cullMode = VK_CULL_MODE_NONE,
        .frontFace = VK_FRONT_FACE_COUNTER_CLOCKWISE,
        .lineWidth = 1};
    VkPipelineMultisampleStateCreateInfo ms = {.sType =
                                                   VK_STRUCTURE_TYPE_PIPELINE_MULTISAMPLE_STATE_CREATE_INFO,
                                               .rasterizationSamples = VK_SAMPLE_COUNT_1_BIT};
    VkPipelineDepthStencilStateCreateInfo depth = {
        .sType = VK_STRUCTURE_TYPE_PIPELINE_DEPTH_STENCIL_STATE_CREATE_INFO,
        .depthTestEnable = VK_TRUE,
        .depthWriteEnable = pass == BLEND_PASS ? VK_FALSE : VK_TRUE,
        .depthCompareOp = water ? VK_COMPARE_OP_ALWAYS : VK_COMPARE_OP_GREATER_OR_EQUAL};
    VkPipelineColorBlendAttachmentState mode = {.blendEnable = water ? VK_FALSE : VK_TRUE,
                                                .srcColorBlendFactor = VK_BLEND_FACTOR_SRC_ALPHA,
                                                .dstColorBlendFactor = VK_BLEND_FACTOR_ONE_MINUS_SRC_ALPHA,
                                                .colorBlendOp = VK_BLEND_OP_ADD,
                                                .srcAlphaBlendFactor = VK_BLEND_FACTOR_ZERO,
                                                .dstAlphaBlendFactor = VK_BLEND_FACTOR_ONE,
                                                .alphaBlendOp = VK_BLEND_OP_ADD,
                                                .colorWriteMask =
                                                    VK_COLOR_COMPONENT_R_BIT | VK_COLOR_COMPONENT_G_BIT |
                                                    VK_COLOR_COMPONENT_B_BIT | VK_COLOR_COMPONENT_A_BIT};
    VkPipelineColorBlendStateCreateInfo blend = {
        .sType = VK_STRUCTURE_TYPE_PIPELINE_COLOR_BLEND_STATE_CREATE_INFO,
        .attachmentCount = shadow ? 0u : 1u,
        .pAttachments = shadow ? NULL : &mode};
    VkDynamicState states[] = {VK_DYNAMIC_STATE_VIEWPORT, VK_DYNAMIC_STATE_SCISSOR};
    VkPipelineDynamicStateCreateInfo dynamic = {.sType =
                                                    VK_STRUCTURE_TYPE_PIPELINE_DYNAMIC_STATE_CREATE_INFO,
                                                .dynamicStateCount = 2,
                                                .pDynamicStates = states};
    VkGraphicsPipelineCreateInfo ci = {.sType = VK_STRUCTURE_TYPE_GRAPHICS_PIPELINE_CREATE_INFO,
                                       .stageCount = 2,
                                       .pStages = stages,
                                       .pVertexInputState = &input,
                                       .pInputAssemblyState = &assembly,
                                       .pViewportState = &screen,
                                       .pRasterizationState = &raster,
                                       .pMultisampleState = &ms,
                                       .pDepthStencilState = &depth,
                                       .pColorBlendState = &blend,
                                       .pDynamicState = &dynamic,
                                       .layout = r->layout,
                                       .renderPass = shadow ? r->lightPass : r->mainPass};
    VK_TRY(vkCreateGraphicsPipelines(r->device, VK_NULL_HANDLE, 1, &ci, NULL, &r->pipelines[pass]));
    return VGP_OK;
}
static int shaders(vgp_vk *r) {
    VkShaderModule modules[5] = {0};
    const uint32_t *data[] = {spv_world_vert, spv_world_frag, spv_shadow_frag, spv_sea_vert, spv_sea_frag};
    const size_t sizes[] = {sizeof spv_world_vert, sizeof spv_world_frag, sizeof spv_shadow_frag,
                            sizeof spv_sea_vert, sizeof spv_sea_frag};
    int result = VGP_OK;
    for (int i = 0; i < 5; i++) {
        const VkShaderModuleCreateInfo ci = {
            .sType = VK_STRUCTURE_TYPE_SHADER_MODULE_CREATE_INFO, .codeSize = sizes[i], .pCode = data[i]};
        VkResult status = vkCreateShaderModule(r->device, &ci, NULL, modules + i);
        if (status != VK_SUCCESS) {
            result = vkFailure(r, status);
            break;
        }
    }
    for (int pass = 0; pass < PASSES && result == VGP_OK; pass++)
        if (pass != BLEND_PASS || r->translucent)
            result = pipeline(r, pass, modules);
    for (int i = 0; i < 5; i++)
        if (modules[i])
            vkDestroyShaderModule(r->device, modules[i], NULL);
    return result;
}

// Check the original project fingerprint and every hardware-visible index
// once. Shader reads can then use the same compact art stream as the CPU.
static int verifyArt(vgp_vk *r, const uint8_t *art, size_t size) {
    if (!art || size != ART_LENGTH || size != VGP_ART_BYTES || size % 4 != 0)
        return VGP_ARTWORK;
    uint32_t check = UINT32_C(2166136261);
    for (size_t i = 0; i < size; i++)
        check = (check ^ art[i]) * UINT32_C(16777619);
    if (check != VGP_ART_CHECK)
        return VGP_ARTWORK;
    const uint16_t one = 1;
    if (*(const uint8_t *)&one != 1)
        return VGP_VK_UNAVAILABLE;
    for (int i = 0; i < PART_COUNT; i++) {
        const Part *p = parts + i;
        if (p->first < 0 || (unsigned)p->first != r->vertices || p->count < 0 || p->count % 3 ||
            (uint64_t)r->vertices + (unsigned)p->count > size / sizeof(Vertex) ||
            p->texture >= IMAGE_COUNT || p->texture < -1 || p->node < -1 ||
            (p->node >= 0 && (size_t)p->node >= sizeof objects / sizeof objects[0]))
            return VGP_ARTWORK;
        if (p->texture >= 0) {
            const Image *img = textures + p->texture;
            if (img->width <= 0 || img->height <= 0 || img->offset % 4 != 0 || img->offset > size ||
                (uint64_t)img->width * img->height > (size - img->offset) / 4)
                return VGP_ARTWORK;
        }
        r->translucent |= p->blend;
        for (int j = 0; j < p->count; j++) {
            Vertex src;
            memcpy(&src, art + sizeof(Vertex) * r->vertices, sizeof src);
            if (src.part != (uint32_t)i || !isfinite(src.u) || !isfinite(src.v) ||
                !isfinite(dot3(src.n, src.n)) || !isfinite(dot3(src.p, src.p)))
                return VGP_ARTWORK;
            r->radius[i] = fmaxf(r->radius[i], dot3(src.p, src.p));
            r->vertices++;
        }
        r->radius[i] = sqrtf(r->radius[i]);
    }
    return r->vertices ? VGP_OK : VGP_ARTWORK;
}
static Quad pack(V3 v, float w) {
    return (Quad){v.x, v.y, v.z, w};
}
static Quad pigment(Pixel p) {
    return (Quad){(p >> 16) & 255, (p >> 8) & 255, p & 255, 0};
}
static int updateFrame(vgp_vk *r, const vg_frame *frame) {
    const DrawContext canvas = {.width = (int)r->surface.width, .height = (int)r->surface.height};
    const StagePose state = stagePose(&canvas, frame);
    const View view = state.view, sun = state.sun;
    Uniforms *u = r->uniforms.mem.mapped;
    const int wet = camera.backdrop == 0 && !camera.side && view.eye.y > .01f;
    *u = (Uniforms){.center = pack(view.center, state.t),
                    .right = pack(view.right, view.scale),
                    .up = pack(view.up, sun.scale),
                    .eye = pack(view.eye, 0),
                    .east = pack(sun.right, 0),
                    .north = pack(sun.up, 0),
                    .light = pack(state.light, 0),
                    .dimensions = {(float)view.w, (float)view.h, (float)wet, (float)camera.backdrop},
                    .sky = pigment(camera.sky),
                    .horizon = pigment(camera.horizon),
                    .sun = pigment(camera.sun),
                    .surface = pigment(camera.surface),
                    .accent = pigment(camera.accent)};
    u->light.w = (float)stageBanks(frame, u->banks);
    Instance *poses = r->poses.mem.mapped;
    float farDistance = 64;
    for (int i = 0; i < PART_COUNT; i++) {
        const Part *p = &parts[i];
        Instance *v = &poses[i];
        Basis axes;
        V3 origin;
        if (!pose(frame, p, state.t, state.player, state.body, state.stride, state.speed, &axes, &origin)) {
            *v = (Instance){0};
            continue;
        }
        int framed = p->node >= 0 && objects[p->node].framed;
        *v = (Instance){.x = pack(axes.x, (float)framed),
                        .y = pack(axes.y, (float)p->blend),
                        .z = pack(axes.z, (float)p->unlit),
                        .origin = pack(origin, 1),
                        .glow = pack(p->emissive, p->cutoff)};
        if (p->texture >= 0) {
            const Image *tex = textures + p->texture;
            v->image[0] = tex->offset / 4;
            v->image[1] = (uint32_t)tex->width;
            v->image[2] = (uint32_t)tex->height;
            v->image[3] = (uint32_t)tex->wrapU | ((uint32_t)tex->wrapV << 16);
        }
        const V3 distance = minus(origin, view.center);
        const float stretch = sqrtf(dot3(axes.x, axes.x) + dot3(axes.y, axes.y) + dot3(axes.z, axes.z));
        const float farPart = sqrtf(dot3(distance, distance)) + r->radius[i] * stretch;
        if (!isfinite(farPart))
            return VGP_FAULT;
        farDistance = fmaxf(farDistance, farPart);
    }
    u->eye.w = .49f / farDistance;
    TRY(syncMemory(r, &r->uniforms.mem, 0));
    TRY(syncMemory(r, &r->poses.mem, 0));
    return VGP_OK;
}

static void beginView(vgp_vk *r, int shadow) {
    Surface *s = &r->surface;
    const uint32_t w = shadow ? SHADOW : s->width, h = shadow ? SHADOW : s->height;
    VkClearValue clears[2] = {{.color = {{0, 0, 0, 1}}}, {.depthStencil = {0, 0}}};
    VkRenderPassBeginInfo pass = {.sType = VK_STRUCTURE_TYPE_RENDER_PASS_BEGIN_INFO,
                                  .renderPass = shadow ? r->lightPass : r->mainPass,
                                  .framebuffer = shadow ? r->shadowBuffer : s->framebuffer,
                                  .renderArea = {{0, 0}, {w, h}},
                                  .clearValueCount = shadow ? 1u : 2u,
                                  .pClearValues = shadow ? clears + 1 : clears};
    vkCmdBeginRenderPass(r->command, &pass, VK_SUBPASS_CONTENTS_INLINE);
    const VkViewport viewport = {0, 0, (float)w, (float)h, 0, 1};
    vkCmdSetViewport(r->command, 0, 1, &viewport);
    vkCmdSetScissor(r->command, 0, 1, &pass.renderArea);
}
static void draw(vgp_vk *r, int pass) {
    vkCmdBindPipeline(r->command, VK_PIPELINE_BIND_POINT_GRAPHICS, r->pipelines[pass]);
    if (pass == WATER_PASS)
        vkCmdDraw(r->command, 3, 1, 0, 0);
    else {
        const uint32_t order = pass == LIGHT_PASS ? 0u : pass == SOLID_PASS ? 1u : 2u;
        vkCmdPushConstants(r->command, r->layout, VK_SHADER_STAGE_VERTEX_BIT, 0, sizeof order, &order);
        vkCmdDraw(r->command, r->vertices, 1, 0, 0);
    }
}
static int record(vgp_vk *r) {
    Surface *s = &r->surface;
    const VkCommandBuffer cmd = r->command;
    VK_TRY(vkResetCommandBuffer(cmd, 0));
    const VkCommandBufferBeginInfo begin = {.sType = VK_STRUCTURE_TYPE_COMMAND_BUFFER_BEGIN_INFO,
                                            .flags = VK_COMMAND_BUFFER_USAGE_ONE_TIME_SUBMIT_BIT};
    VK_TRY(vkBeginCommandBuffer(cmd, &begin));
    VkDeviceSize offset = 0;
    vkCmdBindVertexBuffers(cmd, 0, 1, &r->art.buffer, &offset);
    vkCmdBindDescriptorSets(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, r->layout, 0, 1, &r->set, 0, NULL);
    beginView(r, 1);
    draw(r, LIGHT_PASS);
    vkCmdEndRenderPass(cmd);
    beginView(r, 0);
    draw(r, WATER_PASS);
    draw(r, SOLID_PASS);
    if (r->translucent)
        draw(r, BLEND_PASS);
    vkCmdEndRenderPass(cmd);

    const VkBufferImageCopy copy = {.imageSubresource = {VK_IMAGE_ASPECT_COLOR_BIT, 0, 0, 1},
                                    .imageExtent = {s->width, s->height, 1}};
    vkCmdCopyImageToBuffer(cmd, s->color.image, VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL, s->pixels.buffer, 1,
                           &copy);
    const VkBufferMemoryBarrier ready = {.sType = VK_STRUCTURE_TYPE_BUFFER_MEMORY_BARRIER,
                                         .srcAccessMask = VK_ACCESS_TRANSFER_WRITE_BIT,
                                         .dstAccessMask = VK_ACCESS_HOST_READ_BIT,
                                         .srcQueueFamilyIndex = VK_QUEUE_FAMILY_IGNORED,
                                         .dstQueueFamilyIndex = VK_QUEUE_FAMILY_IGNORED,
                                         .buffer = s->pixels.buffer,
                                         .offset = 0,
                                         .size = VK_WHOLE_SIZE};
    vkCmdPipelineBarrier(cmd, VK_PIPELINE_STAGE_TRANSFER_BIT, VK_PIPELINE_STAGE_HOST_BIT, 0, 0, NULL, 1,
                         &ready, 0, NULL);
    VK_TRY(vkEndCommandBuffer(cmd));
    return VGP_OK;
}

static int initialize(vgp_vk *r, const uint8_t *art, size_t bytes) {
    TRY(verifyArt(r, art, bytes));
    TRY(openDevice(r));
    TRY(makeBuffer(r, &r->art, bytes,
                   VK_BUFFER_USAGE_VERTEX_BUFFER_BIT | VK_BUFFER_USAGE_STORAGE_BUFFER_BIT));
    memcpy(r->art.mem.mapped, art, bytes);
    TRY(syncMemory(r, &r->art.mem, 0));
    vkUnmapMemory(r->device, r->art.mem.handle);
    r->art.mem.mapped = NULL;
    TRY(makeBuffer(r, &r->uniforms, sizeof(Uniforms), VK_BUFFER_USAGE_UNIFORM_BUFFER_BIT));
    TRY(makeBuffer(r, &r->poses, sizeof(Instance) * PART_COUNT, VK_BUFFER_USAGE_STORAGE_BUFFER_BIT));
    TRY(attachment(r, &r->shadow, SHADOW, SHADOW, 2));
    TRY(renderPass(r, 1));
    TRY(renderPass(r, 0));
    TRY(frameBuffer(r, &r->shadowBuffer, r->lightPass, SHADOW, SHADOW, VK_NULL_HANDLE, r->shadow.view));
    TRY(bindings(r));
    return shaders(r);
}
int vgp_vk_open(vgp_vk **out, const void *art, size_t bytes, uint64_t limit) {
    if (!out)
        return VGP_INVALID;
    *out = NULL;
    if (strcmp(vgp_project(), VGP_PROJECT_HEX))
        return VGP_ARTWORK;
    vgp_vk *r = calloc(1, sizeof *r);
    if (!r)
        return VGP_MEMORY;
    r->info.budget = limit ? limit : UINT64_C(192) * 1024 * 1024;
    int result = initialize(r, art, bytes);
    if (result != VGP_OK) {
        vgp_vk_close(r);
        return result;
    }
    *out = r;
    return VGP_OK;
}
int vgp_vk_draw(vgp_vk *r, vgp_game *game, const uint8_t **rgba) {
    if (!rgba)
        return VGP_INVALID;
    *rgba = NULL;
    if (!r || !game)
        return VGP_INVALID;
    if (r->failed)
        return VGP_VK_FAILURE;
    const vg_frame *f = vgp_read(game);
    const vgp_layout *layout = vgp_size(game);
    if (!layout || !f || f->hz <= 0 || f->nodeCount < 0 ||
        (size_t)f->nodeCount != sizeof objects / sizeof objects[0])
        return VGP_FAULT;
    int sized = resize(r, layout->width, layout->height);
    if (sized != VGP_OK) {
        releaseSurface(r);
        return sized;
    }
    TRY(updateFrame(r, f));
    TRY(record(r));
    VK_TRY(vkResetFences(r->device, 1, &r->fence));
    const VkSubmitInfo submit = {
        .sType = VK_STRUCTURE_TYPE_SUBMIT_INFO, .commandBufferCount = 1, .pCommandBuffers = &r->command};
    VK_TRY(vkQueueSubmit(r->queue, 1, &submit, r->fence));
    VkResult wait = vkWaitForFences(r->device, 1, &r->fence, VK_TRUE, UINT64_MAX);
    if (wait != VK_SUCCESS) {
        r->failed = 1;
        return vkFailure(r, wait);
    }
    TRY(syncMemory(r, &r->surface.pixels.mem, 1));
    r->info.frames++;
    r->info.calls = r->translucent ? 4u : 3u;
    r->info.triangles = (r->vertices / 3) * (r->info.calls - 1) + 1;
    r->info.last_vk_result = VK_SUCCESS;
    *rgba = r->surface.pixels.mem.mapped;
    return VGP_OK;
}
const vgp_vk_info *vgp_vk_stats(const vgp_vk *r) {
    return r ? &r->info : NULL;
}
void vgp_vk_close(vgp_vk *r) {
    if (!r)
        return;
    VkDevice dev = r->device;
    if (dev) {
        vkDeviceWaitIdle(dev);
        if (r->fence)
            vkDestroyFence(dev, r->fence, NULL);
        if (r->pool)
            vkDestroyCommandPool(dev, r->pool, NULL);
        for (int i = 0; i < PASSES; i++)
            if (r->pipelines[i])
                vkDestroyPipeline(dev, r->pipelines[i], NULL);
        if (r->descriptors)
            vkDestroyDescriptorPool(dev, r->descriptors, NULL);
        if (r->layout)
            vkDestroyPipelineLayout(dev, r->layout, NULL);
        if (r->setLayout)
            vkDestroyDescriptorSetLayout(dev, r->setLayout, NULL);
        if (r->sampler)
            vkDestroySampler(dev, r->sampler, NULL);
        if (r->shadowBuffer)
            vkDestroyFramebuffer(dev, r->shadowBuffer, NULL);
        releaseSurface(r);
        releaseAttachment(r, &r->shadow);
        releaseBuffer(r, &r->poses);
        releaseBuffer(r, &r->uniforms);
        releaseBuffer(r, &r->art);
        if (r->lightPass)
            vkDestroyRenderPass(dev, r->lightPass, NULL);
        if (r->mainPass)
            vkDestroyRenderPass(dev, r->mainPass, NULL);
        vkDestroyDevice(dev, NULL);
    }
    if (r->instance)
        vkDestroyInstance(r->instance, NULL);
    free(r);
}
#endif
