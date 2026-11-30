// Minecraft Options pane header: a beveled dark-stone bar (or light GUI bar)
// with Monocraft pixel title, 16x16 pixel machine & status icons, beveled
// redstone NEEDS YOU badge, and miniature beveled stone action buttons on hover.
import { View, div, svg, image } from "gpui-kit";
import { h_flex } from "gpui-base";
import { panes, props, run, home, settings, exec, appHome, notify, shared } from "herdr";

const FONT = "Monocraft";
const ICONS = "mods/mc-pane/icons";

function icon(p, size, color) {
  if (!p?.icon) return null;
  return p.tint ? svg(p.icon).size(size).flex_none().text_color(color) : image(p.icon).w(size).h(size).flex_none();
}

function told(p) {
  const live = (p.title ?? "").replace(/^[^\p{L}\p{N}]+/u, "").trim();
  if (!live || live === p.program?.name || live.toLowerCase() === p.program?.key) return null;
  return /^[~/]|^[A-Za-z]:\\/.test(live) || live.includes("@") ? null : live;
}

function machineIcon(p) {
  const machine = p.pane.includes("/") ? p.pane.split("/")[0] : null;
  const name = !machine ? (shared("machine.local") === "mini" ? "mini" : "laptop")
    : /mini/i.test(machine) ? "mini" : /phone/i.test(machine) ? "phone" : /laptop|book/i.test(machine) ? "laptop" : "server";
  return `${ICONS}/${name}.svg`;
}

function folder(cwd) {
  if (!cwd) return "";
  const h = home();
  return cwd === h ? "~" : cwd.startsWith(h + "/") ? "~" + cwd.slice(h.length) : cwd;
}

export default class McPane extends View {
  init() { this.hovered = false; }

  me() {
    return panes().find((p) => p.pane === props()?.pane);
  }

  button(id, iconName, command, args, danger = false) {
    return div()
      .id(id)
      .size(22)
      .flex_none()
      .border_2()
      .border_color("#000000")
      .cursor_pointer()
      .hover((s) => s.border_color("#ffffff"))
      .on_click((_e, cx) => {
        cx.stop_propagation();
        if (typeof command === "function") command();
        else run(command, args);
      })
      .when(typeof command === "function", (el) => el.tooltip("Send to the other screen"))
      .child(
        div()
          .size_full()
          .bg("#6f6f6f")
          .border_b(1)
          .border_r(1)
          .border_color("#454545")
          .hover((s) => s.bg(danger ? "#aa2222" : "#7a86bf").border_color(danger ? "#5e0909" : "#474f7a"))
          .child(
            div()
              .size_full()
              .flex()
              .items_center()
              .justify_center()
              .border_t(1)
              .border_l(1)
              .border_color("#aaaaaa")
              .text_color("#ffffff")
              .hover((s) => s.border_color(danger ? "#ff6666" : "#aeb8eb").text_color("#ffffa0"))
              .child(svg(`${ICONS}/${iconName}.svg`).size(11)),
          ),
      );
  }

  send(p) {
    const fail = (body) => notify({ title: "Can't send to the other screen", body, level: "warning" });
    exec("/bin/sh", [`${appHome()}/mods/mc-pane/send-to-other.sh`, appHome(), p.terminal, p.tab])
      .then((r) => { if (r.code !== 0) fail(r.stderr.trim()); })
      .catch((e) => fail(String(e?.message ?? e)));
  }

  render() {
    const p = this.me();
    if (!p) return div();
    const dark = Boolean(settings().dark);
    const name = (p.program?.agent && told(p)) || ((p.program?.agent || p.program?.shell) && p.program.name) || p.title || p.program?.name || "shell";
    const pic = icon(p.program, 14, dark ? "#ffffff" : "#2b2b2b");
    const st = p.status;
    const pane = p.pane;
    const barBg = dark ? "#383838" : "#b8b8b8";
    const hi = dark ? "#5c5c5c" : "#e4e4e4";
    const lo = dark ? "#222222" : "#6c6c6c";
    const titleColor = p.focused ? (dark ? "#ffffa0" : "#1a4d10") : (dark ? "#ffffff" : "#2b2b2b");
    const pathColor = dark ? "#a0a0a0" : "#555555";

    return div()
      .id(`pane-head-${pane}`)
      .size_full()
      .bg(barBg)
      .border_b(2)
      .border_color("#000000")
      .on_hover((hovered, cx) => {
        this.hovered = hovered;
        cx.notify();
      })
      .on_click(() => run("pane.focus", { pane }))
      .child(
        div()
          .size_full()
          .border_b(1)
          .border_color(lo)
          .child(
            h_flex()
              .size_full()
              .px(10)
              .gap(8)
              .items_center()
              .border_t(1)
              .border_color(hi)
              .font_family(FONT)
              .text_size(11.5)
              .when(Boolean(pic), (el) => el.child(pic))
              .when(Boolean(p.terminal), (el) =>
                el.child(svg(machineIcon(p)).size(14).flex_none().text_color(dark ? "#d8d8d8" : "#383838")),
              )
              .child(div().flex_none().truncate().max_w(360).text_color(titleColor).child(name))
              .child(div().flex_1().truncate().text_size(10.5).text_color(pathColor).child(folder(p.cwd)))
              .when(st === "working", (el) =>
                el.child(svg(`${ICONS}/mc-ring.svg`).size(14).flex_none().text_color("#ffaa00").spin(1200)),
              )
              .when(st === "blocked", (el) =>
                el.child(
                  div()
                    .flex_none()
                    .border_2()
                    .border_color("#000000")
                    .bg("#b01818")
                    .child(
                      div()
                        .border_t(1)
                        .border_l(1)
                        .border_color("#ff6666")
                        .px(6)
                        .py(1)
                        .text_size(9.5)
                        .text_color("#ffffff")
                        .child("NEEDS YOU"),
                    ),
                ),
              )
              .when(st === "done", (el) =>
                el.child(svg(`${ICONS}/mc-check.svg`).size(15).flex_none().text_color(dark ? "#55ff55" : "#228822")),
              )
              .when(this.hovered, (el) =>
                el
                  .when(Boolean(p.terminal), (el) => el.child(this.button(`ph-s-${pane}`, "monitor", () => this.send(p))))
                  .child(this.button(`ph-r-${pane}`, "split-right", "pane.split", { direction: "right", pane }))
                  .child(this.button(`ph-d-${pane}`, "split-down", "pane.split", { direction: "down", pane }))
                  .child(this.button(`ph-z-${pane}`, p.zoomed ? "unzoom" : "zoom", "pane.zoom", { pane }))
                  .child(this.button(`ph-x-${pane}`, "x", "pane.close", { pane }, true)),
              ),
          ),
      );
  }
}
