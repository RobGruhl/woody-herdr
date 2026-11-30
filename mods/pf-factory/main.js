// Interactive 3D-Printed Conveyor Factory Workbench for `print-factory`.
//
// Features:
// - Live Herdr agents & terminal spaces rendered as 3D-printed FDM-layered
//   isometric PLA crates gliding along an animated conveyor belt (~30 fps).
// - Spare tactile 3D-printed crates when few agents are running (+ Crate button
//   to drop extra boxes onto the belt anytime).
// - Full grab-and-move pointer dragging: lift any crate off the belt (with
//   lifted height + cast shadow) and drop it onto:
//     * Monitor Load Bay (focuses that agent/terminal on the monitor above)
//     * Holding Pads 01–03 (docks crate stationary off the belt; persisted)
//     * Anywhere on the Conveyor Belt (snaps back onto the belt at that spot)
//     * Anywhere on the PEI Workbench floor (free tabletop placement)
// - Quick click (< 6px drag) on any live crate focuses it on the monitor.
import { View, div, image, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { agents, panes, spaces, focused, run, settings, setAgentOrder, playSound } from "herdr";

const SPRITES = "mods/pf-factory/sprites";
const COLORS = ["orange", "teal", "sage", "cobalt", "amber", "slate"];
const colorForSpace = (id) =>
  COLORS[[...String(id ?? "")].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 11) % COLORS.length];

const SPEEDS = [
  { id: "slow", label: "0.5x", pxPerSec: 28 },
  { id: "norm", label: "1x", pxPerSec: 58 },
  { id: "fast", label: "2x", pxPerSec: 112 },
];

const CRATE_W = 86;
const CRATE_H = 86;
const SLAT_PITCH = 28;
const SPARE_PRESETS = [
  { id: "spare-1", label: "PLA-01", sub: "Filament", color: "orange" },
  { id: "spare-2", label: "GEAR-7", sub: "Sprocket", color: "teal" },
  { id: "spare-3", label: "HEX-12", sub: "Housing", color: "sage" },
  { id: "spare-4", label: "NOZ-04", sub: "Hotend", color: "amber" },
  { id: "spare-5", label: "M3-BOX", sub: "Inserts", color: "cobalt" },
  { id: "spare-6", label: "BENCHY", sub: "Test Print", color: "slate" },
];

const clean = (s) => (s ?? "").replace(/^[^\p{L}\p{N}]+/u, "").trim();

function leadPanes(all) {
  const leads = new Map();
  for (const p of all) {
    if (!p.terminal) continue;
    const cur = leads.get(p.tab);
    if (!cur || (!cur.program?.agent && (p.program?.agent || (!cur.focused && p.focused)))) leads.set(p.tab, p);
  }
  return leads;
}

export default class PfFactory extends View {
  init(_props, cx) {
    this.w = 1280;
    this.h = 236;
    this.running = localStorage.getItem("pf_running") !== "0";
    this.speedIdx = Number(localStorage.getItem("pf_speed") ?? "1") % SPEEDS.length;
    this.beltOffset = 0;
    this.lastTick = Date.now();
    this.drag = null; // { id, startX, startY, x, y, dx, dy, moved, orig }
    this.flash = null; // { text, color, until }
    this.nextSpare = 3;

    // Persisted placement overrides: id -> { mode: "belt"|"pad"|"bench", x?, y?, pad? }
    this.places = JSON.parse(localStorage.getItem("pf_places") ?? "{}");
    // Extra user-spawned decorative 3D crates
    this.spares = JSON.parse(localStorage.getItem("pf_spares") ?? "null") ?? SPARE_PRESETS.slice(0, 2);

    // Smooth ~30fps conveyor loop isolated strictly to this factory view.
    cx.timer.every(33, (cx) => {
      const now = Date.now();
      const dt = Math.min(0.1, (now - this.lastTick) / 1000);
      this.lastTick = now;

      let changed = false;
      if (this.flash && now >= this.flash.until) {
        this.flash = null;
        changed = true;
      }

      if (this.running) {
        const v = SPEEDS[this.speedIdx].pxPerSec;
        this.beltOffset = (this.beltOffset + v * dt) % SLAT_PITCH;
        const { left, right } = this.beltRect();
        const span = Math.max(240, right - left + CRATE_W);
        for (const [id, pl] of Object.entries(this.places)) {
          if (pl.mode !== "belt") continue;
          if (this.drag && this.drag.id === id) continue;
          pl.x += v * dt;
          if (pl.x > right + CRATE_W * 0.45) {
            pl.x -= span;
          }
        }
        changed = true;
      }

      if (changed) cx.notify();
    });
  }

  zoom() {
    return Number(settings()?.zoom) || 1;
  }

  savePlaces() {
    localStorage.setItem("pf_places", JSON.stringify(this.places));
  }

  saveSpares() {
    localStorage.setItem("pf_spares", JSON.stringify(this.spares));
  }

  clack() {
    if (settings()?.sounds?.enabled) {
      try { playSound("sounds/pf-clack.mp3"); } catch {}
    }
  }

  setFlash(text, color = "#63d471") {
    this.flash = { text, color, until: Date.now() + 1400 };
  }

  // Geometry helpers in design px
  beltRect() {
    const left = 24;
    const right = Math.max(360, this.w - 24);
    const height = 74;
    const top = Math.max(102, this.h - height - 18);
    return { left, right, width: right - left, top, bottom: top + height, height, centerY: top + height * 0.44 };
  }

  padRects() {
    const padW = 94, padH = 74, gap = 10, startX = 24, top = 12;
    return [0, 1, 2].map((idx) => ({
      idx,
      x: startX + idx * (padW + gap),
      y: top,
      w: padW,
      h: padH,
      cx: startX + idx * (padW + gap) + padW * 0.5,
      cy: top + padH * 0.52,
    }));
  }

  loadBayRect() {
    const w = Math.min(280, Math.max(190, this.w - 640));
    const x = Math.max(344, Math.round((this.w - w) * 0.5));
    return { x, y: 12, w, h: 74, cx: x + w * 0.5, cy: 12 + 38 };
  }

  // Build unified list of live Herdr agents + shell spaces + spare factory crates
  collectItems() {
    const agList = agents();
    const allPanes = panes();
    const leads = leadPanes(allPanes);
    const agentSpaces = new Set(agList.map((a) => a.space));
    const hereSpace = focused()?.space;

    setAgentOrder(agList.map((a) => a.address));

    const items = [];
    for (const a of agList) {
      const liveTitle = clean(a.title);
      const sub = liveTitle && liveTitle !== a.program?.name ? liveTitle : (a.tab_name || a.program?.name || "Agent");
      const color = a.status === "blocked" ? "crimson" : colorForSpace(a.space);
      items.push({
        id: `ag:${a.address}`,
        kind: "agent",
        pane: a.pane,
        space: a.space,
        label: a.space_name || a.tab_name || "Agent",
        sub,
        status: a.status,
        focused: a.focused,
        color,
      });
    }

    for (const s of spaces()) {
      if (agentSpaces.has(s.id)) continue;
      const lead = leads.get((s.tabs.find((tb) => tb.active) ?? s.tabs[0])?.id);
      if (!lead) continue;
      items.push({
        id: `sh:${s.id}`,
        kind: "shell",
        pane: lead.pane,
        space: s.id,
        label: s.name || "Shell",
        sub: lead.program?.name ?? "Terminal",
        status: "idle",
        focused: s.id === hereSpace && !agList.some((a) => a.focused),
        color: colorForSpace(s.id),
      });
    }

    for (const sp of this.spares) {
      items.push({
        id: sp.id,
        kind: "spare",
        pane: null,
        label: sp.label,
        sub: sp.sub,
        status: null,
        focused: false,
        color: sp.color,
      });
    }

    // Ensure every item has an initial position on the conveyor belt, nicely spaced
    const belt = this.beltRect();
    const spacing = Math.max(120, Math.min(185, (belt.width - 40) / Math.max(1, items.length)));
    let nextSlot = belt.left + 84;
    let mutated = false;
    const activeIds = new Set(items.map((it) => it.id));

    for (const it of items) {
      if (!this.places[it.id]) {
        this.places[it.id] = { mode: "belt", x: nextSlot };
        nextSlot += spacing;
        if (nextSlot > belt.right - 40) nextSlot = belt.left + 84;
        mutated = true;
      }
    }
    // Prune dead agent/shell placements so storage stays lean
    for (const id of Object.keys(this.places)) {
      if (!activeIds.has(id)) {
        delete this.places[id];
        mutated = true;
      }
    }
    if (mutated) this.savePlaces();

    return items;
  }

  // Resolve exact screen center (cx, cy) for a crate
  cratePos(id) {
    if (this.drag && this.drag.id === id) {
      return { x: this.drag.x, y: this.drag.y, lifted: true };
    }
    const pl = this.places[id];
    const belt = this.beltRect();
    if (!pl || pl.mode === "belt") {
      return { x: pl?.x ?? belt.left + 90, y: belt.centerY - 12, lifted: false };
    }
    if (pl.mode === "pad") {
      const pad = this.padRects()[pl.pad] ?? this.padRects()[0];
      return { x: pad.cx, y: pad.cy - 6, lifted: false };
    }
    // Free tabletop workbench placement
    return {
      x: Math.max(52, Math.min(this.w - 52, pl.x ?? belt.left + 120)),
      y: Math.max(46, Math.min(this.h - 46, pl.y ?? belt.centerY)),
      lifted: false,
    };
  }

  hitZone(x, y) {
    const bay = this.loadBayRect();
    if (x >= bay.x - 10 && x <= bay.x + bay.w + 10 && y >= bay.y - 10 && y <= bay.y + bay.h + 14) {
      return { kind: "bay" };
    }
    for (const pad of this.padRects()) {
      if (x >= pad.x - 6 && x <= pad.x + pad.w + 6 && y >= pad.y - 6 && y <= pad.y + pad.h + 10) {
        return { kind: "pad", idx: pad.idx };
      }
    }
    const belt = this.beltRect();
    if (y >= belt.top - 22 && y <= belt.bottom + 14) {
      return { kind: "belt" };
    }
    return { kind: "bench" };
  }

  startDrag(item, e, cx) {
    cx.stop_propagation();
    const z = this.zoom();
    const pos = this.cratePos(item.id);
    // Use mouse position relative to the factory stage if available, else item pos
    const mx = e.local_position ? e.local_position.x / z : pos.x;
    const my = e.local_position ? e.local_position.y / z : pos.y;
    // Note: e.local_position on the crate itself is relative to the crate's top-left!
    const stageX = pos.x - CRATE_W * 0.5 + mx;
    const stageY = pos.y - CRATE_H * 0.5 + my;
    this.drag = {
      id: item.id,
      item,
      startX: stageX,
      startY: stageY,
      x: pos.x,
      y: pos.y,
      dx: pos.x - stageX,
      dy: pos.y - stageY,
      moved: false,
      orig: { ...(this.places[item.id] ?? { mode: "belt", x: pos.x }) },
    };
    this.clack();
    cx.notify();
  }

  moveDrag(e, cx) {
    if (!this.drag || !e.local_position) return;
    const z = this.zoom();
    const sx = e.local_position.x / z;
    const sy = e.local_position.y / z;
    const nx = sx + this.drag.dx;
    const ny = sy + this.drag.dy;
    if (Math.hypot(sx - this.drag.startX, sy - this.drag.startY) >= 6) {
      this.drag.moved = true;
    }
    this.drag.x = Math.max(40, Math.min(this.w - 40, nx));
    this.drag.y = Math.max(36, Math.min(this.h - 36, ny));
    cx.notify();
  }

  finishDrag(cx) {
    if (!this.drag) return;
    const d = this.drag;
    this.drag = null;

    if (!d.moved) {
      // Quick click on a live agent/shell crate loads it onto the computer monitor!
      if (d.item.pane) {
        run("pane.focus", { pane: d.item.pane });
        this.setFlash(`MONITOR → ${d.item.label}`, "#63d471");
        this.clack();
      } else {
        this.setFlash(`PART: ${d.item.label}`, "#ff8c42");
      }
      cx.notify();
      return;
    }

    const zone = this.hitZone(d.x, d.y);
    const belt = this.beltRect();
    if (zone.kind === "bay") {
      if (d.item.pane) {
        run("pane.focus", { pane: d.item.pane });
        this.setFlash(`LOADED → ${d.item.label}`, "#63d471");
      } else {
        this.setFlash(`SCANNED ${d.item.label}`, "#ff8c42");
      }
      // Return crate smoothly to the belt directly beneath the Monitor Load Bay
      this.places[d.id] = { mode: "belt", x: this.loadBayRect().cx };
    } else if (zone.kind === "pad") {
      // Bump any existing crate off this pad gently back onto the belt
      for (const [otherId, pl] of Object.entries(this.places)) {
        if (otherId !== d.id && pl.mode === "pad" && pl.pad === zone.idx) {
          this.places[otherId] = { mode: "belt", x: Math.max(belt.left + 80, this.padRects()[zone.idx].cx) };
        }
      }
      this.places[d.id] = { mode: "pad", pad: zone.idx };
      this.setFlash(`HELD ON PAD 0${zone.idx + 1}`, "#f2b84b");
    } else if (zone.kind === "belt") {
      this.places[d.id] = {
        mode: "belt",
        x: Math.max(belt.left + 48, Math.min(belt.right - 48, d.x)),
      };
    } else {
      this.places[d.id] = { mode: "bench", x: d.x, y: d.y };
    }

    this.savePlaces();
    this.clack();
    cx.notify();
  }

  addSpareCrate(cx) {
    const preset = SPARE_PRESETS[this.nextSpare % SPARE_PRESETS.length];
    this.nextSpare += 1;
    const id = `spare-${Date.now().toString(36).slice(-4)}`;
    this.spares = [...this.spares.slice(-5), { ...preset, id }];
    const belt = this.beltRect();
    this.places[id] = { mode: "belt", x: belt.left + 72 };
    this.saveSpares();
    this.savePlaces();
    this.setFlash(`DROPPED ${preset.label} ON BELT`, "#ff8c42");
    this.clack();
    cx.notify();
  }

  render(cx) {
    const items = this.collectItems();
    const belt = this.beltRect();
    const pads = this.padRects();
    const bay = this.loadBayRect();
    const hoverZone = this.drag?.moved ? this.hitZone(this.drag.x, this.drag.y) : null;
    const activeItem = items.find((it) => it.focused);

    // Count slats spanning the belt
    const slatCount = Math.ceil((belt.width + SLAT_PITCH) / SLAT_PITCH) + 1;
    const slats = [];
    for (let i = -1; i < slatCount; i++) {
      const sx = Math.round(i * SLAT_PITCH + this.beltOffset);
      if (sx < -12 || sx > belt.width + 12) continue;
      slats.push(
        div()
          .absolute()
          .left(sx)
          .top(4)
          .bottom(4)
          .w(6)
          .bg("#2b3138")
          .border_l(1)
          .border_color("#3d454f")
          .border_r(1)
          .border_color("#121518"),
      );
    }

    // Painter's-order sorted crates (back-to-front by Y, lifted drag crate always last/top)
    const renderedCrates = items
      .map((item) => ({ item, pos: this.cratePos(item.id) }))
      .sort((a, b) => {
        if (a.pos.lifted !== b.pos.lifted) return a.pos.lifted ? 1 : -1;
        return a.pos.y - b.pos.y;
      });

    const controlBtn = (id, label, active, onClick, tip) =>
      div()
        .id(id)
        .h(26)
        .px(9)
        .flex()
        .items_center()
        .justify_center()
        .rounded(4)
        .border_1()
        .border_color(active ? "#ff8c42" : "#565e68")
        .bg(active ? "#e36c2d" : "#2f353d")
        .text_size(10.5)
        .font_bold()
        .text_color(active ? "#ffffff" : "#d8e0e6")
        .cursor_pointer()
        .hover((s) => s.bg(active ? "#f07c3e" : "#3f4752").border_color("#ffb07c"))
        .when(Boolean(tip), (el) => el.tooltip(tip))
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
        .on_click(onClick)
        .child(label);

    return div()
      .id("pf-workbench")
      .size_full()
      .relative()
      .overflow_hidden()
      .bg("#1a1e23")
      .border_t(3)
      .border_color("#0e1114")
      .on_size_change((size, cx) => {
        const z = this.zoom();
        const nw = Math.round(size.width / z);
        const nh = Math.round(size.height / z);
        if (nw > 100 && nh > 80 && (nw !== this.w || nh !== this.h)) {
          this.w = nw;
          this.h = nh;
          cx.notify();
        }
      })
      .on_mouse_move((e, cx) => this.moveDrag(e, cx))
      .on_mouse_up("left", (_e, cx) => this.finishDrag(cx))
      // 1. Textured 3D-printer PEI build-plate workbench backdrop
      .child(
        div()
          .absolute()
          .inset_0()
          .opacity(0.92)
          .child(image("backgrounds/pf-workbench-bg.png").size_full()),
      )
      // Subtle top shadow cast by the computer monitor stand overhanging the workbench
      .child(div().absolute().top(0).left(0).right(0).h(10).bg("#0a0c0f88"))
      // 3D-printed monitor neck conduit descending into the Monitor Load Bay
      .child(
        div()
          .absolute()
          .left(bay.cx - 46)
          .top(0)
          .w(92)
          .h(16)
          .bg("#b8b09e")
          .border_x(2)
          .border_b(2)
          .border_color("#6c6558")
          .flex()
          .items_center()
          .justify_center()
          .child(div().w(34).h(4).rounded(2).bg("#e36c2d")),
      )
      // 2. Left 3D-Printed Holding Pads (PAD 01, PAD 02, PAD 03)
      .children(
        pads.map((pad) => {
          const hot = hoverZone?.kind === "pad" && hoverZone.idx === pad.idx;
          return div()
            .id(`pf-pad-${pad.idx}`)
            .absolute()
            .left(pad.x)
            .top(pad.y)
            .w(pad.w)
            .h(pad.h)
            .rounded(6)
            .bg(hot ? "#e36c2d38" : "#161a1fc8")
            .border_2()
            .border_color(hot ? "#ff8c42" : "#444c56")
            .child(
              div()
                .absolute()
                .top(4)
                .left(6)
                .text_size(9.5)
                .font_bold()
                .text_color(hot ? "#ffb685" : "#8b96a3")
                .child(`PAD 0${pad.idx + 1}`),
            )
            .child(
              div()
                .absolute()
                .bottom(4)
                .right(6)
                .text_size(8.5)
                .text_color(hot ? "#ffd3b6" : "#5c6673")
                .child("HOLD"),
            );
        }),
      )
      // 3. Center Monitor Load Bay (drop crate here to view on the computer monitor!)
      .child(
        v_flex()
          .id("pf-load-bay")
          .absolute()
          .left(bay.x)
          .top(bay.y)
          .w(bay.w)
          .h(bay.h)
          .px(12)
          .py(7)
          .rounded(6)
          .items_center()
          .justify_center()
          .gap(3)
          .bg(hoverZone?.kind === "bay" ? "#3db85d44" : "#121a18d8")
          .border_2()
          .border_color(
            hoverZone?.kind === "bay"
              ? "#63d471"
              : this.flash
                ? this.flash.color
                : "#4a6158",
          )
          .child(
            h_flex()
              .gap(6)
              .items_center()
              .child(div().size(7).rounded_full().bg(hoverZone?.kind === "bay" ? "#63d471" : "#ff8c42"))
              .child(
                div()
                  .text_size(10)
                  .font_bold()
                  .text_color(hoverZone?.kind === "bay" ? "#98f5a6" : "#d8e6de")
                  .child(
                    hoverZone?.kind === "bay"
                      ? "RELEASE TO LOAD ON MONITOR"
                      : this.flash
                        ? this.flash.text
                        : "MONITOR LOAD BAY",
                  ),
              ),
          )
          .child(
            div()
              .max_w(bay.w - 24)
              .truncate()
              .text_size(11)
              .text_color(activeItem ? "#85eb91" : "#7e9188")
              .child(
                activeItem
                  ? `Active: ${activeItem.label} · ${activeItem.sub}`
                  : "Drag a crate here or click any crate",
              ),
          ),
      )
      // 4. Right 3D-Printed Conveyor Control Console
      .child(
        v_flex()
          .id("pf-controls")
          .absolute()
          .right(24)
          .top(12)
          .w(244)
          .h(74)
          .p(7)
          .gap(6)
          .rounded(6)
          .bg("#242930e0")
          .border_2()
          .border_color("#4b5460")
          .child(
            h_flex()
              .gap(5)
              .items_center()
              .justify_between()
              .child(
                h_flex()
                  .gap(5)
                  .items_center()
                  .child(div().size(6).rounded_full().bg(this.running ? "#63d471" : "#f2b84b"))
                  .child(div().text_size(9.5).font_bold().text_color("#c4ced8").child("BELT CONTROL")),
              )
              .child(div().text_size(9).text_color("#808d9c").child(`${items.length} CRATES`)),
          )
          .child(
            h_flex()
              .gap(5)
              .items_center()
              .child(
                controlBtn(
                  "pf-run",
                  this.running ? "❚❚ PAUSE" : "▸ RUN",
                  this.running,
                  (_e, cx) => {
                    this.running = !this.running;
                    localStorage.setItem("pf_running", this.running ? "1" : "0");
                    this.clack();
                    cx.notify();
                  },
                  "Start or pause conveyor belt",
                ),
              )
              .child(
                controlBtn(
                  "pf-speed",
                  SPEEDS[this.speedIdx].label,
                  false,
                  (_e, cx) => {
                    this.speedIdx = (this.speedIdx + 1) % SPEEDS.length;
                    localStorage.setItem("pf_speed", String(this.speedIdx));
                    this.clack();
                    cx.notify();
                  },
                  "Cycle conveyor speed",
                ),
              )
              .child(
                controlBtn(
                  "pf-new-shell",
                  "+ SHELL",
                  false,
                  () => run("space.new"),
                  "Open new terminal space on the belt",
                ),
              )
              .child(
                controlBtn(
                  "pf-add-crate",
                  "+ BOX",
                  false,
                  (_e, cx) => this.addSpareCrate(cx),
                  "Drop an extra 3D-printed crate onto the belt",
                ),
              ),
          ),
      )
      // 5. Animated 3D-Printed Conveyor Belt Assembly
      .child(
        div()
          .id("pf-conveyor")
          .absolute()
          .left(belt.left)
          .top(belt.top)
          .w(belt.width)
          .h(belt.height)
          .rounded(8)
          .bg("#121519")
          .border_2()
          .border_color(hoverZone?.kind === "belt" ? "#ff8c42" : "#3a424c")
          .overflow_hidden()
          // Back 3D-printed orange guide rail
          .child(
            h_flex()
              .absolute()
              .top(0)
              .left(0)
              .right(0)
              .h(10)
              .bg("#c95d24")
              .border_b(2)
              .border_color("#73310f")
              .items_center()
              .justify_between()
              .px(24)
              .children([0, 1, 2, 3, 4, 5, 6].map(() => div().text_size(8).font_bold().text_color("#ffd4b5").child("›››"))),
          )
          // Moving dark rubber conveyor belt track with scrolling 3D tread slats
          .child(
            div()
              .absolute()
              .top(10)
              .bottom(11)
              .left(14)
              .right(14)
              .overflow_hidden()
              .bg("#1b1f24")
              .children(slats),
          )
          // Left 3D-printed cylindrical belt roller
          .child(
            div()
              .absolute()
              .top(8)
              .bottom(9)
              .left(0)
              .w(16)
              .bg("#8c8678")
              .border_r(2)
              .border_color("#47433b")
              .flex()
              .items_center()
              .justify_center()
              .child(div().w(6).h(26).rounded(2).bg("#36332d")),
          )
          // Right 3D-printed cylindrical belt roller
          .child(
            div()
              .absolute()
              .top(8)
              .bottom(9)
              .right(0)
              .w(16)
              .bg("#8c8678")
              .border_l(2)
              .border_color("#47433b")
              .flex()
              .items_center()
              .justify_center()
              .child(div().w(6).h(26).rounded(2).bg("#36332d")),
          )
          // Front chamfered 3D-printed matte PLA rail with hardware bolts
          .child(
            h_flex()
              .absolute()
              .bottom(0)
              .left(0)
              .right(0)
              .h(11)
              .bg("#cbc3b2")
              .border_t(1)
              .border_color("#eae4d6")
              .border_b(2)
              .border_color("#756e60")
              .items_center()
              .justify_between()
              .px(22)
              .children([0, 1, 2, 3, 4, 5, 6, 7].map(() => div().size(5).rounded_full().bg("#696256"))),
          ),
      )
      // 6. All 3D-Printed Crates (depth-sorted, grab-and-move enabled!)
      .children(
        renderedCrates.map(({ item, pos }) => {
          const lift = pos.lifted ? 16 : 0;
          const sz = pos.lifted ? Math.round(CRATE_W * 1.08) : CRATE_W;
          const left = Math.round(pos.x - sz * 0.5);
          const top = Math.round(pos.y - sz * 0.5 - lift);
          const statusColor =
            item.status === "blocked"
              ? "#ff4d4d"
              : item.status === "working"
                ? "#f2b84b"
                : item.status === "done"
                  ? "#63d471"
                  : null;

          return div()
            .id(`crate-${item.id}`)
            .absolute()
            .left(left)
            .top(top)
            .w(sz)
            .h(sz)
            .cursor_pointer()
            .tooltip(`${item.label} (${item.sub}) — drag to move · click to view on monitor`)
            .on_mouse_down("left", (e, cx) => this.startDrag(item, e, cx))
            // Detached isometric cast shadow on the workbench/belt underneath
            .child(
              div()
                .absolute()
                .left(pos.lifted ? 4 : 0)
                .top(pos.lifted ? sz - 18 : sz - 30)
                .w(sz)
                .h(Math.round(sz * 0.48))
                .opacity(pos.lifted ? 0.55 : 0.82)
                .child(image(`${SPRITES}/crate-shadow.png`).size_full()),
            )
            // Focus halo underneath the active monitor crate
            .when(item.focused && !pos.lifted, (el) =>
              el.child(
                div()
                  .absolute()
                  .left(6)
                  .top(sz - 28)
                  .w(sz - 12)
                  .h(22)
                  .rounded_full()
                  .border_2()
                  .border_color("#63d471")
                  .bg("#63d47126"),
              ),
            )
            // Pre-rendered 3D-printed FDM-layered isometric PLA crate sprite!
            .child(image(`${SPRITES}/crate-${item.color}.png`).size_full())
            // Printed nameplate sticker across the front-bottom of the crate
            .child(
              h_flex()
                .absolute()
                .left(2)
                .right(2)
                .bottom(2)
                .h(19)
                .px(5)
                .gap(4)
                .items_center()
                .justify_center()
                .rounded(3)
                .bg(item.focused ? "#1c3323ee" : "#15191ee6")
                .border_1()
                .border_color(item.focused ? "#63d471" : item.status === "blocked" ? "#ff5555" : "#4b5563")
                .when(Boolean(statusColor), (el) => el.child(div().size(6).rounded_full().bg(statusColor).flex_none()))
                .child(
                  div()
                    .truncate()
                    .text_size(9.5)
                    .font_semibold()
                    .text_color(item.focused ? "#9ef5ae" : "#eef4f0")
                    .child(item.label),
                ),
            )
            // Floating redstone-bright NEEDS YOU beacon above blocked agent crates
            .when(item.status === "blocked", (el) =>
              el.child(
                div()
                  .absolute()
                  .left(4)
                  .right(4)
                  .top(-8)
                  .h(16)
                  .flex()
                  .items_center()
                  .justify_center()
                  .rounded(3)
                  .bg("#cc2929")
                  .border_1()
                  .border_color("#ff9999")
                  .text_size(8.5)
                  .font_bold()
                  .text_color("#ffffff")
                  .child("NEEDS YOU"),
              ),
            );
        }),
      );
  }
}
