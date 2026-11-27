// The opening initial, running title and folio follow the actual workspace.
// The painted borders occupy layout blocks of their own, outside the terminals.
import { View, div, image, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { closeOverlay, layout, nextCommand, openOverlay, props, run, settings, shared, setShared, spaces, theme, window } from "herdr";

const ART = "mods/illuminated-folio/art";
const INK = "mods/paper-pane/ink";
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
      width: MENU_WIDTH, height: 40 + ROW_HEIGHT * STOCKS.length,
      ...(bounds ? { at: { x: Math.max(4, bounds.x + bounds.width - MENU_WIDTH), y: bounds.y + bounds.height + 3 } } : {}) });
  }

  selectStock(stock) {
    const root = layout();
    const body = root?.children?.find(node => node.id === "work")?.children?.find(node => node.id === "work-body");
    const pane = body?.children?.find(node => node.id === "main")?.content?.pane;
    closeOverlay(props().overlay);
    if (!pane || activeStock() === stock) return;
    const background = { image: stockImage(stock), fit: "cover" };
    root.background = background;
    pane.background = background;
    root.colors = { ...root.colors, background: stock.color };
    run("layout.set", { layout: root });
  }

  stockMenu() {
    const t = theme();
    const selected = activeStock();
    return v_flex().id("folio-stock-menu").size_full().bg(t.popover).p(5)
      .track_focus(this.handle).on_key_down(e => {
        if (/^[1-4]$/.test(e.key)) this.selectStock(STOCKS[Number(e.key) - 1]);
      })
      .child(div().px(8).py(4).text_size(15).text_color(t.accent).child("Writing surface"))
      .children(STOCKS.map((stock, i) => h_flex().id(`stock-${stock.file}`).h(ROW_HEIGHT).flex_none()
        .px(7).gap(9).items_center().cursor_pointer().hover(el => el.bg(t.hover))
        .on_click(() => this.selectStock(stock))
        .child(div().border(1).border_color(t.border).child(image(stockImage(stock)).w(45).h(30)))
        .child(v_flex().flex_1().min_w(0)
          .child(div().text_size(15).text_color(t.foreground).child(stock.name))
          .child(div().text_size(12).text_color(t.muted).child(stock.grain)))
        .child(div().text_size(13).text_color(t.accent).child(selected === stock ? "✓" : String(i + 1)))));
  }

  brand() {
    const t = theme();
    const sidebar = layout()?.children?.find(node => node.id === "sidebar");
    const width = this.brandWidth ?? sidebar?.size?.px ?? 246;
    const narrow = width < 160;
    const mac = window()?.platform === "macos";
    const topInset = narrow && mac && !window()?.fullscreen ? 19 : 0;
    // "erdr" in Luminari is 1.91 em wide. Fit it and the square initial between 12px margins.
    const typeRatio = 33 / 43;
    const initialSize = w => w < 160 ? Math.max(24, Math.round(w * 43 / 246))
      : Math.floor((w - 24) / (1 + 1.91 * typeRatio));
    const side = initialSize(width);
    const initial = image(`${ART}/${narrow ? "initial-h.png" : "initial-h-large.jpg"}`).size(side).flex_none();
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
        const height = w < 160 ? 68 : 26 + Math.ceil(initialSize(w) * 1.05) + 10;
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
          .child(initial)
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
        .child("Paper").child(svg(`${INK}/chevron-down.svg`).size(11)))
      .when(Boolean(tab), el => el.child(div().flex_none().italic().text_size(18)
        .text_color(t.accent).child(`fol. ${folio(tab.index)}`)));
  }

  render() {
    const role = props()?.role;
    if (role === "stock-menu") return this.stockMenu();
    if (role === "running-title") return this.runningTitle();
    if (role === "line-filler") {
      // Repeat at the physical scale of the penwork, including on ultrawide displays.
      const width = 190;
      return h_flex().id("gilded-rule").size_full().overflow_hidden()
        .on_size_change((size, cx) => {
          const tiles = Math.ceil(size.width / width);
          if (tiles !== this.tiles) { this.tiles = tiles; cx.notify(); }
        })
        .children(Array.from({ length: this.tiles ?? 7 }, () =>
          image(`${ART}/line-filler.jpg`).w(width).h(11).flex_none()));
    }
    if (role === "miniature") {
      return h_flex().size_full().px(10).items_center().justify_center().overflow_hidden()
        .child(image(`${ART}/shepherd.jpg`).w_full().h_full());
    }
    if (role === "margin") return v_flex().size_full().items_center().justify_center()
      .child(image(`${ART}/fore-edge.png`).size_full());
    if (role === "gutter") return div();
    return this.brand();
  }
}
