/** Painted views from the Faery Tale starting clearing. */
export const FAERY_ROOM_SCENES = [
  { id: 'lantern-bridge', name: 'Lantern Bridge', effect: 'motes',
    view: '((velvety blue hour after sunset, open grassy village green in the foreground:1.25)), a little arched stone footbridge on the left and a friendly storybook watchtower on the right in the middle distance, each with glowing amber lanterns, pastel navy blue hills and sage grass, an airy open sky' },
  { id: 'rainy-crossing', name: 'Rainy Crossing', effect: 'rain',
    view: '((soft steady rain, cool gray overcast sky, visible silver rain streaks:1.3)), wet storybook village green with a small arched stone bridge and a round slate-roofed tower in the middle distance, amber light in a single window, soft blue fog, shallow puddles on the smooth grassy foreground' },
  { id: 'moonlit-tower', name: 'Moonlit Tower', effect: 'motes',
    view: '((nighttime, indigo sky, bright white ivory crescent and stars:1.25)), moonlit lilac hills and a little round storybook tower behind a low humpback footbridge, silver reflections in the narrow stream, broad flat periwinkle grass clearing in front, pools of gentle blue shadow' },
  { id: 'morning-dew', name: 'Morning Dew', effect: 'motes',
    view: 'rosy peach dawn behind a cream stone tower and tiny wooden bridge, soft apple-green meadow, clusters of dew-bright bluebells at the far edges, low peach fog catching sunbeams' },
  { id: 'firefly-wood', name: 'Firefly Wood', effect: 'motes',
    view: 'friendly deep teal woodland with arching oak branches, a tiny ruined tower and old mossy bridge through a break in the trees, dark green fern clearing and scattered warm firefly lights' },
  { id: 'sunbeam-ruins', name: 'Sunbeam Ruins', effect: 'motes',
    view: 'sunbeams from the upper left across a pale ivy-covered tower ruin and a weathered stone footbridge, pale moss and warm sandstone, bright leaves framing a wide open green clearing' },
  { id: 'snow-lanterns', name: 'Snow Lanterns', effect: 'snow',
    view: 'soft blue winter twilight, tiny golden lanterns along a stone bridge, a snowy round tower with a plum-red roof, deep blue firs and a gentle lavender snowfield in front, lightly falling snow' },
  { id: 'autumn-ribbon', name: 'Autumn Ribbon', effect: 'motes',
    view: 'low golden afternoon light behind copper and orange trees, a mossy bridge over a narrow ribbon of blue water, a little stone tower on a hill, muted olive lawn visible in front' },
  { id: 'misty-falls', name: 'Misty Falls', effect: 'motes',
    view: 'a small aquamarine waterfall behind a curved stone bridge, an old rounded tower on the opposite bank, pale sunlit spray below the falls, smooth dark sage lawn in front' },
  { id: 'rainbow-bank', name: 'Rainbow Bank', effect: 'motes',
    view: 'soft rainbow emerging from parting rain clouds above a squat tower and stone bridge in the distance, pale wet mint meadow, coral pink flowers at the edges, bright reflections in a few small puddles' },
  { id: 'starlit-pond', name: 'Starlit Pond', effect: 'motes',
    view: 'quiet pond reflecting a star-filled deep blue sky, a little wooden bridge and a distant tower with one golden window, round lily pads, a soft purple grassy bank in front under indigo light' },
  { id: 'candlelit-garden', name: 'Candlelit Garden', effect: 'motes',
    view: 'storybook walled garden at dusk, little copper lanterns on a stone footbridge and a round rose-colored tower, simple violet hedges and a smooth dusky moss-green lawn, pockets of candlelight' },
] as const;

export type FaeryRoomScene = typeof FAERY_ROOM_SCENES[number];

export const faeryRoomSceneKey = (id: FaeryRoomScene['id']): string => `ws:bg:faery-room:${id}`;

export const DEFAULT_FAERY_ROOM_SCENE: FaeryRoomScene['id'] = 'lantern-bridge';
