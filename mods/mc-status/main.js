// Minecraft Options status bar: darkened dirt/stone bottom bar with Monocraft
// pixel type, 16x16 pixel computer & branch icons, agent status counts, and a
// beveled stone command palette hint.
import { View, div, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { spaces, agents, run, window, keys, settings } from "herdr";

const FONT = "Monocraft";
const ICONS = "mods/mc-pane/icons";

export default class McStatus extends View {
  hint() {
    const mac = window()?.platform === "macos";
    const mod = { cmd: mac ? "⌘" : "Ctrl+", ctrl: mac ? "⌃" : "Ctrl+", shift: mac ? "⇧" : "Shift+", alt: mac ? "⌥" : "Alt+", option: mac ? "⌥" : "Alt+" };
    const b = keys().find((k) => k.section === "global" && k.action === "app.palette");
    const parts = b && b.keys.endsWith("--") ? [...b.keys.slice(0, -2).split("-"), "-"] : b?.keys.split("-");
    const key = parts && parts.map((p) => mod[p.toLowerCase()] ?? p.toUpperCase()).join("");
    return key ? `${key} Commands` : "Commands";
  }

  render() {
    const dark = Boolean(settings().dark);
    const space = spaces().find((s) => s.active);
    const list = agents();
    const needs = list.filter((a) => a.status === "blocked").length;
    const fg = dark ? "#d8d8d8" : "#383838";
    const dim = dark ? "#a0a0a0" : "#555555";
    const label = (icon, text) =>
      h_flex()
        .gap(6)
        .items_center()
        .child(svg(`${ICONS}/${icon}.svg`).size(13).flex_none())
        .child(text);

    return h_flex()
      .size_full()
      .px(12)
      .gap(16)
      .items_center()
      .bg(dark ? "#00000048" : "#00000014")
      .border_t(2)
      .border_color("#000000")
      .font_family(FONT)
      .text_size(11)
      .text_color(fg)
      .child(label(space?.machine ? "server" : "monitor", space?.machine ?? "Local World"))
      .when(Boolean(space?.branch), (el) => el.child(label("branch", space.branch)))
      .child(
        h_flex()
          .gap(6)
          .items_center()
          .child(div().size(7).bg(needs > 0 ? "#ff5555" : "#55ff55").border_1().border_color("#000000"))
          .child(`${list.length} agents`)
          .when(needs > 0, (el) =>
            el.child(
              div()
                .px(5)
                .py(1)
                .bg("#aa0000")
                .border_1()
                .border_color("#000000")
                .text_size(10)
                .text_color("#ffffff")
                .child(`${needs} NEEDS YOU`),
            ),
          ),
      )
      .child(div().flex_1())
      .child(
        div()
          .id("palette")
          .px(7)
          .py(2)
          .border_1()
          .border_color("#000000")
          .bg(dark ? "#4a4a4a" : "#9c9c9c")
          .text_color(dark ? "#e8e8e8" : "#1f1f1f")
          .cursor_pointer()
          .hover((s) => s.bg("#7a86bf").border_color("#ffffff").text_color("#ffffa0"))
          .on_click(() => run("app.palette"))
          .child(this.hint()),
      );
  }
}
