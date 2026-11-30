// Minecraft blocky square Sun / Moon toggle: switches settings.json between
// Dark (classic Minecraft Options dark dirt) and Light (Minecraft GUI stone
// container + Book & Quill). Right-click follows macOS appearance again.
// Key commands: "mc-appearance.toggle", "mc-appearance.system".
import { View, div, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { settings, appHome, readTextFile, writeTextFile, nextCommand } from "herdr";

const ICONS = "mods/mc-pane/icons";

export default class McAppearance extends View {
  init(_props, cx) {
    cx.spawn(async (cx) => {
      for (;;) {
        const command = await nextCommand();
        if (command === "toggle") this.flip(cx);
        if (command === "system") this.followSystem(cx);
      }
    });
  }

  render(cx) {
    const dark = Boolean(settings().dark);
    const stop = (_e, cx) => cx.stop_propagation();
    return h_flex()
      .size_full()
      .items_center()
      .justify_center()
      .bg(dark ? "#00000038" : "#00000010")
      .border_b(2)
      .border_color("#000000")
      .child(
        div()
          .id("mc-appearance-toggle")
          .size(28)
          .flex_none()
          .border_2()
          .border_color("#000000")
          .cursor_pointer()
          .hover((s) => s.border_color("#ffffff"))
          .tooltip(dark ? "Switch to Light GUI (right-click: System)" : "Switch to Dark Options (right-click: System)")
          .on_mouse_down("left", stop)
          .on_click((_e, cx) => this.flip(cx))
          .on_mouse_down("right", (_e, cx) => {
            cx.stop_propagation();
            this.followSystem(cx);
          })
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
                  .text_color(dark ? "#ffff55" : "#e8e8ff")
                  .hover((s) => s.border_color("#aeb8eb").text_color("#ffffa0"))
                  .child(svg(`${ICONS}/${dark ? "sun" : "moon"}.svg`).size(15)),
              ),
          ),
      );
  }

  flip(cx) {
    const dark = Boolean(settings().dark);
    this.change((p) => { p.appearance = dark ? "light" : "dark"; }, cx);
  }

  followSystem(cx) {
    this.change((p) => { delete p.appearance; }, cx);
  }

  change(edit, cx) {
    cx.spawn(async () => {
      const file = `${appHome()}/settings.json`;
      for (let attempt = 0; attempt < 3; attempt++) {
        const raw = await readTextFile(file);
        const next = raw ? JSON.parse(raw) : {};
        edit(next);
        try {
          await writeTextFile(file, JSON.stringify(next, null, 2) + "\n", raw);
          return;
        } catch {}
      }
    });
  }
}
