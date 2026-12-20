# Horse rendering lab

Run `npm run dev:horse-sandbox -- --port 5189` and open [the lab](http://localhost:5189/horse-sandbox.html). The same page is available from the regular BrainRacer dev server. `npm run build:horse-sandbox` creates a self-contained site in `dist-horse-sandbox`. Serve that directory and open `horse-sandbox.html`. Both models, the renderer, and the styles are served locally. This 3D tool uses Three.js and WebGL 2 and runs independently of Number Ranch.

On a controller, steer with the left stick or D-pad and push forward or back to ride. Hold A or the right trigger to gallop. Two Players assigns the first two connected controllers in browser order to the left and right views. The two riders and the wild herd share one pasture. Keyboard controls are WASD plus Shift for P1 and arrows plus Ctrl for P2. Touch controls drive P1.

The pasture camera follows each rider's heading. Its inclination is measured up from the ground, so 90° looks straight down. Zoom sets each view's vertical span in normalized horse lengths. The default is 20. Moving the render-resolution slider changes the paired views' shared WebGL buffer. The readout shows the actual buffer size and the scale relative to CSS pixels. Use **Settings** to expand the viewport. That changes the rendering workload.

Enable **Inspect model**, then choose a gait and drag the horse to orbit. Scroll to adjust close-up distance. The inspection angle is lowered so the legs are readable. The imported models use their source colors in inspection and the shared herd palette in the pasture. The pasture supports standing, walking, trotting, and galloping. Wild horses choose their own headings and gaits. Setting the animation rate to Frozen holds the last pose while movement continues.

## Assets and animation

| Horse | Triangles per horse | Gaits in the lab |
| --- | ---: | --- |
| Field 168 | 168 | Procedural hip, knee, neck, head, and tail motion |
| Field 300 | 300 | Procedural motion with a fuller leg cross-section, separate hooves, and a blaze |
| KernelCAD Horse | 620 | Procedural motion using the 11 original articulated pivots |
| Quaternius Animated Horse | 2,182 | Source idle, walk, and gallop clips plus a procedural diagonal trot on the source rig |

Both vendor models are available as GLBs under CC0. The lab and Number Ranch use the same renderer and models in `shared/horse-renderer`. The downloaded models, catalog links, clip lists, and rig details are in [asset credits](../shared/horse-renderer/assets/credits.md). KernelCAD's GLB contains joints and vertex colors. Quaternius's GLB includes 26 named animation clips. The two Field meshes were made for this lab.

## What the metrics count

Each selected model uses one instanced geometry and material. At load time the lab samples 16 poses per gait into a shared half-float texture holding positions and normals. At runtime each horse picks its pose independently. Instance data provides the color palette, marking pattern, and proportions. Lowering the animation rate reduces pose sampling cadence while riders, wild movement, and the camera continue updating each rendered frame. Scenery uses four instanced batches. Ground shadows use a soft instanced footprint with no shadow-map pass. Labels use the 2D overlay and skip overlaps.

FPS and frame time report the average browser animation-frame interval over roughly half a second. Triangles and WebGL draw calls sum both views in split-screen. Counts reflect submitted geometry, including instances that fall outside a view, and exclude the 2D overlay. Geometry and texture counts come from the renderer. The asset-memory estimate includes retained vertex and index buffers, instance buffers, and the pose texture. It excludes framebuffers, browser and driver overhead, temporary asset loading allocations, and 2D canvas memory.

## Desktop measurements

Edge on an RTX 3060 Laptop GPU, with a 1600 × 900 browser viewport and an 864 × 444 render buffer. Two players, 50 wild horses, 55°, 20 horse lengths, 15 Hz animation, and 65% scenery. Shadows and labels were enabled.

| Horse | Submitted triangles per frame | Draw calls | Estimated asset memory |
| --- | ---: | ---: | ---: |
| Field 168 | 74,552 | 14 | 879 KB |
| Field 300 | 88,280 | 14 | 1.3 MB |
| KernelCAD | 121,560 | 14 | 2.5 MB |
| Quaternius | 284,008 | 14 | 5.7 MB |

The four models all rendered around 56 FPS on this desktop. The sample ranged from 55 to 63 FPS, so the frame timing could not distinguish the models on this GPU. With 200 wild horses, Field 168 submitted 128,552 triangles per frame and Quaternius submitted 942,208. For Field 168 at 200, removing scenery and contact shadows reduced submission to 84,256 triangles and four calls. Switching from 0.75× to 0.5× cut the total rendered pixels by about 56%.

At the 20-length view, Field 168 kept the ears, mane, tail, and gait readable. Field 300's hooves and blaze were clearest when zoomed in. KernelCAD's shape, saddle, and blaze gave it the most readable detail per triangle in the pasture. Quaternius had the most natural silhouette and motion in close-up, where its extra geometry was visible. Field 168 is the first candidate for large herds on the ONN, with KernelCAD as the next comparison when detail matters. The shared pose atlas kept the draw-call and texture counts the same across the four models.

## ONN Android TV comparison

1. Serve the standalone build over HTTPS and open it in a browser with WebGL 2 and Gamepad API support. Use a trusted HTTPS origin or localhost for gamepad access. Connect both pads and press a button on each after opening the page.
2. With settings visible, select **Two players** and **50 wild horses**. Set 55°, 20 lengths, 0.75× resolution, 15 Hz animation, and 65% scenery. Enable shadows and labels. Record the output size, ONN model, and browser version.
3. After each model loads, give it a few seconds to settle. Ride and steer both horses for 30 seconds. Record FPS and frame-time ranges and note which silhouettes, colors, and gait changes are legible from the TV viewing distance.
4. Repeat with 200 wild horses for headroom. To identify a bottleneck, change one setting per run. Try render resolution at 0.5×, then disable shadows or labels, reduce scenery, and compare 15 Hz with 30 Hz. Keep the viewport layout the same across runs.
5. The initial target is at least 30 FPS (33.3 ms average frame time or lower) in two-player mode with at least 50 wild horses, with enough image detail to read the silhouettes and gait changes.

The physical ONN and physical two-controller checks are pending. Browser automation exercises the touch controls and a simulated standard second gamepad.
