// Minecraft Options block-backdrop selector: a beveled stone button in the
// tab bar that opens a Minecraft Options popup menu ("Block Backdrop").
// Key commands: "mc-texture.next", "mc-texture.prev", "mc-texture.open".
import { View, div, svg, image } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { shared, setShared, openOverlay, closeOverlay, props, nextCommand, settings } from "herdr";

const CHOICE = "mc.backdrop";
const LIST = "mc.backdrops";
const ICONS = "mods/mc-pane/icons";
const FONT = "Monocraft";
const MENU_WIDTH = 276;
const ROW = 34;

const backdrops = () => shared(LIST) ?? [];
const current = () => backdrops().find((x) => x.id === shared(CHOICE)) ?? backdrops()[0];

export default class McTexture extends View {
  init(p, cx) {
    if (props()?.overlay ?? p?.overlay) {
      this.handle = cx.focus_handle();
      this.handle.focus();
      return;
    }
    cx.spawn(async (cx) => {
      for (;;) {
        const command = await nextCommand();
        if (command === "next") this.step(1);
        if (command === "prev") this.step(-1);
        if (command === "open") this.openMenu();
        cx.notify();
      }
    });
  }

  render() {
    return props()?.overlay ? this.menu() : this.button();
  }

  step(by) {
    const list = backdrops();
    if (!list.length) return;
    const i = Math.max(0, list.findIndex((x) => x.id === current()?.id));
    setShared(CHOICE, list[(i + by + list.length) % list.length].id);
  }

  openMenu() {
    const b = this.bounds;
    openOverlay({
      mod: "mc-texture",
      kind: "popup",
      width: MENU_WIDTH,
      height: 52 + Math.max(1, backdrops().length) * ROW,
      ...(b ? { at: { x: Math.max(8, b.x + b.width - MENU_WIDTH), y: b.y + b.height + 6 } } : {}),
    });
  }

  button() {
    const now = current();
    const dark = Boolean(settings().dark);
    return h_flex()
      .size_full()
      .items_center()
      .justify_end()
      .pr(3)
      .bg(dark ? "#00000038" : "#00000010")
      .border_b(2)
      .border_color("#000000")
      .child(
        div()
          .id("mc-texture-btn")
          .h(28)
          .flex_none()
          .border_2()
          .border_color("#000000")
          .cursor_pointer()
          .hover((s) => s.border_color("#ffffff"))
          .on_mouse_down("left", (e, cx) => {
            cx.stop_propagation();
            if (e.bounds) this.bounds = e.bounds;
            this.openMenu();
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
                h_flex()
                  .size_full()
                  .px(7)
                  .gap(6)
                  .items_center()
                  .border_t(2)
                  .border_l(2)
                  .border_color("#aaaaaa")
                  .font_family(FONT)
                  .text_size(11.5)
                  .text_color("#ffffff")
                  .hover((s) => s.border_color("#aeb8eb").text_color("#ffffa0"))
                  .child(image(`${ICONS}/mc-grass.svg`).w(14).h(14).flex_none())
                  .child(div().child(now?.short ?? "Dirt"))
                  .child(svg(`${ICONS}/chevron-down.svg`).size(10).flex_none()),
              ),
          ),
      );
  }

  menu() {
    const list = backdrops();
    const chosen = current()?.id;
    const dark = Boolean(settings().dark);
    const pick = (id) => {
      setShared(CHOICE, id);
      closeOverlay(props().overlay);
    };
    const panelBg = dark ? "#242424" : "#c6c6c6";
    const hi = dark ? "#525252" : "#ffffff";
    const lo = dark ? "#141414" : "#555555";
    const titleColor = dark ? "#ffff55" : "#3f3f3f";
    return div()
      .id("mc-texture-menu")
      .size_full()
      .border_2()
      .border_color("#000000")
      .bg(panelBg)
      .when(Boolean(this.handle), (el) => el.track_focus(this.handle))
      .on_key_down((e) => {
        const n = /^[1-9]$/.test(e.key) ? Number(e.key) - 1 : -1;
        if (list[n]) pick(list[n].id);
      })
      .child(
        div()
          .size_full()
          .border_b(2)
          .border_r(2)
          .border_color(lo)
          .child(
            v_flex()
              .size_full()
              .border_t(2)
              .border_l(2)
              .border_color(hi)
              .p(6)
              .gap(4)
              .font_family(FONT)
              .text_size(12)
              .child(
                div()
                  .px(4)
                  .pb(4)
                  .text_size(11)
                  .text_color(titleColor)
                  .child("Block Backdrop"),
              )
              .when(list.length === 0, (el) =>
                el.child(div().px(4).py(6).text_color("#a0a0a0").child("mc-sync isn't running")),
              )
              .children(
                list.map((x, i) => {
                  const on = x.id === chosen;
                  return div()
                    .id(`mc-bd-${x.id}`)
                    .h(ROW - 4)
                    .flex_none()
                    .border_2()
                    .border_color(on ? "#ffffff" : "#000000")
                    .cursor_pointer()
                    .hover((s) => s.border_color("#ffffff"))
                    .on_click(() => pick(x.id))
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
                            .gap(8)
                            .items_center()
                            .border_t(2)
                            .border_l(2)
                            .border_color(on ? "#89b56c" : "#aaaaaa")
                            .text_color(on ? "#ffffa0" : "#ffffff")
                            .hover((s) => s.border_color("#aeb8eb").text_color("#ffffa0"))
                            .child(
                              div()
                                .w(14)
                                .flex_none()
                                .when(on, (el) =>
                                  el.child(svg(`${ICONS}/mc-check.svg`).size(13).text_color("#55ff55")),
                                ),
                            )
                            .child(div().flex_1().truncate().child(x.name))
                            .child(
                              div()
                                .text_size(10.5)
                                .text_color(on ? "#d8f5c4" : "#d0d0d0")
                                .child(i < 9 ? String(i + 1) : ""),
                            ),
                        ),
                    );
                }),
              ),
          ),
      );
  }
}
