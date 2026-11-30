// 3D-Printed Industrial Computer Monitor Bezel for the `print-factory` layout.
// Renders all four sculpted matte-PLA casing parts around Herdr's live terminal
// screen (`props().role`: "top" | "left" | "right" | "chin"):
//   - "top":   upper 3D-printed hood with recessed screw sockets, CLAWDR MK-IV
//              badge, physical channel tab switches, +, Files, Changes, Settings
//   - "left":  left 3D-printed monitor cheek with FDM rib & recessed glass lip
//   - "right": right 3D-printed monitor cheek with brass heat-set screw detail
//   - "chin":  lower 3D-printed monitor chin with cooling louvre vents, serial
//              plate, live machine/branch/agent telemetry, command button, and
//              glowing power/status LED
import { View, div, svg, image } from "gpui-kit";
import { h_flex, v_flex, ScrollHandle } from "gpui-base";
import { spaces, panes, agents, run, openOverlay, window, shared, layout, settings, keys, props, updates } from "herdr";

const PLA = {
  body: "#d5cebe",      // warm bone 3D-printed matte PLA
  hi: "#ebe5d8",        // top chamfer highlight
  mid: "#c5bda9",       // subtle mid-tone / recessed groove
  lo: "#9c9482",        // bottom chamfer shadow
  deep: "#5e584c",      // deep seam / screw socket
  ink: "#2b2822",       // debossed dark ink on PLA
  muted: "#645e52",     // secondary debossed print
  lip: "#1b1f1e",       // recessed dark bezel inner lip around glass
  orange: "#e36c2d",    // Prusa orange accent
  green: "#45d66b",     // CRT power LED green
  amber: "#f2b84b",     // working LED amber
  red: "#f04c4c",       // blocked / NEEDS YOU LED red
};

const ICONS = "mods/clawdr-chrome";

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

// Tiny 3D-printed countersunk hex screw socket detail
const screw = () =>
  div()
    .size(8)
    .rounded_full()
    .bg("#8b8373")
    .border_1()
    .border_color("#655e52")
    .flex()
    .items_center()
    .justify_center()
    .child(div().size(3).rounded_full().bg("#474239"));

export default class PfMonitor extends View {
  init() {
    this.pressed = null;
    this.scroll = ScrollHandle.new();
    this.panels = JSON.parse(localStorage.getItem("pf_panels") ?? "{}");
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
    localStorage.setItem("pf_panels", JSON.stringify(this.panels));
  }

  paletteHint() {
    const mac = window()?.platform === "macos";
    const mod = { cmd: mac ? "⌘" : "Ctrl+", ctrl: mac ? "⌃" : "Ctrl+", shift: mac ? "⇧" : "Shift+", alt: mac ? "⌥" : "Alt+", option: mac ? "⌥" : "Alt+" };
    const b = keys().find((k) => k.section === "global" && k.action === "app.palette");
    const parts = b && b.keys.endsWith("--") ? [...b.keys.slice(0, -2).split("-"), "-"] : b?.keys.split("-");
    const key = parts && parts.map((p) => mod[p.toLowerCase()] ?? p.toUpperCase()).join("");
    return key ? `${key} CMD` : "CMD";
  }

  renderCheek(side) {
    const isLeft = side === "left";
    return v_flex()
      .size_full()
      .relative()
      .overflow_hidden()
      .bg(PLA.body)
      .when(isLeft, (el) => el.border_l(2).border_color(PLA.hi))
      .when(!isLeft, (el) => el.border_r(2).border_color(PLA.lo))
      .justify_between()
      .items_center()
      .py(14)
      // Subtle FDM layer-line sheen along the monitor bezel cheeks
      .child(
        div()
          .absolute()
          .inset_0()
          .opacity(0.32)
          .child(image("backgrounds/pf-pla-bezel.png").size_full()),
      )
      // Inner recessed dark monitor glass lip
      .child(
        div()
          .absolute()
          .top(0)
          .bottom(0)
          .w(4)
          .bg(PLA.lip)
          .when(isLeft, (el) => el.right(0))
          .when(!isLeft, (el) => el.left(0)),
      )
      .child(div().relative().child(screw()))
      // Tactile 3D-printed grip ribs in the middle of each cheek
      .child(
        v_flex()
          .relative()
          .gap(4)
          .items_center()
          .children([0, 1, 2, 3, 4, 5].map(() => div().w(6).h(2).rounded(1).bg(PLA.lo))),
      )
      .child(div().relative().child(screw()));
  }

  renderTop() {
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
    const root = layout(), panel = find(root, "panel"), body = find(root, "panel-body");
    const enabled = shared("workspace.panels") ?? ["files", "changes"];
    this.syncPanel(space, panel, body, enabled);

    // Tactile 3D-printed PLA keycap button
    const plaKey = (id, on, action, tip, ...inside) =>
      h_flex()
        .id(id)
        .h(25)
        .px(8)
        .gap(5)
        .flex_none()
        .items_center()
        .rounded(4)
        .cursor_pointer()
        .border_1()
        .border_color(on ? "#9e4414" : PLA.lo)
        .bg(on ? PLA.orange : "#e4decf")
        .text_size(11.5)
        .font_semibold()
        .text_color(on ? "#ffffff" : PLA.ink)
        .hover((s) => s.bg(on ? "#ee7c3e" : "#f2ede2"))
        .when(Boolean(tip), (el) => el.tooltip(tip))
        .on_mouse_down("left", stop)
        .on_click(action)
        .children(inside);

    const tabItem = (c, i) => {
      const program =
        panes().find((p) => p.tab === c.id && p.program?.agent)?.program ??
        panes().find((p) => p.tab === c.id)?.program;
      const name = /^tb\d+$/.test(c.name) ? program?.name ?? "Terminal" : c.name;
      const on = Boolean(c.active);
      return h_flex()
        .id(`pf-tab-${c.id}`)
        .h(25)
        .px(9)
        .gap(6)
        .flex_none()
        .items_center()
        .rounded(4)
        .cursor_pointer()
        .border_1()
        .border_color(on ? "#191e1c" : PLA.lo)
        .bg(on ? "#1f2624" : "#c8c0ae")
        .text_size(11.5)
        .font_medium()
        .text_color(on ? "#e6f2ea" : PLA.ink)
        .hover((s) => s.bg(on ? "#26302d" : "#dfd8c8"))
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
        .when(Boolean(program?.icon), (el) =>
          el.child(program.tint ? svg(program.icon).size(12).text_color(on ? "#ff8c42" : PLA.ink) : image(program.icon).size(12)),
        )
        .child(div().max_w(140).truncate().child(c.zoomed ? `${name} Z` : name))
        .when(c.status === "working", (el) => el.child(div().size(6).rounded_full().bg(PLA.amber)))
        .when(c.status === "blocked", (el) => el.child(div().size(7).rounded_full().bg(PLA.red)))
        .when(c.status === "done", (el) => el.child(div().size(6).rounded_full().bg(PLA.green)))
        .when(on, (el) =>
          el.child(
            div()
              .id(`pf-close-${c.id}`)
              .text_color("#90a398")
              .hover((s) => s.text_color("#ff7b7b"))
              .on_mouse_down("left", stop)
              .on_click((_e, cx) => {
                cx.stop_propagation();
                run("tab.close", { id: c.id });
              })
              .child(svg(`${ICONS}/x.svg`).size(10)),
          ),
        );
    };

    const panelBtn = (id, label, iconName) => {
      const on = Boolean(panel && !panel.hidden && body?.active === id);
      return plaKey(
        `pf-panel-${id}`,
        on,
        () => {
          if (on) run("layout.hide", { id: "panel" });
          else {
            run("layout.select", { stack: "panel-body", child: id });
            run("layout.show", { id: "panel" });
          }
        },
        `Toggle ${label}`,
        svg(`${ICONS}/${iconName}.svg`).size(12).flex_none(),
        label,
      );
    };

    const newTab = () => openOverlay({ mod: "new-menu", kind: "popup", width: 250, height: 512 });
    const w = window();
    const lightsPad = w?.platform === "macos" && w.titlebar === "none" && !w.fullscreen ? 76 : 14;

    return h_flex()
      .size_full()
      .relative()
      .overflow_hidden()
      .bg(PLA.body)
      .border_t(2)
      .border_color(PLA.hi)
      .pl(lightsPad)
      .pr(14)
      .gap(6)
      .items_center()
      .on_mouse_up("left", () => { this.pressed = null; })
      .on_scroll_wheel((e) => { if (Math.abs(e.delta.y) >= 1) run(e.delta.y > 0 ? "tab.prev" : "tab.next"); })
      // Subtle 3D-printed FDM texture overlay across the monitor top hood
      .child(
        div()
          .absolute()
          .inset_0()
          .opacity(0.35)
          .child(image("backgrounds/pf-pla-bezel.png").size_full()),
      )
      // Recessed dark top screen bezel shadow lip
      .child(div().absolute().left(14).right(14).bottom(0).h(4).bg(PLA.lip))
      // Embossed 3D-printed monitor model badge
      .child(
        h_flex()
          .relative()
          .flex_none()
          .items_center()
          .gap(7)
          .px(8)
          .h(24)
          .rounded(4)
          .bg("#272b29")
          .border_1()
          .border_color("#121514")
          .child(div().w(6).h(12).rounded(2).bg(PLA.orange))
          .child(div().text_size(11).font_bold().text_color("#efe9dc").child("CLAWDR"))
          .child(div().text_size(9.5).font_semibold().text_color("#ff8c42").child("MK-IV")),
      )
      // Channel tab strip recessed into the top bezel
      .child(
        h_flex()
          .id("pf-tab-scroll")
          .relative()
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
          .children(shown.map(tabItem)),
      )
      .child(plaKey("pf-new", false, newTab, "New tab", svg(`${ICONS}/plus.svg`).size(12)))
      .when(enabled.includes("files"), (el) => el.child(panelBtn("files", "Files", "files")))
      .when(enabled.includes("changes"), (el) => el.child(panelBtn("changes", "Changes", "git-branch")))
      .child(plaKey("pf-picker", false, () => run("mod.open", { name: "picker" }), "Search", svg(`${ICONS}/search.svg`).size(12)))
      .child(
        plaKey(
          "pf-settings",
          false,
          () => run("app.settings"),
          "Settings",
          svg(`${ICONS}/settings.svg`).size(12),
          ...(updates().app.ready ? [div().size(6).rounded_full().bg(PLA.orange)] : []),
        ),
      );
  }

  renderChin() {
    const space = spaces().find((s) => s.active);
    const list = agents();
    const needs = list.filter((a) => a.status === "blocked").length;
    const working = list.filter((a) => a.status === "working").length;
    const ledColor = needs > 0 ? PLA.red : working > 0 ? PLA.amber : PLA.green;
    const ledLabel = needs > 0 ? `${needs} NEEDS YOU` : working > 0 ? `${working} RUNNING` : "READY";

    return h_flex()
      .size_full()
      .relative()
      .overflow_hidden()
      .bg(PLA.body)
      .border_b(3)
      .border_color(PLA.lo)
      .px(18)
      .gap(14)
      .items_center()
      .child(
        div()
          .absolute()
          .inset_0()
          .opacity(0.36)
          .child(image("backgrounds/pf-pla-bezel.png").size_full()),
      )
      // Recessed bottom glass lip
      .child(div().absolute().left(14).right(14).top(0).h(4).bg(PLA.lip))
      // Left 3D-printed cooling louvre vents
      .child(
        h_flex()
          .relative()
          .gap(3)
          .items_center()
          .children([0, 1, 2, 3, 4, 5, 6].map(() => div().w(3).h(14).rounded(1).bg("#888071").border_l(1).border_color("#5c564b"))),
      )
      // Recessed serial & workspace readout plate
      .child(
        h_flex()
          .relative()
          .h(22)
          .px(9)
          .gap(10)
          .items_center()
          .rounded(3)
          .bg("#242927")
          .border_1()
          .border_color("#121514")
          .text_size(10.5)
          .text_color("#c4d6cb")
          .child(div().font_semibold().text_color("#ff8c42").child(space?.machine ?? "LOCAL-FDM"))
          .when(Boolean(space?.branch), (el) => el.child(div().text_color("#7fe0c6").child(`⎇ ${space.branch}`)))
          .child(div().text_color("#96aba0").child(`${list.length} units`)),
      )
      .child(div().flex_1())
      // Center debossed manufacturer nameplate over the monitor neck
      .child(
        h_flex()
          .relative()
          .items_center()
          .gap(6)
          .px(10)
          .h(20)
          .rounded(3)
          .bg("#c7bfad")
          .border_1()
          .border_color(PLA.lo)
          .text_size(10)
          .font_bold()
          .text_color("#595348")
          .child("HERDR CRT-04 // PRINTED WORKSTATION"),
      )
      .child(div().flex_1())
      // Command palette tactile button
      .child(
        div()
          .id("pf-palette")
          .relative()
          .h(22)
          .px(8)
          .flex()
          .items_center()
          .rounded(3)
          .bg("#e4decf")
          .border_1()
          .border_color(PLA.lo)
          .text_size(10.5)
          .font_semibold()
          .text_color(PLA.ink)
          .cursor_pointer()
          .hover((s) => s.bg("#f4efe4"))
          .on_click(() => run("app.palette"))
          .child(this.paletteHint()),
      )
      // Glowing hardware Power / Status LED bezel
      .child(
        h_flex()
          .relative()
          .items_center()
          .gap(6)
          .px(8)
          .h(22)
          .rounded(4)
          .bg("#242927")
          .border_1()
          .border_color("#121514")
          .child(div().size(8).rounded_full().bg(ledColor).border_1().border_color("#ffffff66"))
          .child(div().text_size(10).font_bold().text_color(ledColor).child(ledLabel)),
      );
  }

  render() {
    const role = props()?.role ?? "top";
    if (role === "left" || role === "right") return this.renderCheek(role);
    if (role === "chin") return this.renderChin();
    return this.renderTop();
  }
}
