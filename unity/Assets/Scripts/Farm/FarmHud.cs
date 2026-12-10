using System;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace Zuvo.Farm
{
    /// The farm HUD (port of the HUD half of web/js/farm.js), UI Toolkit + Resources/UI/Farm.uss.
    public partial class FarmGame
    {
        static readonly Dictionary<string, string> RAR = new Dictionary<string, string>
        { ["common"] = "#9aa0a6", ["uncommon"] = "#34c759", ["rare"] = "#0a84ff", ["epic"] = "#bf5af2", ["legendary"] = "#ff9f0a", ["mythic"] = "#ff375f" };

        VisualElement hud, act, all, tray, pop, goal, sheet, card, touch, joy, joyKnob, lvChip;
        Label coinsL, cryL, barnL, ordDot, lvL;
        VisualElement barnBar;
        double? shownC, shownX;
        string panelKind, tab = "sell", popKind, popPen, actKey, allKey, trayKey;
        int popPlot = -1;
        Ctx allCtx;
        Vector2 stick;

        static Color C(string hex) => Col.Hex(hex);
        VisualElement Chip(string name) => name == "barn" ? barnChip : name == "coins" ? coinChip : hud;
        VisualElement barnChip, coinChip;

        void BuildHud()
        {
            var R = UI.I.Root;
            // the touch layer under everything: left = joystick, right = look around
            touch = UI.El("fm-touch", R, true);
            joy = UI.El("fm-joy hidden", R); joyKnob = UI.El("fm-joy-knob", joy);
            int stickId = -1, lookId = -1; Vector2 stickAt = default, lookLast = default;
            touch.RegisterCallback<PointerDownEvent>(e =>
            {
                ClosePop();
                Vector2 p = e.position;
                if (p.x < touch.layout.width * 0.45f && stickId < 0)
                {
                    stickId = e.pointerId; stickAt = p;
                    joy.style.left = p.x - 60; joy.style.top = p.y - 60; UI.Show(joy, true);
                    joyKnob.style.translate = new Translate(0, 0);
                }
                else if (lookId < 0) { lookId = e.pointerId; lookLast = p; }
                touch.CapturePointer(e.pointerId);
            });
            touch.RegisterCallback<PointerMoveEvent>(e =>
            {
                Vector2 p = e.position;
                if (e.pointerId == stickId)
                {
                    Vector2 d = Vector2.ClampMagnitude(p - stickAt, 46);
                    joyKnob.style.translate = new Translate(d.x, d.y);
                    stick = new Vector2(d.x, -d.y) / 46f;
                }
                else if (e.pointerId == lookId) { Look(p - lookLast); lookLast = p; }
            });
            EventCallback<PointerUpEvent> up = e =>
            {
                if (e.pointerId == stickId) { stickId = -1; stick = Vector2.zero; UI.Show(joy, false); }
                if (e.pointerId == lookId) lookId = -1;
                touch.ReleasePointer(e.pointerId);
            };
            touch.RegisterCallback(up);
            touch.RegisterCallback<PointerCancelEvent>(e => { if (e.pointerId == stickId) { stickId = -1; stick = Vector2.zero; UI.Show(joy, false); } if (e.pointerId == lookId) lookId = -1; });

            // top chips
            hud = UI.El("fm-hud", R);
            coinChip = UI.Btn("fh coins", hud, () => { tab = "sell"; OpenPanel("market"); });
            UI.Icon("coin", "ic", coinChip); coinsL = UI.Txt("0", null, coinChip);
            var cry = UI.Btn("fh cry", hud, () => UI.I.Toast("💎 Crystals: rare finds from crops and orders. Today " + (st.IsNull ? 0 : st["crystalsToday"].Int) + "/" + (st.IsNull ? 20 : st["crystalCap"].Int), 2.6f));
            UI.Icon("crystal", "ic", cry); cryL = UI.Txt("0", null, cry);
            barnChip = UI.Btn("fh barn", hud, () => OpenPanel("barn"));
            UI.Icon("📦", "ic", barnChip); barnL = UI.Txt("0/0", null, barnChip);
            barnBar = UI.El("bar", UI.El("track", barnChip));
            var ord = UI.Btn("fh orders", hud, () => OpenPanel("orders"));
            UI.Icon("📋", "ic", ord); ordDot = UI.Txt("", "dot hidden", ord);
            lvChip = UI.El("fm-lv", R); lvL = UI.Txt("Lv 1", null, lvChip);

            goal = UI.El("fm-goal hidden", R);
            act = UI.Btn("fm-act big hidden", R, Press);
            all = UI.Btn("fm-act hidden", R, PressAll);
            tray = UI.El("fm-tray hidden", R, true);
            pop = UI.El("fm-pop hidden", R, true);
            pop.RegisterCallback<PointerDownEvent>(e => e.StopPropagation());

            sheet = UI.El("fm-sheet hidden", R, true);
            sheet.RegisterCallback<ClickEvent>(e => { if (e.target == sheet) ClosePanel(); });
            banners = UI.El("fm-banners", R);
            Boot.TeleportButton("🎧", "Club", () => Boot.Go(Boot.Mode.Club));
        }

        // ================================================================== top chips
        void PaintHud(float delay)
        {
            if (st.IsNull) return;
            UI.I.RollTo(coinsL, shownC, Coins, delay);
            UI.I.RollTo(cryL, shownX, Crystals, delay);
            shownC = Coins; shownX = Crystals;
            int used = st["used"].Int, cap = Mathf.Max(1, st["cap"].Int);
            barnL.text = used + "/" + cap;
            float k = (float)used / cap;
            barnBar.style.width = Length.Percent(Mathf.Min(1, k) * 100);
            barnBar.style.backgroundColor = C(k >= 1 ? "#ff453a" : k > 0.8f ? "#ff9f0a" : "#34c759");
            barnChip.EnableInClassList("full", k >= 1);
            int ready = OrderState().Count(v => v == 1);
            ordDot.text = ready.ToString(); UI.Show(ordDot, ready > 0);
            lvL.text = "Lv " + Level;
        }

        // ================================================================== big buttons + seed tray
        void FillAct(VisualElement b, Ctx c, bool big)
        {
            b.Clear();
            var circle = UI.El("fa-c", b);
            if (c.u >= 0)
            {
                var ring = new Ring { Width = big ? 6 : 5 };
                ring.AddToClassList("fa-ring");
                ring.Set(c.u, C(c.col ?? "#34c759"));
                circle.Add(ring);
            }
            UI.Icon(c.icon, "ic", circle);
            if (!string.IsNullOrEmpty(c.n)) UI.Txt(c.n, "n", circle);
            UI.Txt(c.label, "lb", b);
            foreach (var k in new[] { "k-harvest", "k-plant", "k-grow", "k-tend", "k-adopt", "k-expand", "k-shop", "k-needfeed", "k-penlock", "k-animalgrow" }) b.RemoveFromClassList(k);
            b.AddToClassList("k-" + c.kind);
        }

        void RefreshAct(bool force)
        {
            if (!active || act == null) return;
            var c = Context();
            string key = c == null ? "" : c.kind + c.label + c.icon + c.n + (c.u >= 0 ? Mathf.Round(c.u * 60).ToString() : "");
            if (key != actKey || force)
            {
                actKey = key;
                UI.Show(act, c != null);
                if (c != null) FillAct(act, c, true);
            }
            bool trayOn = c != null && c.kind == "plant";
            string tk = trayOn ? string.Join(",", SeedsOwned().Select(s => s.id + s.n)) + "|" + pick : "";
            if (tk != trayKey || force) { trayKey = tk; PaintTray(trayOn); }
            var a = AllCtx();
            string ak = a == null ? "" : a.kind + a.n + a.icon;
            if (ak != allKey || force)
            {
                allKey = ak; allCtx = a;
                UI.Show(all, a != null);
                if (a != null) FillAct(all, a, false);
            }
            if (UI.Shown(pop)) TickPop();
        }

        void PaintTray(bool on)
        {
            UI.Show(tray, on);
            if (!on) return;
            tray.Clear();
            foreach (var (id, n) in SeedsOwned().OrderBy(s => CropOf(s.id)?.lvl ?? 0))
            {
                var c = CropOf(id); if (c == null) continue;
                string sid = id;
                VisualElement b = null;
                b = UI.Btn("pk" + (id == pick ? " on" : ""), tray, () => { Bridge.Haptic("light"); Plant(sid, new List<int> { plot }, UI.Center(b), false); });
                b.style.borderBottomColor = C(c.col);
                UI.Icon(c.e, "ic", b);
                UI.Txt(n.ToString(), "n", b);
                UI.Txt(UI.Mins(c.min), "t", b);
            }
            var shop = UI.Btn("pk shop", tray, () => { tab = "seeds"; OpenPanel("market"); });
            UI.Icon("🛒", "ic", shop);
        }

        // ================================================================== the goal chip
        void PaintGoal()
        {
            if (!active || st.IsNull || goal == null) return;
            var g = GoalNow();
            UI.Show(goal, g != null);
            if (g == null) { World.PointAt(null); return; }
            int k = Array.IndexOf(GUIDE, g);
            goal.Clear();
            UI.Icon("🎯", "ic", goal);
            var col = UI.El("col", goal);
            UI.Txt("Goal " + (k + 1) + "/" + GUIDE.Length, "small", col);
            UI.Txt(g[1], "b", col);
            double now = Now(); int n = st["plots"].Count;
            int Find(Func<int, bool> f) { for (int j = 0; j < n; j++) if (f(j)) return j; return -1; }
            bool Empty(int j) => string.IsNullOrEmpty(st["plots"][j][0].Str);
            Spot? at = null;
            Spot PlotSpot(int j, float y, bool noRing = false) { var p = FarmWorld.PlotWorld(j); return new Spot { x = p.x, z = p.y, y = y, noRing = noRing }; }
            switch (g[0])
            {
                case "plant": { int j = Find(Empty); if (j >= 0) at = PlotSpot(j, 0.3f); break; }
                case "harvest":
                {
                    int j = Find(q => World.StageOf(q, now).stage == 3);
                    if (j < 0) j = Find(q => !Empty(q));
                    if (j >= 0) at = PlotSpot(j, 1.6f, true);
                    else { int e = Find(Empty); if (e >= 0) at = PlotSpot(e, 0.3f); }
                    break;
                }
                case "sell": case "buy": at = new Spot { x = World.MarketZone.x, z = World.MarketZone.z }; break;
                case "feed": if (World.Pens.ContainsKey("chicken")) at = World.PenSpot("chicken"); break;
                case "order": at = new Spot { x = World.BoardZone.x, z = World.BoardZone.z }; break;
            }
            World.PointAt(at);
        }

        // ================================================================== banners
        VisualElement banners;
        readonly Queue<Action> bannerQ = new Queue<Action>();
        bool bannerOn;
        void Banner(string icon, string title, string sub, string tone, string[] chips = null)
        {
            bannerQ.Enqueue(() =>
            {
                bannerOn = true;
                var b = UI.El("fm-banner t-" + tone, banners, true);
                UI.El("rays", b);
                UI.Icon(icon, "ic", b);
                UI.Rich(title, "title", b);
                if (!string.IsNullOrEmpty(sub)) UI.Rich(sub, "sub", b);
                if (chips != null && chips.Length > 0) { var row = UI.El("chips", b); foreach (var c in chips) UI.Rich(c, "chip", row); }
                bool ended = false;
                void End()
                {
                    if (ended) return; ended = true;
                    b.AddToClassList("out");
                    b.schedule.Execute(() => { b.RemoveFromHierarchy(); bannerOn = false; if (bannerQ.Count > 0) bannerQ.Dequeue()(); }).ExecuteLater(260);
                }
                b.RegisterCallback<ClickEvent>(e => End());
                b.schedule.Execute(() => b.AddToClassList("in")).ExecuteLater(20);
                b.schedule.Execute(End).ExecuteLater(chips != null && chips.Length > 0 ? 2600 : 1900);
            });
            if (!bannerOn) bannerQ.Dequeue()();
        }

        // ================================================================== popover over the big button
        void TogglePop(string kind)
        {
            if (UI.Shown(pop) && popKind == kind) { ClosePop(); return; }
            popKind = kind; popPlot = plot; popPen = pen;
            UI.Show(pop, true);
            PaintPop();
            Sfx.Play("open");
        }
        void ClosePop() { if (pop == null || !UI.Shown(pop)) return; UI.Show(pop, false); popKind = null; }

        VisualElement PriceTag(VisualElement parent, double coins, double crystals)
        {
            var pr = UI.El("pr", parent);
            if (coins > 0 || crystals <= 0) { UI.Icon("coin", "ic", pr); UI.Txt(UI.Nf(coins), null, pr); }
            if (crystals > 0) { UI.Icon("crystal", "ic", pr); UI.Txt(UI.Nf(crystals), null, pr); }
            return pr;
        }
        VisualElement Head(VisualElement parent, string icon, string title, string sub)
        {
            var h = UI.El("pp-h", parent);
            UI.Icon(icon, "ic", h);
            var col = UI.El("col", h);
            UI.Txt(title, "b", col);
            if (sub != null) UI.Txt(sub, "small", col);
            return h;
        }
        Label popTime; VisualElement popBar; Label popCost;

        void PaintPop()
        {
            pop.Clear(); popTime = null; popBar = null; popCost = null;
            if (popKind == "grow")
            {
                var s = World.StageOf(plot, Now());
                if (s.c == null || s.stage == 3) { ClosePop(); return; }
                int cost = Mathf.Max(1, Mathf.CeilToInt((float)(s.left / 60000 / 15)));
                var h = Head(pop, s.c.e, s.c.name, null);
                var tr = UI.El("rich small", h.Q("col")); UI.Icon("⏱", "ei", tr); popTime = UI.Txt(UI.Left(s.left), "rt", tr);
                popBar = UI.El("bar", UI.El("fm-prog", pop));
                popBar.style.width = Length.Percent(s.u * 100); popBar.style.backgroundColor = C(s.c.col);
                var b = UI.Btn("fm-btn cry" + (Crystals >= cost ? "" : " disabled"), pop, () =>
                {
                    int k = plot;
                    Ask(Op("speed", ("plot", k)), r =>
                    {
                        if (r.IsNull) return;
                        Sfx.Play("crystal"); Puff(k);
                        var p = FarmWorld.PlotWorld(k);
                        Sparks.I.Emit(p.x, 1, p.y, 30, new[] { "#7ad7ff", "#ffffff", "#b9a8ff" }, 2.5f, 3, 0.18f, 0.8f, -4);
                    });
                    ClosePop();
                });
                UI.Rich("⚡ Finish now", null, b);
                var pr = UI.El("pr", b); UI.Icon("crystal", "ic", pr); popCost = UI.Txt(cost.ToString(), null, pr);
            }
            else if (popKind == "adopt")
            {
                var a = Animal(popPen); if (a == null) { ClosePop(); return; }
                int n = PenOf(a.id).Count; bool ok = Coins >= a.cost0 && Crystals >= a.cost1, full = n >= a.max;
                var feed = CropOf(a.feed); var prod = CropOf(a.prod);
                Head(pop, a.e, a.name, n + " / " + a.max);
                var loop = UI.El("pp-loop", pop);
                var s1 = UI.El("st", loop); UI.Icon(feed.e, "ic", s1); UI.Txt("×" + a.fn, null, s1);
                UI.Icon("→", "arr", loop);
                var s2 = UI.El("st", loop); UI.Icon("⏱", "ic", s2); UI.Txt(UI.Mins(a.min), null, s2);
                UI.Icon("→", "arr", loop);
                var s3 = UI.El("st", loop); UI.Icon(prod.e, "ic", s3); UI.Icon("coin", "ic sm", s3); UI.Txt(UI.Nf(prod.p), null, s3);
                if (full) UI.Txt("Pen full", "fm-none", pop);
                else
                {
                    var b = UI.Btn("fm-btn" + (ok ? "" : " disabled"), pop, () => Ask(Op("adopt", ("animal", popPen)), r => { if (UI.Shown(pop)) PaintPop(); }));
                    UI.Txt("Buy", null, b); PriceTag(b, a.cost0, a.cost1);
                }
            }
            else if (popKind == "expand")
            {
                var nx = st["plotNext"]; if (nx.IsNull) { ClosePop(); return; }
                bool ok = Coins >= nx[0].Num && Crystals >= nx[1].Num;
                Head(pop, "🌱", "New plot", (st["plots"].Count + 1) + " / " + st["maxPlots"].Int);
                var b = UI.Btn("fm-btn" + (ok ? "" : " disabled"), pop, () =>
                {
                    int k = st["plots"].Count;
                    Ask(Op("expand"), r =>
                    {
                        if (r.IsNull) return;
                        Sfx.Play("buy"); Burst(k, null);
                        Banner("🌱", "New plot!", r["plots"].Count + " beds to grow on", "green");
                    });
                    ClosePop();
                });
                UI.Txt("Buy", null, b); PriceTag(b, nx[0].Num, nx[1].Num);
            }
        }
        void TickPop()
        {
            if (popKind != "grow") return;
            if (plot != popPlot) { ClosePop(); return; }
            var s = World.StageOf(plot, Now());
            if (s.c == null || s.stage == 3) { ClosePop(); return; }
            if (popTime != null) popTime.text = UI.Left(s.left);
            if (popBar != null) popBar.style.width = Length.Percent(s.u * 100);
            if (popCost != null) popCost.text = Mathf.Max(1, Mathf.CeilToInt((float)(s.left / 60000 / 15))).ToString();
        }

        // ================================================================== sheets: barn, market, orders
        void OpenPanel(string kind)
        {
            if (st.IsNull) return;
            ClosePop();
            panelKind = kind;
            UI.Show(sheet, true);
            sheet.RemoveFromClassList("in");
            sheet.schedule.Execute(() => sheet.AddToClassList("in")).ExecuteLater(16);
            stick = Vector2.zero;
            RenderPanel();
            Sfx.Play("open");
        }
        void ClosePanel()
        {
            if (panelKind == null) return;
            panelKind = null;
            sheet.RemoveFromClassList("in");
            sheet.schedule.Execute(() => { if (panelKind == null) UI.Show(sheet, false); }).ExecuteLater(200);
            Sfx.Play("close");
        }

        readonly List<(Label l, double at)> timers = new List<(Label, double)>();
        string lastKind; ScrollView body;

        void RenderPanel()
        {
            if (st.IsNull || panelKind == null) return;
            float top = body != null && lastKind == panelKind ? body.scrollOffset.y : 0;
            sheet.Clear(); timers.Clear();
            card = UI.El("fm-card fk-" + panelKind, sheet, true);
            if (panelKind == "barn") BarnPanel(); else if (panelKind == "market") MarketPanel(); else OrdersPanel();
            if (body != null && lastKind == panelKind) { var b = body; b.schedule.Execute(() => b.scrollOffset = new Vector2(0, top)).ExecuteLater(1); }
            lastKind = panelKind;
        }
        void TickPanel()
        {
            foreach (var (l, at) in timers) l.text = UI.Left(at - Now());
            if (panelKind == "market" && Now() > st["restockAt"].Num + 500) Ask(Op("state"));
            if (panelKind == "orders" && st["orders"].Items.Any(o => o[4].Num > 0 && Now() > o[4].Num + 500)) Ask(Op("state"));
        }

        VisualElement PanelHead(string icon, string title, string color, double timerAt = 0, string tag = null)
        {
            var h = UI.El("fm-head", card);
            h.style.backgroundColor = C(color);
            UI.Icon(icon, "ic", h);
            UI.Txt(title, "title", h);
            if (timerAt > 0) { var t = UI.El("fm-timer", h); UI.Icon("⏱", "ei", t); timers.Add((UI.Txt(UI.Left(timerAt - Now()), null, t), timerAt)); }
            if (tag != null) UI.Txt(tag, "fm-timer", h);
            var x = UI.Btn("fm-x", h, ClosePanel); UI.Txt("×", null, x);
            return h;
        }
        ScrollView Body()
        {
            body = new ScrollView(ScrollViewMode.Vertical);
            body.AddToClassList("fm-body");
            body.horizontalScrollerVisibility = ScrollerVisibility.Hidden;
            card.Add(body);
            return body;
        }
        VisualElement Tile(VisualElement parent, string cls, Crop c, string emoji, Action onTap = null)
        {
            var t = onTap != null ? UI.Btn("tile " + cls, parent, onTap) : UI.El("tile " + cls, parent);
            t.style.borderBottomColor = C(c.col);
            UI.Icon(emoji ?? c.e, "em", t);
            return t;
        }

        void BarnPanel()
        {
            int used = st["used"].Int, cap = Mathf.Max(1, st["cap"].Int); float k = (float)used / cap;
            PanelHead("📦", "Barn", "#d9493a", 0, "Lv " + (st["wh"].Int + 1));
            var b = Body();
            var capRow = UI.El("fm-cap" + (k >= 1 ? " full" : ""), b);
            UI.Txt(used.ToString(), "big", capRow); UI.Txt("/ " + cap, "small", capRow);
            var bar = UI.El("bar", UI.El("fm-prog big", capRow));
            bar.style.width = Length.Percent(Mathf.Min(1, k) * 100);
            bar.style.backgroundColor = C(k >= 1 ? "#ff453a" : k > 0.8f ? "#ff9f0a" : "#34c759");
            var grid = UI.El("fm-grid", b);
            bool any = false;
            foreach (var it in st["barn"].Items)
            {
                int n = it[1].Int; if (n <= 0) continue;
                var parts = it[0].Str.Split(':'); var c = CropOf(parts[0]); if (c == null) continue;
                string m = parts.Length > 1 ? parts[1] : null;
                var t = Tile(grid, "sm" + (m != null ? " m-" + m : ""), c, null);
                UI.Txt("×" + n, "cnt", t);
                if (m != null) UI.Icon(m == "g" ? "✨" : "🌈", "mut", t);
                any = true;
            }
            if (!any) UI.Txt("Harvest to fill your barn", "fm-none", grid);
            var seeds = SeedsOwned();
            if (seeds.Count > 0)
            {
                UI.Txt("Seeds", "fm-sec", b);
                var sg = UI.El("fm-grid", b);
                foreach (var (id, n) in seeds) { var c = CropOf(id); if (c == null) continue; var t = Tile(sg, "sm seedt", c, null); UI.Txt("×" + n, "cnt", t); UI.Txt("SEED", "pkt", t); }
            }
            var foot = UI.El("fm-foot", card);
            var upg = st["whNext"];
            if (!upg.IsNull)
            {
                bool ok = Coins >= upg[0].Num && Crystals >= upg[1].Num;
                var ub = UI.Btn("fm-btn" + (ok ? "" : " disabled"), foot, () => Ask(Op("upgrade"), r =>
                {
                    if (r.IsNull) return;
                    Sfx.Play("buy"); Banner("📦", "Bigger barn!", "Room for " + r["cap"].Int + " crops", "green");
                }));
                UI.Rich("⬆ +30 space", null, ub); PriceTag(ub, upg[0].Num, upg[1].Num);
            }
            else UI.Txt("Max level", "fm-none", foot);
            if (any) { var gs = UI.Btn("fm-btn ghost", foot, () => { tab = "sell"; panelKind = "market"; RenderPanel(); Sfx.Play("tab"); }); UI.Rich("🧺 Sell", null, gs); }
        }

        /// What selling n more of a crop would pay now (the server does the same sum).
        static double SaleValue(Crop c, double unit, double sold, int n)
        {
            double Q = c.y * 40, s = 0;
            for (int i = 0; i < n; i++) s += unit / (1 + (sold + i) / Q);
            return Math.Floor(s);
        }
        class SellRow { public string key, m; public int n, trend; public Crop c; public double v; public bool tired; }
        List<SellRow> SellList()
        {
            var price = new Dictionary<string, (double p, double sold)>();
            foreach (var p in st["prices"].Items) price[p[0].Str] = (p[1].Num, p[2].Num);
            var soldNow = new Dictionary<string, int>();
            var o = new List<SellRow>();
            foreach (var it in st["barn"].Items)
            {
                int n = it[1].Int; if (n <= 0) continue;
                string key = it[0].Str; var parts = key.Split(':'); string id = parts[0], m = parts.Length > 1 ? parts[1] : null;
                var c = CropOf(id); if (c == null || !price.TryGetValue(id, out var P)) continue;
                double mul = m == "r" ? st["gold"][1].Num : m == "g" ? st["gold"][0].Num : 1;
                soldNow.TryGetValue(id, out int already);
                double v = SaleValue(c, P.p * mul, P.sold + already, n);
                soldNow[id] = already + n;
                o.Add(new SellRow { key = key, m = m, n = n, c = c, v = v, trend = P.p >= c.p * 1.08 ? 1 : P.p <= c.p * 0.92 ? -1 : 0, tired = P.sold > c.y * 40 });
            }
            return o;
        }
        void CoinsFrom(VisualElement el, double amount)
        {
            var r = el.worldBound;
            int n = Mathf.Clamp(Mathf.RoundToInt(3 + (float)amount / 40), 3, 12);
            for (int j = 0; j < n; j++) UI.I.Fly(new Vector2(r.center.x + (UnityEngine.Random.value - 0.5f) * 50, r.center.y), coinChip, default, "coin", j * 0.05f, 0.76f);
            Sfx.Play("coin");
        }

        void MarketPanel()
        {
            bool sell = tab != "seeds";
            PanelHead("🧺", "Market", "#ff5a5f", sell ? st["hourEnds"].Num : st["restockAt"].Num);
            var tabs = UI.El("fm-tabs", card);
            var t1 = UI.Btn("tb" + (sell ? " on" : ""), tabs, () => { tab = "sell"; Sfx.Play("tab"); RenderPanel(); }); UI.Rich("💰 Sell", null, t1);
            var t2 = UI.Btn("tb" + (!sell ? " on" : ""), tabs, () => { tab = "seeds"; Sfx.Play("tab"); RenderPanel(); }); UI.Rich("🌱 Seeds", null, t2);
            var b = Body();
            if (sell)
            {
                var list = SellList();
                if (list.Count == 0) { UI.Txt("Nothing to sell yet", "fm-none big", b); return; }
                var grid = UI.El("fm-grid", b);
                var tiles = new List<(VisualElement, double)>();
                foreach (var s in list)
                {
                    VisualElement t = null; var row = s;
                    t = Tile(grid, (s.m != null ? "m-" + s.m : "") + (s.tired ? " tired" : ""), s.c, null, () =>
                    {
                        t.AddToClassList("disabled");
                        CoinsFrom(t, row.v);
                        Ask(Op("sell", ("item", row.key), ("n", row.n)), r => { if (!r.IsNull) { Sfx.Play("sell"); Bridge.Haptic("medium"); } });
                    });
                    UI.Txt("×" + s.n, "cnt", t);
                    if (s.trend != 0) UI.Icon(s.trend > 0 ? "📈" : "📉", "tr", t);
                    if (s.m != null) UI.Icon(s.m == "g" ? "✨" : "🌈", "mut", t);
                    var val = UI.El("val", t); UI.Icon("coin", "ic", val); UI.Txt(UI.Short(s.v), null, val);
                    tiles.Add((t, s.v));
                }
                double total = list.Sum(s => s.v);
                var foot = UI.El("fm-foot", card);
                VisualElement sa = null;
                sa = UI.Btn("fm-btn big", foot, () =>
                {
                    sa.AddToClassList("disabled");
                    int j = 0;
                    foreach (var (t, v) in tiles) { var tt = t; var vv = v; sheet.schedule.Execute(() => CoinsFrom(tt, vv / 3)).ExecuteLater(j++ * 60); }
                    Ask(Op("sellall"), r => { if (!r.IsNull) { Sfx.Play("sell"); Bridge.Haptic("heavy"); } });
                });
                UI.Txt("Sell all", null, sa); PriceTag(sa, total, 0);
                return;
            }
            var sg = UI.El("fm-grid seeds", b);
            foreach (var s in st["stock"].Items)
            {
                var c = CropOf(s[0].Str); if (c == null) continue;
                int left = s[1].Int; bool locked = Level < c.lvl, outOf = left <= 0, afford = c.x > 0 ? Crystals >= c.x : Coins >= c.c;
                var t = Tile(sg, "seed" + (locked ? " locked" : "") + (outOf ? " out" : ""), c, null);
                var rar = UI.Txt(c.rar, "rar", t); rar.style.backgroundColor = C(RAR.TryGetValue(c.rar ?? "", out var rc) ? rc : RAR["common"]);
                if (!locked && !outOf) UI.Txt("×" + left, "cnt", t);
                UI.Txt(c.name, "nm", t);
                var stats = UI.El("stats", t);
                UI.Rich("⏱ " + UI.Mins(c.min), null, stats);
                var earn = UI.El("pr", stats); UI.Icon("coin", "ic", earn); UI.Txt(UI.Short(Math.Round(c.p * c.y)), null, earn);
                if (locked) { var lk = UI.El("lk", t); UI.Rich("🔒 Lv " + c.lvl, null, lk); }
                else if (outOf) { var bo = UI.El("buy disabled", t); UI.Txt("Sold out", null, bo); }
                else
                {
                    string id = c.id; VisualElement buy = null;
                    buy = UI.Btn("buy" + (afford ? "" : " disabled"), t, () => Ask(Op("buy", ("crop", id), ("n", 1)), r =>
                    {
                        if (r.IsNull) return;
                        Sfx.Play("buy"); Bridge.Haptic("light"); pick = id; PlayerPrefs.SetString("fm.pick", id);
                        UI.I.FloatText("+1 " + c.e, UI.Center(buy), "zv-float fm-plus");
                    }));
                    if (c.x > 0) PriceTag(buy, 0, c.x); else PriceTag(buy, c.c, 0);
                }
            }
        }

        void OrdersPanel()
        {
            var ok = OrderState();
            PanelHead("📋", "Orders", "#2f8de4");
            var b = Body();
            var row = UI.El("fm-orders", b);
            int k = 0;
            foreach (var o in st["orders"].Items)
            {
                int slot = k++;
                var it = o[0];
                if (it.Count == 0)
                {
                    var w = UI.El("ord wait", row);
                    UI.Icon("⏳", "ic", w);
                    timers.Add((UI.Txt(UI.Left(o[4].Num - Now()), "b", w), o[4].Num));
                    UI.Txt("New order soon", "small", w);
                    continue;
                }
                bool can = slot < ok.Count && ok[slot] == 1;
                var card2 = UI.El("ord" + (can ? " ok" : ""), row);
                Label skipL = null; VisualElement skip = null; bool sure = false;
                skip = UI.Btn("skip", card2, () =>
                {
                    if (!sure) { sure = true; skip.AddToClassList("sure"); skipL.text = "Skip?"; skip.schedule.Execute(() => { sure = false; skip.RemoveFromClassList("sure"); skipL.text = "×"; }).ExecuteLater(2200); return; }
                    Ask(Op("skip", ("slot", slot)));
                });
                skipL = UI.Txt("×", null, skip);
                var need = UI.El("need", card2);
                foreach (var x in it.Items)
                {
                    var c = CropOf(x[0].Str); if (c == null) continue;
                    int have = Have(c.id), want = x[1].Int;
                    var nd = UI.El("nd" + (have >= want ? " got" : ""), need);
                    UI.Icon(c.e, "ic", nd); UI.Txt(Mathf.Min(have, want) + "/" + want, null, nd);
                }
                var rew = UI.El("rew", card2);
                PriceTag(rew, o[1].Num, o[3].Num);
                UI.Rich("⭐ " + o[2].Int, null, rew);
                double coins = o[1].Num; int xp = o[2].Int;
                VisualElement del = null;
                del = UI.Btn("fm-btn" + (can ? "" : " off disabled"), card2, () =>
                {
                    del.AddToClassList("disabled");
                    Ask(Op("deliver", ("slot", slot)), r =>
                    {
                        if (r.IsNull) return;
                        Sfx.Play("sell"); Bridge.Haptic("heavy");
                        CoinsFrom(card2, coins);
                        Banner("🚚", "Delivered!", "+" + UI.Nf(coins) + " Coins · +" + xp + " XP", "blue");
                    });
                });
                UI.Rich(can ? "🚚 Deliver" : "Need more", null, del);
            }
        }
    }
}
