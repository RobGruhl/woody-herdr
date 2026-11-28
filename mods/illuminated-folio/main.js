// The opening initial, running title and folio follow the actual workspace.
// The painted borders occupy layout blocks of their own, outside the terminals.
import { View, div, image, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { closeOverlay, fonts, layout, nextCommand, openOverlay, props, run, settings, shared, setShared, spaces, theme, window } from "herdr";

const ART = "mods/illuminated-folio/art";
const INK = "mods/paper-pane/ink";
const INITIALS = ["initial-h-large.jpg", "initial-h-ivy.jpg", "initial-h-penwork.jpg", "initial-h-goldfinch.jpg"];
const INITIAL_KEY = "illuminated-folio.initial";
const MINIATURE_KEY = "illuminated-folio.miniature";
const MINIATURES = [
  ["shepherd", "The shepherd"], ["astrolabe", "The astronomer"], ["loom", "The rose weavers"],
  ["bees", "The beekeeper"], ["courier", "The winter relay"], ["chess", "The chess players"],
  ["dyer", "The river dyers"], ["scriptorium", "The shuttered scriptorium"], ["stag", "The white stag"],
  ["orchard", "The pear gardener"], ["harbour", "The spice harbour"],
  ["refectory", "The silent refectory"], ["pack", "The muleteer's choice"], ["rings", "The brass turner"],
  ["tally", "The two reckoners"], ["ribbons", "The ribbon merchants"], ["portraitist", "The illuminator's portrait"],
];
const FRAME_KEY = "illuminated-folio.previous-frame";
const STOCKS = [
  { file: "pumiced-vellum", name: "Pumiced vellum", grain: "Pale ivory · fine pumice tooth", color: "#efe3c7" },
  { file: "hair-side", name: "Hair-side parchment", grain: "Warm buff · fine follicle clusters", color: "#dfcaa9" },
  { file: "laid-rag", name: "Laid rag paper", grain: "Oatmeal · faint wire lines", color: "#e8e1d1" },
  { file: "vellum", name: "Original vellum", grain: "Cream · soft mottling", color: "#f4e5cb" },
];
const stockImage = stock => `${ART}/${stock.file}.jpg`;
const activeStock = () => STOCKS.find(stock => stockImage(stock) === layout()?.background?.image);
const MENU_WIDTH = 268;
const ROW_HEIGHT = 50;
const UI_FONTS = ["Luminari", "Baskerville", "Berkeley Mono"];
const OMNIBERK = "Berkeley Mono omniberk";
// These are the weight classes embedded in the compiled OTFs.
const OMNI_INKS = [
  ["Thin", 100], ["ExtraLight", 200], ["Light", 300], ["SemiLight", 350],
  ["Retina", 375], ["Book", 450], ["Regular", 466], ["Medium", 500],
  ["SemiBold", 600], ["Bold", 700], ["ExtraBold", 800], ["Black", 900],
].map(([name, weight]) => ({ name: `${name} · ${weight}`, weight }));
const INK_ROW_HEIGHT = 34;
const terminalBlock = root => root?.children?.find(node => node.id === "work")
  ?.children?.find(node => node.id === "work-body")?.children?.find(node => node.id === "main");
const hasFrame = pane => Boolean(pane?.header || pane?.border?.width || pane?.focus?.width);

// Both sidebar illustrations use the same margins. In the rail, the H stands alone.
const sidebarArtWidth = w => w < 160 ? Math.max(24, Math.round(w * 43 / 246))
  : Math.floor((w - 24) * 0.9);

function folio(number) {
  if (number < 1 || number >= 4000) return String(number);
  let result = "";
  for (const [value, numeral] of [[1000, "m"], [900, "cm"], [500, "d"], [400, "cd"],
    [100, "c"], [90, "xc"], [50, "l"], [40, "xl"], [10, "x"], [9, "ix"],
    [5, "v"], [4, "iv"], [1, "i"]]) {
    while (number >= value) { result += numeral; number -= value; }
  }
  return result;
}

function button(id, icon, label, action) {
  const t = theme();
  return h_flex().id(id).size(26).items_center().justify_center().flex_none()
    .text_color(t.muted).cursor_pointer().tooltip(label)
    .hover(el => el.bg(t.hover).text_color(t.accent))
    .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(action)
    .child(svg(`${INK}/${icon}.svg`).size(15));
}

export default class IlluminatedFolio extends View {
  init(p, cx) {
    const role = props()?.role ?? p?.role;
    if (role === "stock-menu") {
      this.handle = cx.focus_handle();
      this.handle.focus();
    }
    if (role === "running-title") cx.spawn(async () => {
      for (;;) {
        if (await nextCommand() === "paper") this.openStocks();
      }
    });
  }

  openStocks(bounds) {
    openOverlay({ mod: "illuminated-folio", kind: "popup", props: { role: "stock-menu" },
      width: MENU_WIDTH, height: 96 + ROW_HEIGHT * STOCKS.length + INK_ROW_HEIGHT * (UI_FONTS.length + (fonts().includes(OMNIBERK) ? 3 : 1)),
      ...(bounds ? { at: { x: Math.max(4, bounds.x + bounds.width - MENU_WIDTH), y: bounds.y + bounds.height + 3 } } : {}) });
  }

  selectStock(stock) {
    const root = layout();
    const pane = terminalBlock(root)?.content?.pane;
    closeOverlay(props().overlay);
    if (!pane || activeStock() === stock) return;
    const background = { image: stockImage(stock), fit: "cover" };
    root.background = background;
    pane.background = background;
    root.colors = { ...root.colors, background: stock.color };
    run("layout.set", { layout: root });
  }

  selectInk(ink) {
    const root = layout();
    const terminal = terminalBlock(root);
    closeOverlay(props().overlay);
    if (!terminal) return;
    // Older versions saved the choice on the tab block. The renderer reads weight at the root.
    if ([OMNIBERK, "Berkeley Mono thickberk", "Berkeley Mono thickerberk"].includes(terminal.font)) {
      delete terminal.font;
      delete terminal.font_weight;
    }
    root.font = OMNIBERK;
    root.font_weight = ink.weight;
    run("layout.set", { layout: root });
  }

  toggleFrame() {
    const root = layout();
    const pane = terminalBlock(root)?.content?.pane;
    closeOverlay(props().overlay);
    if (!pane) return;
    if (hasFrame(pane)) {
      const { header, border, focus } = pane;
      setShared(FRAME_KEY, { header, border, focus });
      delete pane.header;
      pane.border = { width: 0, color: "border" };
      pane.focus = { width: 0, color: "accent" };
    } else {
      const saved = shared(FRAME_KEY) ?? {
        header: { content: { mod: "paper-pane" }, height: 27, position: "top", reveal: "always" },
        border: { width: 1, color: "border" }, focus: { width: 1, color: "accent" },
      };
      for (const key of ["header", "border", "focus"]) {
        if (saved[key]) pane[key] = saved[key];
        else delete pane[key];
      }
    }
    run("layout.set", { layout: root });
  }

  stockMenu() {
    const t = theme();
    const selected = activeStock();
    const root = layout();
    const installed = new Set(fonts());
    const available = installed.has(OMNIBERK);
    return v_flex().id("folio-stock-menu").size_full().bg(t.popover).p(5).overflow_y_scroll()
      .track_focus(this.handle).on_key_down(e => {
        if (/^[1-4]$/.test(e.key)) this.selectStock(STOCKS[Number(e.key) - 1]);
        if (available && /^[5-9]$/.test(e.key)) this.selectInk(OMNI_INKS[Number(e.key) - 5]);
      })
      .child(div().px(8).py(4).text_size(15).text_color(t.accent).child("Writing surface"))
      .children(STOCKS.map((stock, i) => h_flex().id(`stock-${stock.file}`).h(ROW_HEIGHT).flex_none()
        .px(7).gap(9).items_center().cursor_pointer().hover(el => el.bg(t.hover))
        .on_click(() => this.selectStock(stock))
        .child(div().border(1).border_color(t.border).child(image(stockImage(stock)).w(45).h(30)))
        .child(v_flex().flex_1().min_w(0)
          .child(div().text_size(15).text_color(t.foreground).child(stock.name))
          .child(div().text_size(12).text_color(t.muted).child(stock.grain)))
        .child(div().text_size(13).text_color(t.accent).child(selected === stock ? "✓" : String(i + 1)))))
      .child(h_flex().id("folio-terminal-frame").h(INK_ROW_HEIGHT).flex_none().px(8).items_center()
        .border_t(1).border_color(t.border).cursor_pointer().hover(el => el.bg(t.hover))
        .on_click(() => this.toggleFrame())
        .child(div().flex_1().text_size(15).text_color(t.foreground).child("Terminal border & header"))
        .child(div().text_size(13).text_color(t.accent).child(hasFrame(terminalBlock(root)?.content?.pane) ? "On" : "Off")))
      .child(div().px(8).py(4).border_t(1).border_color(t.border).text_size(15).text_color(t.accent).child("Interface typeface"))
      .children(UI_FONTS.map(family => h_flex().id(`folio-ui-${family}`).h(INK_ROW_HEIGHT).flex_none()
        .px(8).items_center().text_color(installed.has(family) ? t.foreground : t.muted)
        .when(installed.has(family), el => el.cursor_pointer().hover(row => row.bg(t.hover)).on_click(() => {
          const current = layout();
          closeOverlay(props().overlay);
          if (current && current.ui_font !== family) run("layout.set", { layout: { ...current, ui_font: family } });
        }))
        .child(div().flex_1().font_family(family).text_size(16).child(family))
        .child(div().text_size(13).text_color(t.muted).child(!installed.has(family) ? "Uninstalled" : root?.ui_font === family ? "✓" : ""))))
      .child(div().px(8).py(4).border_t(1).border_color(t.border).text_size(15).text_color(t.accent).child("Terminal ink weight"))
      .when(!available, el => el.child(div().px(8).py(4).text_size(13).text_color(t.muted).child("Install Berkeley Mono omniberk to select a weight.")))
      .children((available ? OMNI_INKS : []).map((ink, i) => h_flex().id(`folio-ink-${ink.weight}`).h(INK_ROW_HEIGHT).flex_none()
        .px(8).gap(9).items_center().text_color(t.foreground).cursor_pointer()
        .hover(row => row.bg(t.hover)).on_click(() => this.selectInk(ink))
        .child(div().w(45).text_center().font_family(OMNIBERK).font_weight(ink.weight).text_size(16).child("Aa"))
        .child(div().flex_1().text_size(15).child(ink.name))
        .child(div().text_size(13).text_color(t.muted)
          .child(root?.font === OMNIBERK && root.font_weight === ink.weight ? "✓" : i < 5 ? String(i + 5) : ""))));
  }

  brand() {
    const t = theme();
    const sidebar = layout()?.children?.find(node => node.id === "sidebar");
    const width = this.brandWidth ?? sidebar?.size?.px ?? 246;
    const narrow = width < 160;
    const mac = window()?.platform === "macos";
    const topInset = narrow && mac && !window()?.fullscreen ? 19 : 0;
    // "erdr" in Luminari is 1.91 em wide.
    const typeRatio = 33 / 43;
    const initialSize = w => w < 160 ? sidebarArtWidth(w)
      : Math.floor(sidebarArtWidth(w) / (1 + 1.91 * typeRatio));
    const side = initialSize(width);
    const index = Math.max(0, INITIALS.indexOf(shared(INITIAL_KEY)));
    const file = narrow && index === 0 ? "initial-h.png" : INITIALS[index];
    const initial = image(`${ART}/${file}`).size(side).flex_none();
    const toggle = () => {
      if (!narrow) setShared("sidebar.width", sidebar?.size?.px ?? width);
      setShared("sidebar.collapsed", !narrow);
      run("layout.resize", { id: "sidebar", px: narrow ? shared("sidebar.width") ?? 246 : mac ? 76 : 48 });
    };
    return v_flex().id("folio-brand").size_full().px(narrow ? 4 : 12).pt(topInset).overflow_hidden()
      .on_size_change((size, cx) => {
        if (size.width <= 0) return;
        const zoom = settings().zoom || 1;
        const w = Math.round(size.width / zoom);
        const height = w < 160 ? 68 : 26 + Math.ceil(initialSize(w) * 1.05) + 14;
        if (Math.abs(size.height / zoom - height) > 1) run("layout.resize", { id: "brand", px: height });
        if (w !== this.brandWidth) { this.brandWidth = w; cx.notify(); }
      })
      .when(narrow, el => el.items_center().justify_center().child(h_flex().id("folio-rail").items_center()
        .cursor_pointer().tooltip("Expand sidebar").on_mouse_down("left", (_e, cx) => cx.stop_propagation())
        .on_click(toggle).child(initial)))
      .when(!narrow, el => el
        .child(h_flex().h(26).flex_none().justify_end().items_center()
          .child(button("folio-search", "search", "Search workspace", () => run("mod.open", { name: "picker" })))
          .child(button("folio-rail", "sidebar", "Collapse sidebar", toggle)))
        .child(h_flex().flex_1().min_h(0).pb(6).items_center().justify_center()
          .child(h_flex().id("folio-cycle-initial").size(side).flex_none().cursor_pointer()
            .tooltip("Change illuminated initial").on_mouse_down("left", (_e, cx) => cx.stop_propagation())
            .on_click(() => setShared(INITIAL_KEY, INITIALS[(index + 1) % INITIALS.length])).child(initial))
          .child(div().flex_none().font_family("Luminari").text_size(Math.floor(side * typeRatio))
            .text_color(t.foreground).child("erdr"))));
  }

  runningTitle() {
    const t = theme();
    const space = spaces().find(item => item.active);
    const tab = space?.tabs.find(item => item.active);
    const sidebarHidden = layout()?.children?.find(node => node.id === "sidebar")?.hidden;
    return h_flex().id("running-title").size_full().px(16).gap(12).items_center().overflow_hidden()
      .when(sidebarHidden && window()?.platform === "macos" && !window()?.fullscreen, el => el.pl(80))
      .on_size_change((size, cx) => {
        const wide = size.width >= 570;
        if (wide !== this.wide) { this.wide = wide; cx.notify(); }
      })
      .child(div().flex_none().text_size(27).text_color(t.accent).child("¶"))
      .child(div().min_w(0).truncate().font_family("Luminari").text_size(28)
        .text_color(t.foreground).child(space?.name || "Herdr"))
      .child(div().flex_1().min_w(0).h(1).bg(t.border))
      .when(this.wide, el => el.child(image(`${ART}/rinceau.png`).w(166).h(36).flex_none()))
      .child(h_flex().id("folio-paper").flex_none().items_center().gap(5).px(6).h(26)
        .text_size(15).text_color(t.muted).cursor_pointer().hover(el => el.bg(t.hover))
        .on_mouse_down("left", (e, cx) => { cx.stop_propagation(); this.openStocks(e.bounds); })
        .child("Paper & Ink").child(svg(`${INK}/chevron-down.svg`).size(11)))
      .when(Boolean(tab), el => el.child(div().flex_none().italic().text_size(18)
        .text_color(t.accent).child(`fol. ${folio(tab.index)}`)));
  }

  illuminatedRule(vertical) {
    const breadth = 11;
    // Both orientations use the same 1100 × 64 painting. At 138 and 1066
    // the penwork meets at the same phase, three repeats apart.
    const scale = breadth / 64;
    const repeat = (1066 - 138) * scale;
    const offset = -138 * scale;
    const paintedLength = 1100 * scale;
    const strip = vertical ? v_flex() : h_flex();
    const file = vertical ? "line-filler-vertical.jpg" : "line-filler.jpg";
    if (vertical) {
      strip.cursor_col_resize().on_mouse_down("left", (event, cx) => {
        const sidebar = layout()?.children?.find(node => node.id === "sidebar");
        if (!sidebar) return;
        this.resizeDrag = { x: event.position.x, width: sidebar.hidden ? 0 : sidebar.size.px,
          min: sidebar.min, max: sidebar.max, hidden: sidebar.hidden };
        cx.stop_propagation();
      }).on_window_mouse_move(event => {
        const drag = this.resizeDrag;
        if (!drag) return;
        if (event.pressed_button !== "left") { this.resizeDrag = null; return; }
        const delta = (event.position.x - drag.x) / (settings().zoom || 1);
        if (drag.hidden && delta <= 0) return;
        const width = Math.round(Math.max(drag.min, Math.min(drag.max, drag.width + delta)));
        if (width === drag.lastWidth) return;
        if (drag.hidden) { run("layout.show", { id: "sidebar" }); drag.hidden = false; }
        run("layout.resize", { id: "sidebar", px: width });
        drag.lastWidth = width;
      }).on_window_mouse_up("left", () => { this.resizeDrag = null; });
    }
    return strip.id(vertical ? "illuminated-divider" : "gilded-rule").size_full().overflow_hidden()
      .on_size_change((size, cx) => {
        const span = vertical ? size.height : size.width;
        const tiles = Math.ceil(span / ((settings().zoom || 1) * repeat));
        if (tiles !== this.tiles) { this.tiles = tiles; cx.notify(); }
      })
      .children(Array.from({ length: this.tiles ?? 7 }, () => div().relative().flex_none().overflow_hidden()
        .w(vertical ? breadth : repeat).h(vertical ? repeat : breadth)
        // Extra room across the band keeps fractional zoom from letterboxing each image.
        .child(image(`${ART}/${file}`).absolute().left(vertical ? -1 : offset).top(vertical ? offset : -1)
          .w(vertical ? breadth + 2 : paintedLength).h(vertical ? paintedLength : breadth + 2))));
  }

  render() {
    const role = props()?.role;
    if (role === "stock-menu") return this.stockMenu();
    if (role === "running-title") return this.runningTitle();
    if (role === "line-filler" || role === "sidebar-divider") return this.illuminatedRule(role === "sidebar-divider");
    if (role === "miniature") {
      const width = this.miniatureWidth ?? sidebarArtWidth(layout()?.children?.find(node => node.id === "sidebar")?.size?.px ?? 246);
      const selected = shared(MINIATURE_KEY);
      const index = Math.max(0, MINIATURES.findIndex(([file]) => file === selected));
      const [file, title] = MINIATURES[index];
      const bottomGap = 12;
      return v_flex().id("folio-miniature").size_full().items_center().justify_end().pb(bottomGap).overflow_hidden()
        .on_size_change((size, cx) => {
          if (size.width <= 0) return;
          const zoom = settings().zoom || 1;
          const artWidth = sidebarArtWidth(Math.round(size.width / zoom));
          const height = Math.ceil(artWidth / 3) + bottomGap;
          if (Math.abs(size.height / zoom - height) > 1) run("layout.resize", { id: "pastoral-miniature", px: height });
          if (artWidth !== this.miniatureWidth) { this.miniatureWidth = artWidth; cx.notify(); }
        })
        .child(h_flex().id("folio-cycle-miniature").w(width).h(width / 3).flex_none().cursor_pointer()
          .tooltip(`${title} · Click for next miniature`)
          .on_click(() => setShared(MINIATURE_KEY, MINIATURES[(index + 1) % MINIATURES.length][0]))
          .child(image(`${ART}/${file}.jpg`).size_full()));
    }
    if (role === "margin") return v_flex().size_full().items_center().justify_center()
      .child(image(`${ART}/fore-edge.png`).size_full());
    if (role === "gutter") return div();
    return this.brand();
  }
}
