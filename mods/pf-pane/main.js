// CRT / Industrial Monitor inner pane header for `print-factory`.
// Sits inside the recessed CRT screen glass above each live terminal pane.
import { View, div, svg, image } from "gpui-kit";
import { h_flex } from "gpui-base";
import { panes, props, run, home, exec, appHome, notify, shared } from "herdr";

const ICONS = "mods/paper-pane";

function icon(p, size, color) {
  if (!p?.icon) return null;
  return p.tint ? svg(p.icon).size(size).flex_none().text_color(color) : image(p.icon).w(size).h(size).flex_none();
}

function told(p) {
  const live = (p.title ?? "").replace(/^[^\p{L}\p{N}]+/u, "").trim();
  if (!live || live === p.program?.name || live.toLowerCase() === p.program?.key) return null;
  return /^[~/]|^[A-Za-z]:\\/.test(live) || live.includes("@") ? null : live;
}

function folder(cwd) {
  if (!cwd) return "";
  const h = home();
  return cwd === h ? "~" : cwd.startsWith(h + "/") ? "~" + cwd.slice(h.length) : cwd;
}

export default class PfPane extends View {
  init() { this.hovered = false; }

  me() {
    return panes().find((p) => p.pane === props()?.pane);
  }

  button(id, iconName, command, args) {
    return div()
      .id(id)
      .p(3)
      .rounded(3)
      .text_color("#7d9489")
      .hover((s) => s.bg("#27332f").text_color("#ff8c42"))
      .cursor_pointer()
      .on_click((_e, cx) => {
        cx.stop_propagation();
        if (typeof command === "function") command();
        else run(command, args);
      })
      .when(typeof command === "function", (el) => el.tooltip("Send to the other screen"))
      .child(svg(`${ICONS}/${iconName}.svg`).size(12));
  }

  send(p) {
    const fail = (body) => notify({ title: "Can't send to the other screen", body, level: "warning" });
    exec("/bin/sh", [`${appHome()}/mods/pf-pane/send-to-other.sh`, appHome(), p.terminal, p.tab])
      .then((r) => { if (r.code !== 0) fail(r.stderr.trim()); })
      .catch((e) => fail(String(e?.message ?? e)));
  }

  render() {
    const p = this.me();
    if (!p) return div();
    const name = (p.program?.agent && told(p)) || ((p.program?.agent || p.program?.shell) && p.program.name) || p.title || p.program?.name || "shell";
    const pic = icon(p.program, 13, "#ff8c42");
    const st = p.status;
    const pane = p.pane;

    return h_flex()
      .id(`pf-head-${pane}`)
      .size_full()
      .px(10)
      .gap(8)
      .items_center()
      .bg("#151c1a")
      .border_b(1)
      .border_color("#293632")
      .text_size(11.5)
      .on_hover((hovered, cx) => { this.hovered = hovered; cx.notify(); })
      .on_click(() => run("pane.focus", { pane }))
      .child(div().size(6).rounded_full().bg(p.focused ? "#ff8c42" : "#44544e").flex_none())
      .when(Boolean(pic), (el) => el.child(pic))
      .child(div().flex_none().truncate().max_w(340).font_semibold().text_color(p.focused ? "#eef7f1" : "#9db0a6").child(name))
      .child(div().flex_1().truncate().text_size(11).text_color("#687d73").child(folder(p.cwd)))
      .when(st === "working", (el) =>
        el.child(
          h_flex()
            .gap(5)
            .px(6)
            .py(1)
            .rounded(3)
            .bg("#f2b84b22")
            .border_1()
            .border_color("#f2b84b66")
            .items_center()
            .child(div().size(5).rounded_full().bg("#f2b84b"))
            .child(div().text_size(10).font_semibold().text_color("#f2b84b").child("WORKING")),
        ),
      )
      .when(st === "blocked", (el) =>
        el.child(
          div()
            .px(6)
            .py(1)
            .rounded(3)
            .bg("#cc3535")
            .text_size(10)
            .font_bold()
            .text_color("#ffffff")
            .child("NEEDS YOU"),
        ),
      )
      .when(st === "done", (el) =>
        el.child(
          div()
            .px(6)
            .py(1)
            .rounded(3)
            .bg("#63d47122")
            .border_1()
            .border_color("#63d47166")
            .text_size(10)
            .font_semibold()
            .text_color("#63d471")
            .child("DONE"),
        ),
      )
      .when(this.hovered, (el) =>
        el
          .when(Boolean(p.terminal), (el) => el.child(this.button(`pf-s-${pane}`, "ink/monitor", () => this.send(p))))
          .child(this.button(`pf-r-${pane}`, "split-right", "pane.split", { direction: "right", pane }))
          .child(this.button(`pf-d-${pane}`, "split-down", "pane.split", { direction: "down", pane }))
          .child(this.button(`pf-z-${pane}`, p.zoomed ? "unzoom" : "zoom", "pane.zoom", { pane }))
          .child(this.button(`pf-x-${pane}`, "close", "pane.close", { pane })),
      );
  }
}
