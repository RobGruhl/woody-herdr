// Keeps the minecraft-options layout's backgrounds synced with the chosen
// Minecraft block backdrop (shared("mc.backdrop")) and appearance (dark =
// classic Options screen dark tiled blocks; light = Minecraft GUI container +
// Book & Quill). Invisible floating block.
import { View, div } from "gpui-kit";
import { settings, appHome, readTextFile, writeTextFile, shared, setShared, props } from "herdr";

const BACKDROPS = [
  {
    id: "dirt",
    name: "Dirt (Classic Options)",
    short: "Dirt",
    darkFrame: "backgrounds/mc-frame-dirt-dark.png",
    darkPane: "backgrounds/mc-pane-dirt-dark.png",
    lightFrame: "backgrounds/mc-frame-dirt-light.png",
    lightPane: "backgrounds/mc-pane-dirt-light.png",
  },
  {
    id: "deepslate",
    name: "Deepslate Bricks",
    short: "Deepslate",
    darkFrame: "backgrounds/mc-frame-deepslate-dark.png",
    darkPane: "backgrounds/mc-pane-deepslate-dark.png",
    lightFrame: "backgrounds/mc-frame-deepslate-light.png",
    lightPane: "backgrounds/mc-pane-deepslate-light.png",
  },
  {
    id: "stone",
    name: "Cobblestone",
    short: "Stone",
    darkFrame: "backgrounds/mc-frame-stone-dark.png",
    darkPane: "backgrounds/mc-pane-stone-dark.png",
    lightFrame: "backgrounds/mc-frame-stone-light.png",
    lightPane: "backgrounds/mc-pane-stone-light.png",
  },
  {
    id: "planks",
    name: "Oak & Birch Planks",
    short: "Planks",
    darkFrame: "backgrounds/mc-frame-planks-dark.png",
    darkPane: "backgrounds/mc-pane-planks-dark.png",
    lightFrame: "backgrounds/mc-frame-planks-light.png",
    lightPane: "backgrounds/mc-pane-planks-light.png",
  },
  {
    id: "obsidian",
    name: "Obsidian & Quartz",
    short: "Obsidian",
    darkFrame: "backgrounds/mc-frame-obsidian-dark.png",
    darkPane: "backgrounds/mc-pane-obsidian-dark.png",
    lightFrame: "backgrounds/mc-frame-obsidian-light.png",
    lightPane: "backgrounds/mc-pane-obsidian-light.png",
  },
  {
    id: "plain",
    name: "Plain (No Blocks)",
    short: "Plain",
    darkFrame: "#1f1610",
    darkPane: "#161210",
    lightFrame: "#c6c6c6",
    lightPane: "#ece2c8",
  },
];

const MENU = BACKDROPS.map(({ id, name, short }) => ({ id, name, short }));

const bgSpec = (v) => (v.startsWith("#") ? v : { image: v, fit: "cover" });

function lookNow() {
  const s = settings();
  const b = BACKDROPS.find((x) => x.id === shared("mc.backdrop")) ?? BACKDROPS[0];
  const frame = s.dark ? b.darkFrame : b.lightFrame;
  const pane = s.dark ? b.darkPane : b.lightPane;
  return { root: bgSpec(frame), pane: bgSpec(pane) };
}

export default class McSync extends View {
  init() {
    if (JSON.stringify(shared("mc.backdrops")) !== JSON.stringify(MENU)) {
      setShared("mc.backdrops", MENU);
    }
  }

  render(cx) {
    const want = JSON.stringify(lookNow());
    if (want !== this.want) {
      this.want = want;
      cx.spawn(async () => this.apply());
    }
    return div();
  }

  async apply() {
    const path = `${appHome()}/layouts/${props()?.layout ?? "minecraft-options"}.json`;
    for (let attempt = 0; attempt < 3; attempt++) {
      const text = await readTextFile(path);
      if (text === null) return;
      const layout = JSON.parse(text);
      const pane = findNode(layout, "main")?.content?.pane;
      if (!pane) return;
      const look = JSON.parse(this.want);
      if (same(layout.background, look.root) && same(pane.background, look.pane)) return;
      layout.background = look.root;
      pane.background = look.pane;
      try {
        await writeTextFile(path, JSON.stringify(layout, null, 2), text);
        return;
      } catch (err) {
        console.log(`mc-sync: retrying after ${err}`);
      }
    }
  }
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function findNode(node, id) {
  if (node.id === id) return node;
  for (const child of node.children ?? []) {
    const hit = findNode(child, id);
    if (hit) return hit;
  }
  return null;
}
