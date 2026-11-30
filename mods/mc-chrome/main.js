// Minecraft Options sidebar header & footer:
// - Header: pixel-outlined horned Clawd + shadowed Monocraft "Clawdr" + beveled
//   stone Search & Sidebar toggle buttons.
// - Footer: full-width Minecraft Pause/Options beveled stone buttons
//   ("Options..." and "Add Machine...").
import { View, div, image, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { theme, run, props, window, shared, setShared, updates, layout, appHome, readTextFile, spaces, settings } from "herdr";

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

const narrow = () => (find(layout(), "sidebar")?.size?.px ?? Infinity) < 160;

function toggleSidebar() {
  const width = find(layout(), "sidebar")?.size?.px;
  if (!narrow()) setShared("sidebar.width", width);
  setShared("sidebar.collapsed", !narrow());
  run("layout.resize", {
    id: "sidebar",
    px: narrow() ? (shared("sidebar.width") ?? 276) : window()?.platform === "macos" ? 76 : 44,
  });
}

// Beveled square Minecraft stone button
function sqButton(id, iconName, action, tip) {
  return div()
    .id(id)
    .size(28)
    .flex_none()
    .border_2()
    .border_color("#000000")
    .cursor_pointer()
    .hover((s) => s.border_color("#ffffff"))
    .when(Boolean(tip), (el) => el.tooltip(tip))
    .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
    .on_click(action)
    .child(
      div()
        .size_full()
        .bg("#6f6f6f")
        .border_b(2)
        .border_r(2)
        .border_color("#454545")
        .hover((s) => s.bg("#7a86bf").border_color("#474f7a"))
        .child(
          div()
            .size_full()
            .flex()
            .items_center()
            .justify_center()
            .border_t(2)
            .border_l(2)
            .border_color("#aaaaaa")
            .text_color("#ffffff")
            .hover((s) => s.border_color("#aeb8eb").text_color("#ffffa0"))
            .child(svg(`${ICONS}/${iconName}.svg`).size(14)),
        ),
    );
}

// Shadowed Minecraft pixel text
function mcText(str, fg, shadow) {
  return div()
    .relative()
    .flex_none()
    .child(div().absolute().top(1.5).left(1.5).text_color(shadow).child(str))
    .child(div().relative().text_color(fg).child(str));
}

export default class McChrome extends View {
  init(_props, cx) {
    const second = appHome().endsWith("-2");
    this.name = second ? "Clawdr 2" : "Clawdr";
    if (!second) {
      readTextFile(`${appHome()}-2/settings.json`).then((text) => {
        if (text !== null) {
          this.name = "Clawdr 1";
          cx.notify();
        }
      }).catch(() => {});
    }
  }

  goHome() {
    for (const space of spaces()) {
      const tab = space.tabs.find((tab) => tab.name === this.name);
      if (tab) return run("tab.select", { id: tab.id });
    }
  }

  render() {
    const t = theme();
    const dark = Boolean(settings().dark);
    const collapsed = narrow();

    if (props()?.footer) {
      const menuBtn = (id, iconName, label, action, badge = false) =>
        div()
          .id(id)
          .h(30)
          .w_full()
          .border_2()
          .border_color("#000000")
          .cursor_pointer()
          .hover((s) => s.border_color("#ffffff"))
          .on_click(action)
          .child(
            div()
              .size_full()
              .bg("#6f6f6f")
              .border_b(2)
              .border_r(2)
              .border_color("#454545")
              .hover((s) => s.bg("#7a86bf").border_color("#474f7a"))
              .child(
                h_flex()
                  .size_full()
                  .px(collapsed ? 0 : 10)
                  .gap(8)
                  .items_center()
                  .justify_center()
                  .border_t(2)
                  .border_l(2)
                  .border_color("#aaaaaa")
                  .font_family(FONT)
                  .text_size(12)
                  .text_color("#ffffff")
                  .hover((s) => s.border_color("#aeb8eb").text_color("#ffffa0"))
                  .child(svg(`${ICONS}/${iconName}.svg`).size(14).flex_none())
                  .when(!collapsed, (el) => el.child(div().child(label)))
                  .when(badge, (el) => el.child(div().size(7).bg("#55ff55").border_1().border_color("#000000"))),
              ),
          );

      return v_flex()
        .size_full()
        .bg(dark ? "#00000038" : "#00000010")
        .border_t(2)
        .border_color("#000000")
        .px(8)
        .py(8)
        .gap(6)
        .child(menuBtn("settings", "settings", "Options...", () => run("app.settings"), Boolean(updates().app.ready)))
        .child(menuBtn("machine", "plus", "Add Machine...", () => run("mod.open", { name: "machine-add" })));
    }

    const titleFg = dark ? "#ffffff" : "#2b2b2b";
    const titleSh = dark ? "#242424" : "#ffffff90";
    return h_flex()
      .size_full()
      .bg(dark ? "#00000038" : "#00000010")
      .border_b(2)
      .border_color("#000000")
      .pl(collapsed ? 6 : 12)
      .pr(8)
      .gap(6)
      .items_center()
      .font_family(FONT)
      .text_size(14)
      .when(window()?.platform === "macos" && !collapsed, (el) => el.pl(74))
      .when(!collapsed, (el) =>
        el.child(
          h_flex()
            .id("clawdr-home")
            .flex_1()
            .min_w(0)
            .gap(8)
            .items_center()
            .cursor_pointer()
            .on_click(() => this.goHome())
            .child(image("mods/mc-chrome/mc-clawd.svg").w(34).h(20).flex_none())
            .child(mcText(this.name ?? "Clawdr", titleFg, titleSh)),
        ),
      )
      .when(!collapsed, (el) =>
        el.child(sqButton("search", "search", () => run("mod.open", { name: "picker" }), "Search")),
      )
      .when(!(collapsed && window()?.platform === "macos"), (el) =>
        el.child(sqButton("sidebar-toggle", "sidebar", toggleSidebar, "Toggle sidebar")),
      );
  }
}
