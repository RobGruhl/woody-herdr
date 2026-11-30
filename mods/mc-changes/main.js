// Minecraft Options Changes panel: blocky 2px black frame, beveled header with
// green/red pixel diff counters, recessed diff viewer, classic Minecraft text
// input box (#000000 fill + #a0a0a0/#ffffff border), and beveled Commit button.
import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex, InputState, Input, Scrollbar, v_virtual_list } from "gpui-base";
import { spaces, panes, focused, exec, readTextFile, watchFolder, theme, settings } from "herdr";

const FONT = "Monocraft";
const ICONS = "mods/mc-pane/icons";

function location() {
  const space = spaces().find((s) => s.active), f = focused();
  const pane = f?.pane ? panes().find((p) => p.pane === f.pane) : null;
  const on = f?.pane === null ? (f.terminal?.includes("/") ? f.terminal.split("/")[0] : null) : space?.machine ?? null;
  return { cwd: pane?.cwd || f?.cwd || space?.folder, on };
}
const key = () => JSON.stringify(location());
const READ = ["--no-optional-locks", "-c", "core.fsmonitor=false", "-c", "diff.autoRefreshIndex=false"];
const countLines = (text) => (text ? text.split("\n").length - Number(text.endsWith("\n")) : 0);

function diffRows(lines) {
  let old = 0, next = 0;
  return lines.map((line) => {
    const match = /^@@ -(\d+)(?:,\d+)? \+(\d+)/.exec(line);
    if (match) { old = +match[1]; next = +match[2]; return { kind: "@", text: line }; }
    const kind = line[0];
    if (kind === "-") return { kind, number: old++, text: line.slice(1) || " " };
    if (kind === "+") return { kind, number: next++, text: line.slice(1) || " " };
    if (kind === " ") { old++; return { kind, number: next++, text: line.slice(1) || " " }; }
    return { kind: "", text: line };
  });
}

export default class McChanges extends View {
  init(_props, cx) {
    this.files = [];
    this.rows = [];
    this.diffWidth = 0;
    this.message = "";
    this.handle = cx.focus_handle();
    this.input = InputState.new({ placeholder: "Commit message" });
    this.input.on("change", (_e, cx) => {
      const hadMessage = Boolean(this.message.trim());
      this.message = this.input.value();
      if (hadMessage !== Boolean(this.message.trim())) cx.notify();
    });
    this.input.on("submit", (_e, cx) => this.commit(cx));
    this.input.on("focus", (_e, cx) => { this.typing = true; cx.notify(); });
    this.input.on("blur", (_e, cx) => { this.typing = false; cx.notify(); });
    this.refresh(cx);
    cx.timer.every(10000, (cx) => this.refresh(cx));
  }

  watch(root, cx) {
    if (this.on || this.watched === root) return;
    this.watched = root;
    cx.spawn(async (cx) => {
      try {
        while (this.watched === root) {
          await watchFolder(root);
          if (this.watched === root) this.refresh(cx);
        }
      } catch {
        this.watched = null;
      }
    });
  }

  refresh(cx) {
    if (this.loading || this.busy) return;
    const { cwd, on } = location(), context = key();
    if (context !== this.context) {
      this.context = context;
      this.root = null;
      this.files = [];
      this.open = null;
      this.setLines([]);
      this.message = "";
      this.input.set_value("");
      this.error = null;
      this.note = null;
      this.watched = null;
      this.closed = false;
      this.limited = false;
    }
    if (!cwd) return;
    this.loading = true;
    cx.spawn(async (cx) => {
      try {
        const top = await exec("git", ["rev-parse", "--show-toplevel"], { cwd, on });
        if (key() !== context) return;
        if (top.code !== 0) {
          this.root = null;
          this.files = [];
          this.setLines([]);
          this.open = null;
          this.error = "Not a git repository";
          return;
        }
        const root = top.stdout.trim(), git = (args) => exec("git", [...READ, ...args], { cwd: root, on });
        const status = await git(["status", "--porcelain=v1", "-z", "--no-renames", "--untracked-files=all"]);
        if (status.code !== 0) throw new Error(status.stderr);
        const head = await git(["rev-parse", "--verify", "HEAD"]);
        const stats = {};
        const results = head.code === 0
          ? [await git(["diff", "HEAD", "--numstat", "-z", "--no-renames"])]
          : [await git(["diff", "--cached", "--numstat", "-z", "--no-renames"]), await git(["diff", "--numstat", "-z", "--no-renames"])];
        for (const result of results) {
          if (result.code !== 0) throw new Error(result.stderr);
          for (const entry of result.stdout.split("\0")) {
            const [a, d, ...parts] = entry.split("\t");
            if (!parts.length) continue;
            const path = parts.join("\t"), old = stats[path] ?? { add: 0, del: 0 };
            stats[path] = { add: old.add + (Number(a) || 0), del: old.del + (Number(d) || 0), binary: a === "-" };
          }
        }
        const files = [];
        const entries = status.stdout.split("\0").filter(Boolean);
        for (const entry of entries.slice(0, 1000)) {
          const xy = entry.slice(0, 2), path = entry.slice(3), fresh = xy === "??";
          const conflict = xy.includes("U") || xy === "AA" || xy === "DD";
          const s = conflict ? "U" : xy.includes("D") ? "D" : fresh || xy.includes("A") ? "A" : "M";
          const stat = stats[path] ?? { add: 0, del: 0 };
          files.push({ path, status: s, fresh, ...stat });
        }
        if (key() !== context) return;
        this.root = root;
        this.on = on;
        this.hasHead = head.code === 0;
        this.files = files;
        this.limited = entries.length > 1000;
        this.error = null;
        this.watch(root, cx);
        if (this.open && !files.some((f) => f.path === this.open)) { this.open = null; this.setLines([]); }
        if (!this.open && !this.closed && files.length) this.open = files[0].path;
        if (this.open) {
          try { await this.load(this.open, context); }
          catch { if (key() === context) this.setLines(["Cannot preview this diff (too large or unreadable)"]); }
        }
      } catch (e) {
        if (key() === context) this.error = String(e);
      } finally {
        this.loading = false;
        cx.notify();
      }
    });
  }

  async load(path, context) {
    const file = this.files.find((f) => f.path === path), root = this.root, on = this.on;
    if (!file) return;
    let lines;
    if (file.fresh || (!this.hasHead && file.status === "A")) {
      const text = await readTextFile(`${root}/${path}`, { on }).catch(() => null);
      if (text === null) lines = ["Cannot preview this file (binary, too large, or unreadable)"];
      else if (text.includes("\0")) lines = ["Binary file · no text diff"];
      else {
        file.add = countLines(text);
        lines = [`@@ -0,0 +1,${file.add} @@`, ...text.slice(0, 400000).replace(/\n$/, "").split("\n").slice(0, 1500).map((l) => `+${l}`)];
      }
    } else {
      const r = await exec("git", [...READ, "diff", ...(this.hasHead ? ["HEAD"] : []), "--no-ext-diff", "--no-textconv", "--no-color", "--", path], { cwd: root, on });
      if (r.code !== 0) throw new Error(r.stderr);
      const all = r.stdout.replace(/\n$/, "").split("\n"), first = all.findIndex((l) => l.startsWith("@@"));
      lines = first < 0 ? [file.binary ? "Binary file changed" : "No text diff available"] : all.slice(first);
    }
    if (key() === context && this.open === path) {
      this.setLines(lines.slice(0, 1500).map((line) => (line.length > 4000 ? line.slice(0, 4000) + "… (line truncated)" : line)));
    }
  }

  setLines(lines) {
    this.rows = diffRows(lines);
    this.diffWidth = Math.max(300, ...lines.map((line) => line.length * 7 + 50));
  }

  pick(path, cx) {
    this.open = this.open === path ? null : path;
    this.setLines([]);
    this.note = null;
    this.closed = !this.open;
    const context = this.context;
    if (this.open) {
      cx.spawn(async (cx) => {
        try { await this.load(path, context); }
        catch (e) { if (key() === context && this.open === path) this.note = `Cannot preview this diff (too large or unreadable): ${e}`; }
        cx.notify();
      });
    }
    cx.notify();
  }

  commit(cx) {
    if (!this.message.trim() || !this.root || this.busy || this.loading || this.context !== key()) return;
    const root = this.root, on = this.on, context = this.context, message = this.message.trim();
    this.busy = true;
    this.note = null;
    cx.spawn(async (cx) => {
      try {
        for (const args of [["add", "-A"], ["commit", "-m", message]]) {
          const r = await exec("git", args, { cwd: root, on });
          if (r.code !== 0) throw new Error((r.stderr || r.stdout).trim());
        }
        if (key() === context) { this.message = ""; this.input.set_value(""); }
      } catch (e) {
        if (key() === context) this.note = `Commit failed: ${e}`;
      } finally {
        this.busy = false;
        this.refresh(cx);
        cx.notify();
      }
    });
    cx.notify();
  }

  diffRow({ kind, number, text }, dark) {
    if (kind === "@") return div().w_full().px(10).h(20).flex_none().truncate().bg(dark ? "#2c2c34" : "#d0c8b0").text_color(dark ? "#55ffff" : "#006688").child(text);
    return h_flex()
      .w_full()
      .h(20)
      .flex_none()
      .gap(10)
      .when(kind === "+", (e) => e.bg(dark ? "#55ff5522" : "#22992224"))
      .when(kind === "-", (e) => e.bg(dark ? "#ff555522" : "#cc222224"))
      .child(div().w(30).flex_none().text_right().text_color(dark ? "#808080" : "#666666").child(number === undefined ? "" : String(number)))
      .child(div().flex_1().min_w(0).truncate().child(text));
  }

  render(cx) {
    if (key() !== this.context) this.refresh(cx);
    const dark = Boolean(settings().dark);
    const add = this.files.reduce((n, f) => n + f.add, 0);
    const del = this.files.reduce((n, f) => n + f.del, 0);
    const enabled = Boolean(this.message.trim() && this.root && !this.busy && !this.loading);
    const headerBg = dark ? "#383838" : "#b8b8b8";
    const wellBg = dark ? "#141210d8" : "#e6dcc2";
    const fg = dark ? "#ffffff" : "#222222";
    const dim = dark ? "#a0a0a0" : "#555555";

    return v_flex()
      .id("changes")
      .size_full()
      .min_h(0)
      .overflow_hidden()
      .bg(wellBg)
      .border_2()
      .border_color("#000000")
      .text_color(fg)
      .text_size(12)
      .track_focus(this.handle)
      .on_key_down((e, cx) => {
        if (e.key === "escape" && this.typing) {
          this.typing = false;
          this.handle.focus();
          cx.stop_propagation();
          cx.notify();
        }
      })
      .child(
        h_flex()
          .h(34)
          .flex_none()
          .px(10)
          .gap(8)
          .items_center()
          .bg(headerBg)
          .border_b(2)
          .border_color("#000000")
          .font_family(FONT)
          .child(svg(`${ICONS}/branch.svg`).size(13).flex_none().text_color(dark ? "#ffff55" : "#3f3f3f"))
          .child(div().text_size(12).text_color(dark ? "#ffff55" : "#2b2b2b").child("Changes"))
          .child(
            div()
              .px(5)
              .py(1)
              .border_1()
              .border_color("#000000")
              .bg(dark ? "#222222" : "#9c9c9c")
              .text_size(9.5)
              .text_color(dark ? "#c6c6c6" : "#1f1f1f")
              .child(`${this.files.length} files`),
          )
          .child(div().flex_1())
          .child(div().text_size(10.5).text_color(dark ? "#55ff55" : "#228822").child(`+${add}`))
          .child(div().text_size(10.5).text_color(dark ? "#ff5555" : "#cc2222").child(`−${del}`)),
      )
      .child(
        v_flex()
          .id("changes-list")
          .flex_none()
          .h(Math.min(200, Math.max(44, this.files.length * 26 + 12)))
          .overflow_y_scrollbar()
          .p(6)
          .border_b(2)
          .border_color("#000000")
          .children(
            this.files.map((f) => {
              const parts = f.path.split("/"), name = parts.pop();
              const on = this.open === f.path;
              return h_flex()
                .id(`change-${f.path}`)
                .h(26)
                .flex_none()
                .px(8)
                .gap(8)
                .items_center()
                .font_family(FONT)
                .text_size(11)
                .cursor_pointer()
                .border_1()
                .border_color(on ? "#ffffff" : "#00000000")
                .when(on, (e) => e.bg(dark ? "#000000c8" : "#6f6f6f"))
                .hover((s) => s.bg(dark ? "#ffffff18" : "#00000018"))
                .on_click((_e, cx) => this.pick(f.path, cx))
                .child(div().w(14).text_size(10.5).text_color(f.status === "A" ? "#55ff55" : f.status === "D" || f.status === "U" ? "#ff5555" : "#ffaa00").child(f.status))
                .child(
                  h_flex()
                    .flex_1()
                    .min_w(0)
                    .child(div().text_color(dim).truncate().child(parts.length ? parts.join("/") + "/" : ""))
                    .child(div().max_w(240).min_w(0).truncate().text_color(on ? "#ffffa0" : fg).child(name)),
                )
                .when(f.add > 0, (e) => e.child(div().text_size(10).text_color(dark ? "#55ff55" : "#228822").child(`+${f.add}`)))
                .when(f.del > 0, (e) => e.child(div().text_size(10).text_color(dark ? "#ff5555" : "#cc2222").child(`−${f.del}`)));
            }),
          )
          .when(!this.files.length, (e) =>
            e.child(div().p(8).font_family(FONT).text_size(11).text_color(dim).child(this.error || (this.loading ? "Loading changes…" : this.root ? "No uncommitted changes" : "No folder"))),
          ),
      )
      .when(this.limited, (el) => el.child(div().px(10).py(4).font_family(FONT).text_size(10).text_color(dim).child("Showing the first 1,000 changed files")))
      .child(
        div()
          .flex_1()
          .min_h(0)
          .relative()
          .font_family(settings().font_family ?? FONT)
          .text_size(11)
          .child(
            div()
              .id("changes-diff-x")
              .size_full()
              .overflow_x_scrollbar()
              .child(
                div()
                  .w_full()
                  .min_w(this.diffWidth)
                  .h_full()
                  .child(
                    v_virtual_list(
                      "changes-diff",
                      this.rows.length,
                      20,
                      (i) => String(i),
                      (range) => this.rows.slice(range.start, range.end).map((row) => this.diffRow(row, dark)),
                    ).size_full(),
                  ),
              ),
          )
          .child(Scrollbar.vertical("changes-diff").viewport_from_layout().absolute().inset_0())
          .when(!this.open && this.files.length > 0, (e) =>
            e.child(div().absolute().top(6).px(12).font_family(FONT).text_color(dim).child("Select a file to view its changes")),
          ),
      )
      .when(Boolean(this.note), (e) => e.child(div().px(10).pb(6).font_family(FONT).text_size(10.5).text_color("#ff5555").child(this.note)))
      .child(
        // Authentic Minecraft Text Input Box (#000000 fill + #a0a0a0/#ffffff border) + beveled stone Commit button
        h_flex()
          .flex_none()
          .p(8)
          .gap(8)
          .bg(headerBg)
          .border_t(2)
          .border_color("#000000")
          .child(
            div()
              .id("commit-message")
              .flex_1()
              .min_w(0)
              .h(30)
              .px(8)
              .flex()
              .items_center()
              .bg("#000000")
              .border_2()
              .border_color(this.typing ? "#ffffff" : "#a0a0a0")
              .cursor_text()
              .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
              .child(Input.new(this.input).h_full().text_size(12).text_color("#ffffff")),
          )
          .child(
            div()
              .id("commit")
              .h(30)
              .border_2()
              .border_color("#000000")
              .when(enabled, (e) => e.cursor_pointer().hover((s) => s.border_color("#ffffff")))
              .on_click((_e, cx) => this.commit(cx))
              .child(
                div()
                  .size_full()
                  .bg(enabled ? "#5b7c46" : "#3b3b3b")
                  .border_b(2)
                  .border_r(2)
                  .border_color(enabled ? "#354d27" : "#222222")
                  .when(enabled, (e) => e.hover((s) => s.bg("#7a86bf").border_color("#474f7a")))
                  .child(
                    div()
                      .size_full()
                      .px(12)
                      .flex()
                      .items_center()
                      .border_t(2)
                      .border_l(2)
                      .border_color(enabled ? "#89b56c" : "#525252")
                      .font_family(FONT)
                      .text_size(11.5)
                      .text_color(enabled ? "#ffffff" : "#808080")
                      .when(enabled, (e) => e.hover((s) => s.border_color("#aeb8eb").text_color("#ffffa0")))
                      .child(this.busy ? "Saving…" : "Commit"),
                  ),
              ),
          ),
      );
  }
}
