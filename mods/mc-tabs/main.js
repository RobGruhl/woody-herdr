// Minecraft Options tab bar: tabs are beveled stone buttons (active tab gets
// crisp white border + Minecraft blue-stone fill + pale yellow text), and +,
// Files, and Changes are beveled stone buttons with 16x16 pixel-art icons.
import { View, div, svg, image } from "gpui-kit";
import { h_flex, ScrollHandle } from "gpui-base";
import { spaces, panes, run, openOverlay, theme, window, shared, layout, settings } from "herdr";

const FONT = "Monocraft";
const ICONS = "mods/mc-pane/icons";

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

export default class McTabs extends View {
  init() {
    this.pressed = null;
    this.scroll = ScrollHandle.new();
    this.panels = JSON.parse(localStorage.getItem("panels") ?? "{}");
  }

  syncPanel(space, panel, body, enabled) {
    if (!space || !panel) return;
    const now = panel.hidden ? null : body?.active ?? null;
    if (space.id !== this.space) {
      const first = this.space === undefined;
      this.space = space.id;
      this.pending = null;
      if (!(first && !(space.id in this.panels))) {
        const stored = this.panels[space.id] ?? null;
        const want = enabled.includes(stored) ? stored : null;
        if (want !== now) {
          this.pending = { want, until: Date.now() + 1000 };
          if (want) {
            run("layout.select", { stack: "panel-body", child: want });
            run("layout.show", { id: "panel" });
          } else {
            run("layout.hide", { id: "panel" });
          }
          return;
        }
      }
    }
    if (this.pending) {
      if (this.pending.want !== now && Date.now() < this.pending.until) return;
      this.pending = null;
    }
    if (this.panels[space.id] === now) return;
    this.panels[space.id] = now;
    localStorage.setItem("panels", JSON.stringify(this.panels));
  }

  render() {
    const t = theme();
    const dark = Boolean(settings().dark);
    const space = spaces().find((p) => p.active);
    const shown = space?.tabs ?? [];
    const active = shown.findIndex((tab) => tab.active);
    const selected = shown[active]?.id;
    if (selected !== this.selected || active !== this.selectedIndex) {
      this.selected = selected;
      this.selectedIndex = active;
      if (active >= 0) this.scroll.scroll_to_item(active);
    }
    const stop = (_e, cx) => cx.stop_propagation();

    // Beveled stone button factory for +, Files, Changes, window buttons
    const stoneBtn = (id, on, action, ...inside) =>
      div()
        .id(id)
        .h(28)
        .flex_none()
        .border_2()
        .border_color(on ? "#ffffff" : "#000000")
        .cursor_pointer()
        .hover((s) => s.border_color("#ffffff"))
        .on_mouse_down("left", stop)
        .on_click(action)
        .child(
          div()
            .size_full()
            .bg(on ? "#5b7c46" : "#6f6f6f")
            .border_b(2)
            .border_r(2)
            .border_color(on ? "#354d27" : "#454545")
            .hover((s) => s.bg("#7a86bf").border_color("#474f7a"))
            .child(
              h_flex()
                .size_full()
                .px(8)
                .gap(6)
                .items_center()
                .justify_center()
                .border_t(2)
                .border_l(2)
                .border_color(on ? "#89b56c" : "#aaaaaa")
                .font_family(FONT)
                .text_size(11.5)
                .text_color(on ? "#ffffa0" : "#ffffff")
                .hover((s) => s.border_color("#aeb8eb").text_color("#ffffa0"))
                .children(inside),
            ),
        );

    const item = (c, i) => {
      const program =
        panes().find((p) => p.tab === c.id && p.program?.agent)?.program ??
        panes().find((p) => p.tab === c.id)?.program;
      const name = /^tb\d+$/.test(c.name) ? program?.name ?? "Terminal" : c.name;
      const on = Boolean(c.active);
      return div()
        .id(`tab-${c.id}`)
        .h(28)
        .flex_none()
        .border_2()
        .border_color(on ? "#ffffff" : "#000000")
        .cursor_pointer()
        .hover((s) => s.border_color("#ffffff"))
        .when(i <= active, (el) =>
          el.on_size_change((_size, cx) => {
            this.scroll.scroll_to_item(active);
            cx.notify();
          }),
        )
        .on_mouse_down("left", (e, cx) => {
          cx.stop_propagation();
          this.pressed = i;
          if (e.click_count === 2) run("tab.rename", { id: c.id });
        })
        .on_mouse_up("left", () => {
          const from = this.pressed;
          this.pressed = null;
          if (from !== null && from !== i) {
            run("tab.move", { id: shown[from].id, index: space.tabs.findIndex((x) => x.id === c.id) + 1 });
          } else {
            run("tab.select", { id: c.id });
          }
        })
        .on_mouse_down("right", (_e, cx) => {
          cx.stop_propagation();
          openOverlay({ mod: "menu", kind: "popup", width: 200, props: { tab: "tab", target: { id: c.id, space: space.id } } });
        })
        .child(
          div()
            .size_full()
            .bg(on ? "#7480b8" : "#5e5e5e")
            .border_b(2)
            .border_r(2)
            .border_color(on ? "#454d75" : "#3a3a3a")
            .hover((s) => s.bg("#7a86bf").border_color("#474f7a"))
            .child(
              h_flex()
                .size_full()
                .px(8)
                .gap(6)
                .items_center()
                .border_t(2)
                .border_l(2)
                .border_color(on ? "#aab5eb" : "#8f8f8f")
                .font_family(FONT)
                .text_size(11.5)
                .text_color(on ? "#ffffa0" : "#e0e0e0")
                .hover((s) => s.border_color("#aeb8eb").text_color("#ffffa0"))
                .when(Boolean(program?.icon), (el) =>
                  el.child(program.tint ? svg(program.icon).size(13).text_color("#ffffff") : image(program.icon).size(13)),
                )
                .child(div().max_w(160).truncate().child(c.zoomed ? `${name} [Z]` : name))
                .when(c.status === "working", (el) =>
                  el.child(svg(`${ICONS}/mc-ring.svg`).size(12).flex_none().text_color("#ffaa00").spin(1200)),
                )
                .when(c.status === "blocked", (el) =>
                  el.child(
                    div()
                      .px(4)
                      .h(16)
                      .flex()
                      .items_center()
                      .bg("#aa0000")
                      .border_1()
                      .border_color("#000000")
                      .text_size(10)
                      .text_color("#ffffff")
                      .child("!"),
                  ),
                )
                .when(c.status === "done", (el) =>
                  el.child(svg(`${ICONS}/mc-check.svg`).size(13).flex_none().text_color("#55ff55")),
                )
                .when(on, (el) =>
                  el.child(
                    div()
                      .id(`close-${c.id}`)
                      .p(1)
                      .text_color("#d8d8d8")
                      .hover((s) => s.text_color("#ff5555"))
                      .on_mouse_down("left", stop)
                      .on_click((_e, cx) => {
                        cx.stop_propagation();
                        run("tab.close", { id: c.id });
                      })
                      .child(svg(`${ICONS}/x.svg`).size(10)),
                  ),
                ),
            ),
        );
    };

    const newTab = () => openOverlay({ mod: "new-menu", kind: "popup", width: 250, height: 512 });
    const root = layout(), sidebar = find(root, "sidebar"), w = window();
    const lightsPadding =
      w?.platform === "macos" && w.titlebar === "none" && !w.fullscreen && root?.traffic_lights
        ? Math.max(10, (root.traffic_lights[0] + 64) / settings().zoom - (sidebar?.hidden ? 0 : sidebar?.size?.px ?? 0))
        : 10;
    const panel = find(root, "panel"), body = find(root, "panel-body");
    const enabled = shared("workspace.panels") ?? ["files", "changes"];
    this.syncPanel(space, panel, body, enabled);

    const panelButton = (id, label, icon) => {
      const on = Boolean(panel && !panel.hidden && body?.active === id);
      return stoneBtn(
        `panel-${id}`,
        on,
        () => {
          if (on) run("layout.hide", { id: "panel" });
          else {
            run("layout.select", { stack: "panel-body", child: id });
            run("layout.show", { id: "panel" });
          }
        },
        svg(`${ICONS}/${icon}.svg`).size(13).flex_none(),
        label,
      );
    };

    return h_flex()
      .size_full()
      .min_w(0)
      .px(8)
      .pl(lightsPadding)
      .gap(5)
      .items_center()
      .bg(dark ? "#00000038" : "#00000010")
      .border_b(2)
      .border_color("#000000")
      .on_mouse_up("left", () => { this.pressed = null; })
      .on_scroll_wheel((e) => {
        if (Math.abs(e.delta.y) >= 1) run(e.delta.y > 0 ? "tab.prev" : "tab.next");
      })
      .child(
        h_flex()
          .id("tab-scroll")
          .flex_1()
          .min_w(0)
          .h_full()
          .items_center()
          .gap(5)
          .overflow_x_scrollbar()
          .track_scroll(this.scroll)
          .on_size_change((_size, cx) => {
            if (active >= 0) {
              this.scroll.scroll_to_item(active);
              cx.notify();
            }
          })
          .children(shown.map(item)),
      )
      .child(stoneBtn("tab-new", false, newTab, svg(`${ICONS}/plus.svg`).size(12).flex_none()))
      .when(enabled.includes("files"), (el) => el.child(panelButton("files", "Files", "file")))
      .when(enabled.includes("changes"), (el) => el.child(panelButton("changes", "Changes", "branch")))
      .when(w?.buttons, (el) =>
        el
          .child(stoneBtn("minimize", false, () => run("window.minimize"), "−"))
          .child(stoneBtn("maximize", false, () => run("window.maximize"), "□"))
          .child(stoneBtn("close-window", false, () => run("window.close"), svg(`${ICONS}/x.svg`).size(11))),
      );
  }
}
