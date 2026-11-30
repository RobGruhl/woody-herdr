// Minecraft Options sidebar: Terminals above Agents inside a recessed dark
// scrolling list well (just like Minecraft's Controls / Server List / Resource
// Packs screen), with blocky pixel selection frames, Minecraft dye-colored
// space stripes, 16x16 pixel machine & status icons, and a beveled redstone
// NEEDS YOU badge.
import { View, div, image, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { agents, terminals, panes, focused, spaces, run, theme, shared, setShared, setAgentOrder, openOverlay, closeOverlay, props, window, layout, settings, exec } from "herdr";

const FONT = "Monocraft";
const ICONS = "mods/mc-pane/icons";

// Eight iconic Minecraft ore/wool accent colors for the left space stripe.
const DYES = ["#55ff55", "#55ffff", "#ffaa00", "#ff55ff", "#5599ff", "#ff5555", "#ffff55", "#c6c6c6"];
const dyeOf = (id) => DYES[[...String(id ?? "")].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7) % DYES.length];

const machineIcon = (machine) => `${ICONS}/${!machine ? (shared("machine.local") === "mini" ? "mini" : "laptop")
  : /mini/i.test(machine) ? "mini" : /phone/i.test(machine) ? "phone" : /laptop|book/i.test(machine) ? "laptop" : "server"}.svg`;

const stacked = (pic, machine, color) => v_flex().flex_none().items_center().gap(2)
  .when(Boolean(pic), (el) => el.child(pic))
  .child(svg(machineIcon(machine)).size(13).flex_none().text_color(color));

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

const clean = (s) => (s ?? "").replace(/^[^\p{L}\p{N}]+/u, "").trim();

function leadPanes(all) {
  const leads = new Map();
  for (const p of all) {
    if (!p.terminal) continue;
    const current = leads.get(p.tab);
    if (!current || (!current.program?.agent && (p.program?.agent || (!current.focused && p.focused)))) leads.set(p.tab, p);
  }
  return leads;
}

function title(tab, l) {
  const prog = l?.program?.name;
  const live = clean(l?.title);
  const telling = live && live !== prog && !/^[~/]|^[A-Za-z]:\\/.test(live) && !live.includes("@") && live.toLowerCase() !== l?.program?.key;
  return (tab.name === prog || !tab.named) && telling ? live : tab.name;
}

const RANK = { blocked: 4, done: 3, working: 2, idle: 1 };
const kidStatus = (k, listed) => {
  const s = listed.get(k.address) ?? k.status;
  return s === "error" ? "blocked" : s === "done" ? "idle" : s;
};

const SORTS = [
  { id: "viewed", label: "Least recently viewed", icon: `${ICONS}/eye.svg` },
  { id: "priority", label: "Priority", icon: `${ICONS}/clock.svg` },
  { id: "grouped", label: "Grouped by space", icon: `${ICONS}/layers.svg` },
];
const sortOf = () => SORTS.find((s) => s.id === shared("agents.sort")) ?? SORTS[0];
const SECTION = { 4: "Needs You", 3: "Done", 2: "Working", 1: "Idle" };
const SECTION_STATUS = { 4: "blocked", 3: "done", 2: "working" };

function duration(ms) {
  const m = Math.floor(ms / 60000);
  if (m < 1) return "<1m";
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h}h` : `${Math.floor(h / 24)}d`;
}

function icon(p, size, color) {
  if (!p?.icon) return null;
  return p.tint ? svg(p.icon).size(size).flex_none().text_color(color) : image(p.icon).w(size).h(size).flex_none();
}

// Mini beveled square stone button (used for + and Sort in section headers)
function miniStoneBtn(id, iconPath, action, tip) {
  return div()
    .id(id)
    .size(22)
    .flex_none()
    .border_2()
    .border_color("#000000")
    .cursor_pointer()
    .hover((s) => s.border_color("#ffffff"))
    .when(Boolean(tip), (el) => el.tooltip(tip))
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
            .child(svg(iconPath).size(11)),
        ),
    );
}

// Beveled Minecraft redstone "NEEDS YOU" badge
function needsYouBadge(compact) {
  return div()
    .flex_none()
    .border_2()
    .border_color("#000000")
    .bg("#b01818")
    .child(
      div()
        .border_b(1)
        .border_r(1)
        .border_color("#5e0909")
        .child(
          div()
            .border_t(1)
            .border_l(1)
            .border_color("#ff6666")
            .px(compact ? 4 : 5)
            .py(1)
            .font_family(FONT)
            .text_size(9.5)
            .text_color("#ffffff")
            .child(compact ? "!" : "NEEDS YOU"),
        ),
    );
}

export default class McAgents extends View {
  init(_props, cx) {
    if (props()?.sortMenu) return;
    exec("pmset", ["-g", "batt"]).then((r) => {
      const local = r.code === 0 && !r.stdout.includes("InternalBattery") ? "mini" : "laptop";
      if (shared("machine.local") !== local) setShared("machine.local", local);
    }).catch(() => {});
    this.folded = new Set();
    this.changed = JSON.parse(localStorage.getItem("changed") ?? "{}");
    this.viewed = JSON.parse(localStorage.getItem("viewed") ?? "{}");
    this.looking = localStorage.getItem("looking");
    this.pendingPins = JSON.parse(localStorage.getItem("pins") ?? "[]");
    if (!this.pendingPins.length) localStorage.removeItem("pins");
    this.migratingPins = new Set();
    cx.timer.every(30000, (cx) => cx.notify());
  }

  track(list, now) {
    let dirty = false;
    for (const a of list) {
      const s = a.status === "done" ? "idle" : a.status;
      if (this.changed[a.address]?.s === s) continue;
      this.changed[a.address] = { s, at: now };
      dirty = true;
    }
    if (!dirty) return;
    const listed = new Set(list.map((a) => a.address));
    for (const [k, c] of Object.entries(this.changed)) if (!listed.has(k) && now - c.at > 30 * 86400000) delete this.changed[k];
    localStorage.setItem("changed", JSON.stringify(this.changed));
  }

  migratePins(all) {
    const listed = new Map(all.filter((t) => t.state === "live").map((t) => [t.address, t]));
    const pending = this.pendingPins.filter((address) => {
      const terminal = listed.get(address);
      if (!terminal) return true;
      if (terminal.labels?.["herdr.pinned"]) return false;
      if (!this.migratingPins.has(address)) {
        this.migratingPins.add(address);
        run("terminal.pin", { terminal: address, pinned: true });
      }
      return true;
    });
    if (pending.length === this.pendingPins.length) return;
    this.pendingPins = pending;
    if (pending.length) localStorage.setItem("pins", JSON.stringify(pending));
    else localStorage.removeItem("pins");
  }

  since(a) { return this.changed[a.address]?.at ?? 0; }

  look(list, all, now) {
    const listed = new Set(list.map((a) => a.address));
    let cur = list.find((a) => a.focused)?.address ?? focused()?.agent ?? null;
    for (let hops = 0; cur && !listed.has(cur) && hops < 16; hops++) cur = all.find((k) => k.address === cur)?.parent ?? null;
    if (!cur || !listed.has(cur) || cur === this.looking) return;
    if (this.looking) this.viewed[this.looking] = now;
    this.looking = cur;
    for (const [k, at] of Object.entries(this.viewed)) if (!listed.has(k) && now - at > 30 * 86400000) delete this.viewed[k];
    localStorage.setItem("viewed", JSON.stringify(this.viewed));
    localStorage.setItem("looking", cur);
  }

  seen(a) { return this.viewed[a.address] ?? 0; }

  hold(list) {
    const cur = list.find((a) => a.focused);
    const same = cur && cur.address === this.held?.address;
    if (!same || cur.status !== "idle") this.held = cur ? { address: cur.address, rank: RANK[cur.status] ?? 0 } : null;
  }

  rank(a) {
    const sawDone = a.address === this.held?.address && this.held.rank === RANK.done && a.status === "idle";
    return sawDone ? RANK.done : RANK[a.status] ?? 0;
  }

  sortMenu() {
    const on = sortOf().id;
    const dark = Boolean(settings().dark);
    const panelBg = dark ? "#242424" : "#c6c6c6";
    const hi = dark ? "#525252" : "#ffffff";
    const lo = dark ? "#141414" : "#555555";
    return div()
      .size_full()
      .border_2()
      .border_color("#000000")
      .bg(panelBg)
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
              .text_size(11.5)
              .child(div().px(4).pb(4).text_size(11).text_color(dark ? "#ffff55" : "#3f3f3f").child("Sort Agents"))
              .children(
                SORTS.map((s) => {
                  const chosen = s.id === on;
                  return div()
                    .id(`sort-${s.id}`)
                    .h(32)
                    .flex_none()
                    .border_2()
                    .border_color(chosen ? "#ffffff" : "#000000")
                    .cursor_pointer()
                    .hover((el) => el.border_color("#ffffff"))
                    .on_click(() => {
                      setShared("agents.sort", s.id);
                      closeOverlay(props().overlay);
                    })
                    .child(
                      div()
                        .size_full()
                        .bg(chosen ? "#5b7c46" : "#6f6f6f")
                        .border_b(2)
                        .border_r(2)
                        .border_color(chosen ? "#354d27" : "#454545")
                        .hover((el) => el.bg("#7a86bf").border_color("#474f7a"))
                        .child(
                          h_flex()
                            .size_full()
                            .px(8)
                            .gap(8)
                            .items_center()
                            .border_t(2)
                            .border_l(2)
                            .border_color(chosen ? "#89b56c" : "#aaaaaa")
                            .text_color(chosen ? "#ffffa0" : "#ffffff")
                            .hover((el) => el.border_color("#aeb8eb").text_color("#ffffa0"))
                            .child(svg(s.icon).size(14).flex_none())
                            .child(div().flex_1().truncate().child(s.label))
                            .when(chosen, (el) => el.child(svg(`${ICONS}/mc-check.svg`).size(13).flex_none().text_color("#55ff55"))),
                        ),
                    );
                }),
              ),
          ),
      );
  }

  peek(addr) { run("terminal.peek", { terminal: addr }); }

  tree(all, addr, lead = []) {
    const kids = all.filter((k) => k.parent === addr && k.state === "live");
    return kids.flatMap((k, i) => {
      const last = i === kids.length - 1;
      return [
        { t: k, lines: [...lead, last ? "└" : "├"] },
        ...this.tree(all, k.address, [...lead, last ? "" : "│"]),
      ];
    });
  }

  status(a, compact = false) {
    if (a.status === "working") {
      return svg(`${ICONS}/mc-ring.svg`).size(14).flex_none().text_color("#ffaa00").spin(1200);
    }
    if (a.status === "blocked") {
      return needsYouBadge(compact);
    }
    if (a.status === "done") {
      return svg(`${ICONS}/mc-check.svg`).size(15).flex_none().text_color("#55ff55");
    }
    return svg(`${ICONS}/mc-idle.svg`).size(10).mx(2).flex_none().text_color("#808080");
  }

  subRow(s, shown, compact, dark) {
    const k = s.t;
    const st = kidStatus(k, this.listed);
    const pic = icon(k.program, 13, dark ? "#ffffff" : "#2b2b2b");
    const on = k.address === shown;
    return h_flex()
      .id(`sub-${k.address}`)
      .pl(34)
      .pr(8)
      .h(26)
      .mb(2)
      .flex_none()
      .gap(0)
      .items_center()
      .font_family(FONT)
      .text_size(11)
      .border_1()
      .border_color(on ? "#ffffff" : "#00000000")
      .when(on, (el) => el.bg("#000000b0"))
      .hover((el) => el.bg(dark ? "#ffffff18" : "#00000018"))
      .on_click(() => this.peek(k.address))
      .children(
        s.lines.map((l) =>
          div()
            .self_start()
            .mt(-4)
            .w(9)
            .h(17)
            .mr(4)
            .flex_none()
            .when(Boolean(l), (el) => el.border_l(2).border_color(dark ? "#666666" : "#555555"))
            .when(l === "└" || l === "├", (el) => el.border_b(2)),
        ),
      )
      .when(Boolean(pic), (el) => el.child(div().mr(7).child(pic)))
      .child(
        div()
          .flex_1()
          .truncate()
          .text_color(on ? "#ffffa0" : dark ? "#c6c6c6" : "#383838")
          .child(k.name || k.template || k.program?.name || k.address),
      )
      .child(this.status({ status: st }, compact));
  }

  // Blocky Minecraft Server/Options list slot card
  slot(id, on, space, height, dark) {
    const bg = on
      ? (dark ? "#0b0b0be0" : "#5b7c46")
      : (dark ? "#1a1816cc" : "#6b6b6b");
    const hoverBg = on
      ? (dark ? "#141418ee" : "#678d50")
      : (dark ? "#2c2b34dd" : "#7a86bf");
    const border = on ? "#ffffff" : "#000000";
    return h_flex()
      .id(id)
      .relative()
      .pl(12)
      .pr(8)
      .h(height)
      .mb(4)
      .flex_none()
      .overflow_hidden()
      .items_center()
      .gap(8)
      .border_2()
      .border_color(border)
      .bg(bg)
      .hover((el) => el.bg(hoverBg).border_color(on ? "#ffffff" : "#a0a0a0"))
      .child(div().absolute().left(0).top(0).bottom(0).w(4).bg(dyeOf(space)));
  }

  heading(text, dark) {
    return div()
      .font_family(FONT)
      .text_size(11.5)
      .text_color(dark ? "#ffff55" : "#3f3f3f")
      .child(text);
  }

  terminalsSection(t, collapsed, list, leads, dark) {
    const agentSpaces = new Set(list.map((a) => a.space));
    const here = focused()?.space;
    const shells = spaces()
      .filter((s) => !agentSpaces.has(s.id))
      .map((s) => ({ s, lead: leads.get((s.tabs.find((tb) => tb.active) ?? s.tabs[0])?.id) }))
      .filter((x) => x.lead);

    const rows = shells.map(({ s, lead }) => {
      const pic = icon(lead.program, 15, "#ffffff") ?? svg(`${ICONS}/terminal.svg`).size(15).flex_none().text_color("#d8d8d8");
      const on = s.id === here;
      if (collapsed) {
        return h_flex()
          .id(`tm-${s.id}`)
          .h(28)
          .flex_none()
          .items_center()
          .justify_center()
          .border_1()
          .border_color(on ? "#ffffff" : "#00000000")
          .when(on, (el) => el.bg("#000000a0"))
          .hover((el) => el.bg("#ffffff18"))
          .on_click(() => run("pane.focus", { pane: lead.pane }))
          .child(pic);
      }
      const close = div()
        .id(`tm-close-${s.id}`)
        .flex_none()
        .p(3)
        .border_1()
        .border_color("#000000")
        .bg("#6f6f6f")
        .text_color("#ffffff")
        .cursor_pointer()
        .hover((el) => el.bg("#aa0000").border_color("#ffffff"))
        .tooltip("Close space")
        .on_click((_e, cx) => {
          cx.stop_propagation();
          run("space.close", { id: s.id });
          this.hoveredShell = null;
          cx.notify();
        })
        .child(svg(`${ICONS}/x.svg`).size(10));

      return this.slot(`tm-${s.id}`, on, s.id, 48, dark)
        .cursor_pointer()
        .on_hover((over, cx) => {
          if (over) this.hoveredShell = s.id;
          else if (this.hoveredShell === s.id) this.hoveredShell = null;
          cx.notify();
        })
        .on_click(() => run("pane.focus", { pane: lead.pane }))
        .child(stacked(pic, s.machine, on ? "#ffffa0" : "#c6c6c6"))
        .child(
          v_flex()
            .flex_1()
            .min_w(0)
            .gap(1)
            .font_family(FONT)
            .child(div().truncate().text_size(12).text_color(on ? "#ffffa0" : "#ffffff").child(s.name || "Terminal"))
            .child(div().truncate().text_size(10.5).text_color(on ? "#e0e0e0" : (dark ? "#a8a8a8" : "#dcdcdc")).child(lead.program?.name ?? "Terminal")),
        )
        .when(Boolean(s.machine) && machineIcon(s.machine).endsWith("server.svg"), (el) =>
          el.child(div().font_family(FONT).text_size(9.5).text_color("#a0a0a0").child(s.machine)),
        )
        .when(this.hoveredShell === s.id, (el) => el.child(close));
    });

    if (collapsed) return rows.length ? v_flex().flex_none().children(rows) : null;
    return v_flex()
      .flex_none()
      .child(
        h_flex()
          .px(12)
          .h(36)
          .pt(6)
          .pb(2)
          .flex_none()
          .items_center()
          .justify_between()
          .child(this.heading("Terminals", dark))
          .child(miniStoneBtn("tm-new", `${ICONS}/plus.svg`, () => run("space.new"), "New terminal")),
      )
      .when(rows.length > 0, (el) => el.child(v_flex().px(8).pb(4).children(rows)));
  }

  render(cx) {
    const t = theme();
    const dark = Boolean(settings().dark);
    if (props()?.sortMenu) return this.sortMenu();
    const collapsed = narrow();
    const sort = sortOf();
    let list = agents();
    this.listed = new Map(list.map((a) => [a.address, a.status]));
    const all = terminals();
    this.migratePins(all);
    const shown = focused()?.agent;
    const now = Date.now();
    this.track(list, now);
    this.look(list, all, now);
    this.hold(list);
    const byPriority = sort.id === "priority";
    const byViewed = sort.id === "viewed";
    const urgency = new Map(
      list.map((a) => [a.address, Math.max(this.rank(a), ...this.tree(all, a.address).map((s) => RANK[kidStatus(s.t, this.listed)] ?? 0))]),
    );
    const rankOf = (a) => urgency.get(a.address);
    if (byPriority) list = [...list].sort((x, y) => rankOf(y) - rankOf(x) || this.since(y) - this.since(x) || y.seq - x.seq);
    if (byViewed) list = [...list].sort((x, y) => this.seen(x) - this.seen(y) || x.seq - y.seq);
    const pinned = list.filter((a) => a.pinned);
    const rest = list.filter((a) => !a.pinned);
    list = [...pinned, ...rest];
    setAgentOrder(list.map((a) => a.address));

    const leads = leadPanes(panes());
    const tabLabels = new Map(spaces().flatMap((s) => s.tabs).map((tab) => [tab.id, title(tab, leads.get(tab.id))]));
    const labels = new Map(list.map((a) => [a.address, tabLabels.get(a.tab) ?? (a.title || a.program?.name || "")]));
    const label = (a) => labels.get(a.address);
    const detail = new Map(list.map((a) => [a.address, /^\d+$/.test(label(a)) ? null : label(a)]));
    const seen = {};
    for (const a of list) {
      const k = `${a.space_name}\u0000${detail.get(a.address) ?? ""}`;
      seen[k] = (seen[k] ?? 0) + 1;
    }
    for (const a of list) {
      if (detail.get(a.address) == null && seen[`${a.space_name}\u0000`] > 1) detail.set(a.address, label(a));
    }

    const fold = (a, subs) => {
      const open = !this.folded.has(a.address);
      return div()
        .id(`fold-${a.address}`)
        .h(18)
        .px(4)
        .gap(3)
        .flex()
        .items_center()
        .border_1()
        .border_color("#000000")
        .bg("#4a4a4a")
        .font_family(FONT)
        .text_size(10)
        .text_color("#d8d8d8")
        .cursor_pointer()
        .hover((s) => s.bg("#7a86bf").border_color("#ffffff").text_color("#ffffa0"))
        .on_click((_e, cx) => {
          cx.stop_propagation();
          open ? this.folded.add(a.address) : this.folded.delete(a.address);
          cx.notify();
        })
        .child(svg(`${ICONS}/chevron-${open ? "down" : "right"}.svg`).size(10).flex_none())
        .when(!open, (el) => el.child(String(subs.length)));
    };

    const row = (a, i, subs = []) => {
      const pic = icon(a.program, 15, "#ffffff");
      const more = detail.get(a.address);
      const machine = a.address.includes("/") ? a.address.split("/")[0] : null;
      if (collapsed) {
        return h_flex()
          .id(`ag-${a.address}`)
          .h(28)
          .px(8)
          .flex_none()
          .items_center()
          .gap(4)
          .font_family(FONT)
          .text_size(11)
          .border_1()
          .border_color(a.focused ? "#ffffff" : "#00000000")
          .when(a.focused, (el) => el.bg("#000000a0"))
          .hover((s) => s.bg("#ffffff18"))
          .on_click(() => run("pane.focus", { pane: a.pane }))
          .child(div().flex_1().min_w(0).whitespace_nowrap().text_right().text_color(a.focused ? "#ffffa0" : "#c6c6c6").child(String(i + 1)))
          .child(h_flex().w(16).flex_none().items_center().justify_center().child(this.status(a, true)));
      }
      const when = byViewed ? (a.focused ? 0 : this.seen(a)) : this.since(a);
      const idle = a.status === "idle" && !a.focused;
      const isPinned = a.pinned;
      const pin = div()
        .id(`pin-${a.address}`)
        .flex_none()
        .p(3)
        .border_1()
        .border_color("#000000")
        .bg("#6f6f6f")
        .text_color(isPinned ? "#ffff55" : "#ffffff")
        .cursor_pointer()
        .hover((s) => s.bg("#7a86bf").border_color("#ffffff").text_color("#ffffa0"))
        .tooltip(isPinned ? "Unpin" : "Pin to the top")
        .on_click((_e, cx) => {
          cx.stop_propagation();
          run("terminal.pin", { terminal: a.address, pinned: !isPinned });
          this.hovered = null;
          cx.notify();
        })
        .child(svg(`${ICONS}/pin.svg`).size(11));

      const full = byPriority || byViewed || isPinned;
      const name = full ? a.space_name || label(a) : more ?? (/^\d+$/.test(label(a)) ? a.program?.name || label(a) : label(a));
      const fg = a.focused ? "#ffffa0" : idle ? (dark ? "#cccccc" : "#f0f0f0") : "#ffffff";
      const subFg = a.focused ? "#e0e0e0" : (dark ? "#a8a8a8" : "#dcdcdc");
      const compactBlocked = byPriority && !isPinned;

      return this.slot(`ag-${a.address}`, a.focused, a.space, full ? 52 : 36, dark)
        .cursor_pointer()
        .on_hover((on, cx) => {
          if (on) this.hovered = a.address;
          else if (this.hovered === a.address) this.hovered = null;
          cx.notify();
        })
        .on_click(() => run("pane.focus", { pane: a.pane }))
        .when(Boolean(pic), (el) =>
          el.child(
            div()
              .id(`agent-fold-${a.address}`)
              .when(subs.length > 0, (el) =>
                el.on_click((_e, cx) => {
                  cx.stop_propagation();
                  this.folded.has(a.address) ? this.folded.delete(a.address) : this.folded.add(a.address);
                  cx.notify();
                }),
              )
              .child(stacked(pic, machine, a.focused ? "#ffffa0" : "#c6c6c6")),
          ),
        )
        .child(
          full
            ? v_flex()
                .flex_1()
                .min_w(0)
                .gap(1)
                .font_family(FONT)
                .child(div().truncate().text_size(12).text_color(fg).child(name))
                .child(div().truncate().text_size(10.5).text_color(subFg).child(more ?? a.program?.name ?? ""))
            : h_flex()
                .flex_1()
                .min_w(0)
                .gap(5)
                .items_center()
                .font_family(FONT)
                .child(div().min_w(0).max_w(190).truncate().text_size(11.5).text_color(fg).child(name)),
        )
        .when(Boolean(machine) && machineIcon(machine).endsWith("server.svg"), (el) =>
          el.child(div().font_family(FONT).text_size(9.5).text_color("#a0a0a0").child(machine)),
        )
        .when(subs.length > 0, (el) => el.child(fold(a, subs)))
        .when(this.hovered === a.address, (el) => el.child(pin))
        .when(this.hovered !== a.address && Boolean(when) && !(a.status === "blocked" && !compactBlocked), (el) =>
          el.child(div().flex_none().font_family(FONT).text_size(10).text_color("#a0a0a0").child(duration(now - when))),
        )
        .child(this.status(a, compactBlocked));
    };

    const withKids = (a, i) => {
      const subs = collapsed ? [] : this.tree(all, a.address);
      const r = row(a, i, subs);
      if (this.folded.has(a.address)) return [r];
      return [r, ...subs.map((s) => this.subRow(s, shown, byPriority, dark))];
    };

    const groups = pinned.length ? [{ id: "pinned", label: "Pinned", status: null, members: pinned }] : [];
    for (const a of rest) {
      if (byViewed) {
        if (groups.at(-1)?.id === "recent") groups.at(-1).members.push(a);
        else groups.push({ id: "recent", label: "Least recently viewed", status: null, members: [a] });
        continue;
      }
      const r = rankOf(a) || RANK.idle;
      const id = byPriority ? `sec-${r}` : `sp-${a.space}`;
      if (groups.at(-1)?.id === id) groups.at(-1).members.push(a);
      else groups.push({ id, label: byPriority ? SECTION[r] : a.space_name || "", status: byPriority ? SECTION_STATUS[r] : null, members: [a] });
    }

    const header = (g) => {
      const open = !this.folded.has(g.id);
      const top = g.members.reduce((m, a) => ((RANK[a.status] ?? 0) > (RANK[m] ?? 0) ? a.status : m), null);
      const color = g.status === "blocked" ? "#ff5555" : g.status === "done" ? "#55ff55" : g.status === "working" ? "#ffaa00" : (dark ? "#c6c6c6" : "#3f3f3f");
      return h_flex()
        .id(g.id)
        .px(6)
        .pt(6)
        .pb(3)
        .h(26)
        .flex_none()
        .gap(6)
        .items_center()
        .font_family(FONT)
        .text_size(10.5)
        .cursor_pointer()
        .hover((s) => s.text_color("#ffffa0"))
        .on_click((_e, cx) => {
          open ? this.folded.add(g.id) : this.folded.delete(g.id);
          cx.notify();
        })
        .child(div().truncate().text_color(color).child(g.label))
        .when(byPriority || byViewed || !open, (el) => el.child(div().text_color(dark ? "#808080" : "#555555").child(`[${g.members.length}]`)))
        .child(div().flex_1())
        .when(!open, (el) =>
          el
            .when(!byPriority && top && top !== "idle", (el) => el.child(this.status({ status: top }, true)))
            .child(svg(`${ICONS}/chevron-right.svg`).size(10).flex_none().text_color(dark ? "#a0a0a0" : "#555555")),
        );
    };

    const rows = collapsed
      ? list.flatMap(withKids)
      : groups.flatMap((g) => [header(g), ...(this.folded.has(g.id) ? [] : g.members.flatMap(withKids))]);

    const shellSection = this.terminalsSection(t, collapsed, list, leads, dark);
    return v_flex()
      .size_full()
      .min_h(0)
      .bg(dark ? "#00000058" : "#00000018")
      .text_size(12)
      .when(Boolean(shellSection), (el) => el.child(shellSection))
      .when(!collapsed, (el) =>
        el.child(
          h_flex()
            .px(12)
            .h(36)
            .pt(6)
            .pb(2)
            .flex_none()
            .items_center()
            .justify_between()
            .child(this.heading("Agents", dark))
            .child(
              miniStoneBtn(
                "ag-sort",
                sort.icon,
                () => openOverlay({ mod: "mc-agents", kind: "popup", width: 236, height: 156, props: { sortMenu: true } }),
                `Sort agents: ${sort.label}`,
              ),
            ),
        ),
      )
      .when(list.length === 0 && !collapsed, (el) =>
        el.child(
          div()
            .px(12)
            .py(6)
            .font_family(FONT)
            .text_size(10.5)
            .text_color(dark ? "#a0a0a0" : "#555555")
            .child("No agent status yet. Agents appear here once they report status."),
        ),
      )
      .child(
        v_flex()
          .id("ag-list")
          .flex_1()
          .min_h(0)
          .px(collapsed ? 0 : 8)
          .overflow_y_scrollbar()
          .mode("always")
          .children(rows),
      )
      .when(collapsed, (el) =>
        el.child(
          h_flex()
            .h(32)
            .items_center()
            .justify_center()
            .child(
              div()
                .id("collapse")
                .px(8)
                .py(2)
                .border_2()
                .border_color("#000000")
                .bg("#6f6f6f")
                .font_family(FONT)
                .text_size(12)
                .text_color("#ffffff")
                .cursor_pointer()
                .hover((s) => s.bg("#7a86bf").border_color("#ffffff").text_color("#ffffa0"))
                .on_click(toggleSidebar)
                .child("»"),
            ),
        ),
      );
  }
}
