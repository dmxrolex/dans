using System;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace Zuvo.Farm
{
    /// Farm mode (port of web/js/farm.js): walking, the big context button, the server queue and
    /// everything that reacts to the server's answers. The HUD half lives in FarmHud.cs.
    /// Every change is asked from the `farm` endpoint, which owns the economy.
    public partial class FarmGame : MonoBehaviour
    {
        static readonly string[][] GUIDE =
        {
            new[] { "plant", "Plant seeds in your field" },
            new[] { "harvest", "Harvest when it’s ripe" },
            new[] { "feed", "Feed your chickens wheat" },
            new[] { "sell", "Sell your crops at the Market" },
            new[] { "order", "Fill an order on the Board" },
            new[] { "buy", "Buy new seeds at the Market" },
        };
        static readonly Dictionary<string, string> ANIMAL_SFX = new Dictionary<string, string> { ["chicken"] = "cluck", ["cow"] = "moo", ["sheep"] = "baa", ["pig"] = "oink" };
        const float SPEED = 5.2f, AV_R = 0.35f;

        public FarmWorld World;
        public Camera Cam;
        J st;
        double skew;
        bool active;
        int plot = -1;
        string pen;
        string zoneIn;
        string pick;
        List<string> guide;

        // ---- me
        float px, pz, ry, walkT;
        Transform me, meBody;
        float yaw, pitch = 0.42f; // TOPDOWN.pitch

        public static FarmGame Create(Camera cam)
        {
            var go = new GameObject("Farm");
            var g = go.AddComponent<FarmGame>();
            g.Cam = cam;
            g.World = go.AddComponent<FarmWorld>();
            g.World.ServerNow = g.Now;
            g.World.MePos = () => new Vector2(g.px, g.pz);
            return g;
        }

        double Now() => Bridge.NowMs + skew;
        Crop CropOf(string id) => id != null && World.Crops.TryGetValue(id, out var c) ? c : null;
        AnimalDef Animal(string id) => World.AnimalDefs.FirstOrDefault(a => a.id == id);

        void Start()
        {
            pick = PlayerPrefs.GetString("fm.pick", "wheat");
            guide = PlayerPrefs.GetString("fm.guide", "").Split(',').Where(s => s.Length > 0).ToList();
            World.Build();
            me = Obj.Group(transform, 0, 0, 0, "me").transform;
            meBody = Obj.Mesh(me, FarmArt.Slime(), Mat.Lit(), name: "slime").transform;
            Place(FarmWorld.SPAWN.x, FarmWorld.SPAWN.y);
            BuildHud();
            active = true;
            Ask(new Dictionary<string, object> { ["op"] = "state" }, r =>
            {
                if (r.IsNull || PlayerPrefs.GetInt("fm.hello", 0) == 1) return;
                PlayerPrefs.SetInt("fm.hello", 1);
                Banner("🏡", "Your farm!", "Grow crops, sell them, fill orders, level up", "green");
            });
            InvokeRepeating(nameof(Tick1s), 1, 1);
        }

        void Place(float lx, float lz)
        {
            px = FarmWorld.FX + lx; pz = FarmWorld.FZ + lz; ry = Mathf.PI; yaw = 0;
            SyncMe(0);
        }

        // ================================================================== server
        readonly Queue<(Dictionary<string, object> input, Action<J> done)> asks = new Queue<(Dictionary<string, object>, Action<J>)>();
        bool asking;

        /// Queues a farm op; done gets the answer (or a null J when it failed).
        void Ask(Dictionary<string, object> input, Action<J> done = null)
        {
            asks.Enqueue((input, done));
            if (!asking) NextAsk();
        }
        void NextAsk()
        {
            if (asks.Count == 0) { asking = false; return; }
            asking = true;
            var (input, done) = asks.Dequeue();
            Bridge.Call("farm", input, (r, err) =>
            {
                if (err != null)
                {
                    string msg = string.IsNullOrEmpty(err.Message) ? "Try again" : err.Message.Replace("Error: ", "");
                    UI.I.Toast(msg, 2.2f);
                    Sfx.Play("error"); Bridge.Haptic("light");
                    done?.Invoke(default);
                }
                else
                {
                    try { Apply(r, (string)input["op"]); } catch (Exception e) { Debug.LogException(e); }
                    done?.Invoke(r);
                }
                NextAsk();
            });
        }

        void Apply(J r, string op)
        {
            if (r.IsNull) return;
            skew = r["now"].Num - Bridge.NowMs;
            if (r.Has("crops")) foreach (var c in r["crops"].Items) { var cr = Crop.From(c); World.Crops[cr.id] = cr; }
            if (r.Has("animalDefs")) World.AnimalDefs = r["animalDefs"].Items.Select(AnimalDef.From).ToList();
            var old = st;
            st = r;
            World.SetState(r);
            World.SetPens(r["pens"]);
            var g = r["gained"];
            float gc = g["coins"].Float, gx = g["crystals"].Float;
            PaintHud(gc > 0 || gx > 0 ? 0.65f : 0);
            if (gx > 0)
            {
                Sfx.Play("crystal"); Bridge.Haptic("heavy");
                Banner("crystal", "+" + gx + " Crystal" + (gx > 1 ? "s" : ""), "A rare find!", "blue");
            }
            var lucky = g["items"].Items.Select(k => k.Str).Where(k => k.EndsWith(":g") || k.EndsWith(":r")).ToList();
            if (lucky.Count > 0)
            {
                string rainbow = lucky.FirstOrDefault(k => k.EndsWith(":r")), k = rainbow ?? lucky[0];
                var c = CropOf(k.Split(':')[0]);
                if (c != null) Banner(c.e, rainbow != null ? "RAINBOW!" : "GOLDEN!", c.name + " sells for ×" + (rainbow != null ? r["gold"][1].Str : r["gold"][0].Str), rainbow != null ? "rainbow" : "gold");
                Sfx.Play("levelUp");
            }
            if (g["xp"].Float > 0) XpFx(g["xp"].Int);
            if (g["full"].Bool) UI.I.Toast("📦 Barn full: sell crops or upgrade it", 2.4f);
            if (!old.IsNull && r["level"].Int > old["level"].Int)
            {
                int lv = r["level"].Int;
                var fresh = World.Crops.Values.Where(c => c.lvl == lv).Select(c => c.e + " " + c.name).ToArray();
                Banner("⭐", "Level " + lv, fresh.Length > 0 ? "New seeds unlocked" : "Keep growing!", "violet", fresh);
                Sfx.Play("levelUp"); Bridge.Haptic("heavy");
                Sparks.I.Emit(px, 1.2f, pz, 40, new[] { "#ffd23a", "#ffffff", "#8f7cff" }, 3, 4, 0.18f, 0.9f, -6);
            }
            string adopted = g["adopted"].Str;
            if (adopted != "" && Animal(adopted) is AnimalDef ad)
            {
                Banner(ad.e, "New " + ad.name + "!", "Feed it " + CropOf(ad.feed)?.e + " to get " + CropOf(ad.prod)?.e, "green");
                if (ANIMAL_SFX.TryGetValue(ad.id, out var snd)) Sfx.Play(snd);
            }
            string did = op == "plant" ? "plant" : op == "harvest" ? "harvest" : op == "sell" || op == "sellall" ? "sell" : op == "deliver" ? "order" : op == "buy" ? "buy" : op == "tend" ? "feed" : null;
            if (did != null) Done(did);
            World.SetOrders(OrderState());
            if (panelKind != null) RenderPanel();
            RefreshAct(true);
            PaintGoal();
        }

        // ================================================================== state helpers
        int Level => st["level"].Int;
        double Coins => st["coins"].Num;
        double Crystals => st["crystals"].Num;

        List<(string id, int n)> SeedsOwned()
        {
            var o = new List<(string, int)>();
            if (st.IsNull) return o;
            foreach (var s in st["seeds"].Items) if (s[1].Int > 0) o.Add((s[0].Str, s[1].Int));
            return o;
        }
        (string id, int n)? PickSeed()
        {
            var own = SeedsOwned();
            if (own.Count == 0) return null;
            foreach (var s in own) if (s.id == pick) return s;
            return own[0];
        }
        int Have(string id)
        {
            int n = 0;
            foreach (var b in st["barn"].Items) { string k = b[0].Str; if (k == id || k == id + ":g" || k == id + ":r") n += b[1].Int; }
            return n;
        }
        List<double> PenOf(string id)
        {
            var o = new List<double>();
            if (st.IsNull) return o;
            foreach (var p in st["pens"].Items) if (p[0].Str == id) foreach (var t in p[1].Items) o.Add(t.Num);
            return o;
        }
        /// Per order slot: 1 can deliver, 0 not yet, -1 waiting for a new one.
        List<int> OrderState()
        {
            var o = new List<int>();
            if (st.IsNull) return o;
            foreach (var ord in st["orders"].Items)
            {
                var it = ord[0];
                if (it.Count == 0) { o.Add(-1); continue; }
                bool ok = true;
                foreach (var x in it.Items) if (Have(x[0].Str) < x[1].Int) ok = false;
                o.Add(ok ? 1 : 0);
            }
            return o;
        }

        // ================================================================== what the big button does here
        class Ctx { public string kind, label, icon, col, seed, n; public float u = -1; public AnimalDef a; }

        Ctx PenCtx(string id)
        {
            var a = Animal(id);
            if (a == null || st.IsNull) return null;
            var list = PenOf(id); double now = Now(), dur = a.min * 60000;
            var prod = CropOf(a.prod); var feed = CropOf(a.feed);
            if (prod == null || feed == null) return null;
            if (Level < a.lvl) return new Ctx { kind = "penlock", icon = "🔒", label = "Level " + a.lvl, a = a };
            if (list.Count == 0) return new Ctx { kind = "adopt", icon = a.e, label = "Buy", a = a };
            int ready = list.Count(t => t > 0 && now >= t + dur), hungry = list.Count(t => t <= 0);
            if (ready > 0) return new Ctx { kind = "tend", icon = prod.e, label = "Collect", n = ready > 1 ? ready.ToString() : null, a = a };
            if (hungry > 0 && Have(a.feed) >= a.fn) return new Ctx { kind = "tend", icon = feed.e, label = "Feed", n = hungry > 1 ? hungry.ToString() : null, a = a };
            if (hungry > 0) return new Ctx { kind = "needfeed", icon = feed.e, label = "Need " + feed.name, a = a };
            double next = list.Min(t => t + dur), soonest = list.First(t => t + dur == next);
            return new Ctx { kind = "animalgrow", icon = a.e, label = UI.Left(next - now), u = Mathf.Min(1, (float)((now - soonest) / dur)), col = prod.col, a = a };
        }

        Ctx Context()
        {
            if (st.IsNull) return null;
            int i = plot;
            if (i < 0 && pen != null) return PenCtx(pen);
            if (i < 0) return null;
            int n = st["plots"].Count;
            if (i >= n) return st["plotNext"].IsNull ? null : new Ctx { kind = "expand", label = "Buy land", icon = "🪧" };
            var s = World.StageOf(i, Now());
            if (s.c == null)
            {
                var p = PickSeed();
                return p.HasValue ? new Ctx { kind = "plant", label = "Plant", icon = CropOf(p.Value.id)?.e ?? "🌱", seed = p.Value.id } : new Ctx { kind = "shop", label = "Get seeds", icon = "🛒" };
            }
            if (s.stage == 3) return new Ctx { kind = "harvest", label = "Harvest", icon = s.c.e };
            return new Ctx { kind = "grow", label = UI.Left(s.left), icon = s.c.e, u = s.u, col = s.c.col };
        }

        Ctx AllCtx()
        {
            if (st.IsNull) return null;
            double now = Now();
            int n = st["plots"].Count, readyN = 0, emptyN = 0;
            for (int k = 0; k < n; k++)
            {
                if (World.StageOf(k, now).stage == 3) readyN++;
                if (string.IsNullOrEmpty(st["plots"][k][0].Str)) emptyN++;
            }
            var p = PickSeed();
            var pc = pen != null && plot < 0 ? PenCtx(pen) : null;
            if (pc != null && pc.kind != "penlock" && pc.kind != "adopt" && PenOf(pc.a.id).Count < pc.a.max) return new Ctx { kind = "adopt", icon = pc.a.e, n = "+1", label = "Buy", seed = pc.a.id, a = pc.a };
            if (readyN > 1) return new Ctx { kind = "harvest", icon = "🧺", n = readyN.ToString(), label = "Harvest all" };
            if (plot >= 0 && emptyN > 1 && p.HasValue) return new Ctx { kind = "plant", icon = CropOf(p.Value.id)?.e, n = Mathf.Min(emptyN, p.Value.n).ToString(), label = "Plant all", seed = p.Value.id };
            return null;
        }

        void Press()
        {
            var c = Context();
            if (c == null) return;
            Bridge.Haptic("light");
            switch (c.kind)
            {
                case "harvest": Harvest(new List<int> { plot }, false); break;
                case "plant": Plant(c.seed, new List<int> { plot }, UI.Center(act), false); break;
                case "shop": tab = "seeds"; OpenPanel("market"); break;
                case "grow": case "expand": case "adopt": TogglePop(c.kind); break;
                case "animalgrow": TogglePop("adopt"); break;
                case "tend": Tend(c.a); break;
                case "needfeed":
                    var f = CropOf(c.a.feed);
                    UI.I.Toast(c.a.e + " eats " + c.a.fn + " " + f.e + " " + f.name + " each — grow some in your field", 2.6f);
                    Sfx.Play("error"); break;
                case "penlock": UI.I.Toast(c.a.e + " " + c.a.name + "s unlock at level " + c.a.lvl, 2.2f); break;
            }
        }

        void PressAll()
        {
            var a = allCtx;
            if (a == null || st.IsNull) return;
            if (a.kind != "adopt") ClosePop();
            Bridge.Haptic("medium");
            double now = Now();
            int n = st["plots"].Count;
            if (a.kind == "adopt") { TogglePop("adopt"); return; }
            if (a.kind == "harvest") Harvest(Enumerable.Range(0, n).Where(k => World.StageOf(k, now).stage == 3).ToList(), true);
            else Plant(a.seed, Enumerable.Range(0, n).Where(k => string.IsNullOrEmpty(st["plots"][k][0].Str)).ToList(), UI.Center(all), true);
        }

        // ================================================================== actions
        void Harvest(List<int> idx, bool everything)
        {
            double now = Now(); int flown = 0;
            foreach (int k in idx)
            {
                var s = World.StageOf(k, now);
                if (s.stage != 3) continue;
                World.Reap(k);
                Burst(k, s.c.col);
                if (flown < 14) { int n = Mathf.Min((int)s.c.y, Mathf.Min(3, 14 - flown)); flown += n; FlyFromWorld(k, s.c.e, Chip("barn"), n); }
            }
            Sfx.Play("harvest"); Bridge.Haptic("medium");
            Ask(everything ? Op("harvest", ("all", true)) : Op("harvest", ("plot", idx[0])));
        }

        // collect what's ready, then feed the hungry ones (one tap)
        void Tend(AnimalDef a)
        {
            var ready = World.AnimalSpots(a.id, "ready"); var hungry = World.AnimalSpots(a.id, "hungry");
            var prod = CropOf(a.prod); var feed = CropOf(a.feed);
            for (int j = 0; j < Mathf.Min(8, ready.Count); j++)
            {
                var p = ready[j];
                var s = UI.I.WorldToPanel(Cam, p.x, p.y, p.z);
                if (s.HasValue) UI.I.Fly(s.Value, Chip("barn"), default, prod.e, j * 0.09f, 0.85f);
                Sparks.I.Emit(p.x, p.y, p.z, 12, new[] { prod.col, "#ffffff", "#ffe27a" }, 2, 2.4f, 0.15f, 0.7f, -6);
            }
            if (ready.Count == 0 && hungry.Count > 0)
            {
                var P = World.PenSpot(a.id);
                var to = UI.I.WorldToPanel(Cam, P.x, 0.4f, P.z + (P.z > FarmWorld.FZ ? 1 : -1) * 0.45f);
                if (to.HasValue)
                    for (int j = 0; j < Mathf.Min(5, hungry.Count * a.fn); j++) UI.I.Fly(UI.Center(Chip("barn")), null, to.Value, feed.e, j * 0.08f, 0.65f);
            }
            if (ANIMAL_SFX.TryGetValue(a.id, out var snd)) Sfx.Play(snd);
            Bridge.Haptic("medium");
            Ask(Op("tend", ("animal", a.id)));
        }

        void Plant(string cropId, List<int> idx, Vector2 from, bool everything)
        {
            if (string.IsNullOrEmpty(cropId) || st.IsNull) return;
            pick = cropId; PlayerPrefs.SetString("fm.pick", cropId);
            var c = CropOf(cropId);
            int have = SeedsOwned().Where(s => s.id == cropId).Select(s => s.n).FirstOrDefault();
            var targets = idx.Where(k => k < st["plots"].Count && string.IsNullOrEmpty(st["plots"][k][0].Str)).Take(have).ToList();
            if (targets.Count == 0 || c == null) return;
            for (int j = 0; j < Mathf.Min(8, targets.Count); j++)
            {
                int k = targets[j];
                var p = FarmWorld.PlotWorld(k);
                var to = UI.I.WorldToPanel(Cam, p.x, 0.3f, p.y);
                if (to.HasValue) UI.I.Fly(from, null, to.Value, c.e, j * 0.07f, 0.52f, () => Puff(k));
                else Puff(k);
            }
            Sfx.Play("plant"); Bridge.Haptic("medium");
            Ask(everything ? Op("plant", ("all", true), ("crop", cropId)) : Op("plant", ("plot", targets[0]), ("crop", cropId)));
        }

        static Dictionary<string, object> Op(string op, params (string k, object v)[] kv)
        {
            var d = new Dictionary<string, object> { ["op"] = op };
            foreach (var (k, v) in kv) d[k] = v;
            return d;
        }

        // ---- fx
        void Burst(int k, string col)
        {
            var p = FarmWorld.PlotWorld(k);
            Sparks.I.Emit(p.x, 0.7f, p.y, 30, new[] { col ?? "#ffffff", "#ffffff", "#ffe27a" }, 3.2f, 3.4f, 0.2f, 0.8f, -8);
            Sparks.I.Emit(p.x, 0.35f, p.y, 18, new[] { "#8a5a32", "#6fdc5c" }, 2.2f, 1.2f, 0.16f, 0.55f, -6, true);
        }
        void Puff(int k)
        {
            var p = FarmWorld.PlotWorld(k);
            Sparks.I.Emit(p.x, 0.35f, p.y, 18, new[] { "#8a5a32", "#6b4526", "#5fd35a" }, 1.8f, 1.8f, 0.15f, 0.6f, -6, true);
            Sparks.I.Emit(p.x, 0.5f, p.y, 6, new[] { "#bdf5ff" }, 0.6f, 1.4f, 0.1f, 0.5f, -3);
        }
        void FlyFromWorld(int k, string emoji, VisualElement to, int n)
        {
            var p = FarmWorld.PlotWorld(k);
            var s = UI.I.WorldToPanel(Cam, p.x, 0.9f, p.y);
            if (!s.HasValue) return;
            for (int j = 0; j < n; j++) UI.I.Fly(s.Value + new Vector2((UnityEngine.Random.value - 0.5f) * 40, 0), to, default, emoji, 0.12f + j * 0.09f, 0.9f);
        }
        void XpFx(int xp)
        {
            var s = UI.I.WorldToPanel(Cam, px, 2.4f, pz);
            if (!s.HasValue) return;
            UI.I.FloatText("+" + xp + " XP", s.Value, "zv-float fm-xp");
            for (int j = 0; j < 3; j++) UI.I.Fly(s.Value, lvChip, default, "⭐", 0.25f + j * 0.11f, 0.85f);
        }

        // ================================================================== the guide
        void Done(string id)
        {
            if (guide.Contains(id)) return;
            guide.Add(id); PlayerPrefs.SetString("fm.guide", string.Join(",", guide));
            if (GUIDE.All(g => guide.Contains(g[0]))) Banner("🏆", "Farmer!", "You know the basics. Grow rarer crops to earn more.", "gold");
        }
        string[] GoalNow() => GUIDE.FirstOrDefault(g => !guide.Contains(g[0]));

        // ================================================================== every frame
        float lastAct;
        void Update()
        {
            if (!active) return;
            float dt = Mathf.Min(Time.deltaTime, 0.05f);
            Vector2 mv = MoveInput();
            bool walking = mv.sqrMagnitude > 0.0025f && panelKind == null;
            if (walking)
            {
                float sy = Mathf.Sin(yaw), cy = Mathf.Cos(yaw);
                Vector2 fwd = new Vector2(-sy, -cy), right = new Vector2(cy, -sy);
                Vector2 d = right * mv.x + fwd * mv.y;
                if (d.magnitude > 1) d.Normalize();
                var p = World.Collide(new Vector2(px + d.x * SPEED * dt, pz + d.y * SPEED * dt), AV_R);
                px = p.x; pz = p.y;
                float want = Mathf.Atan2(d.x, d.y);
                ry = Mathf.LerpAngle(ry * Mathf.Rad2Deg, want * Mathf.Rad2Deg, 1 - Mathf.Exp(-14 * dt)) * Mathf.Deg2Rad;
                walkT += dt;
                OnMove();
            }
            SyncMe(walking ? walkT : -1);
            CameraFollow(dt);
            if (Time.time - lastAct > 0.25f) { lastAct = Time.time; RefreshAct(false); }
        }

        void SyncMe(float walk)
        {
            me.localPosition = Conv.P(px, 0, pz);
            me.localRotation = Conv.Yaw(ry);
            float t = Time.time;
            float sq = walk >= 0 ? Mathf.Abs(Mathf.Sin(walk * 9)) : 0.5f + 0.5f * Mathf.Sin(t * 2.4f);
            float k = walk >= 0 ? 0.14f : 0.04f;
            meBody.localScale = new Vector3(1 + sq * k * 0.6f, 1 - sq * k, 1 + sq * k * 0.6f);
            meBody.localPosition = new Vector3(0, walk >= 0 ? Mathf.Abs(Mathf.Sin(walk * 9)) * 0.12f : 0, 0);
        }

        void OnMove()
        {
            int i = World.NearPlot(px, pz);
            if (i != plot) { plot = i; World.Highlight(i); ClosePop(); }
            string pn = i < 0 ? World.NearPen(px, pz) : null;
            if (pn != pen) { pen = pn; ClosePop(); }
            RefreshAct(false);
            var zones = new (string, Zone)[] { ("barn", World.BarnZone), ("market", World.MarketZone), ("orders", World.BoardZone) };
            string hit = null;
            foreach (var (n, z) in zones) if (z.r > 0 && Vector2.Distance(new Vector2(px, pz), new Vector2(z.x, z.z)) < z.r) { hit = n; break; }
            if (hit == null)
            {
                if (zoneIn != null)
                {
                    var z = zones.First(q => q.Item1 == zoneIn).Item2;
                    if (Vector2.Distance(new Vector2(px, pz), new Vector2(z.x, z.z)) > z.r + 0.7f) zoneIn = null;
                }
                return;
            }
            if (zoneIn == hit) return;
            zoneIn = hit;
            OpenPanel(hit);
        }

        void Tick1s()
        {
            if (!active) return;
            if (panelKind != null) TickPanel();
            var g = GoalNow();
            if (g != null && g[0] == "harvest") PaintGoal();
        }

        // ================================================================== camera + controls
        // Same walking camera as the three.js game (stage3d.js topDown): FOV 44, 10.5 m back,
        // aimed 2.2 m ahead of you at 1.5 m; dragging below the lowest orbit tilts it to look up.
        const float CAM_FOV = 44, CAM_D = 10.5f, AHEAD = 2.2f, LOOK_Y = 1.5f, MIN_PITCH = -0.55f, MAX_PITCH = 1.0f, LOW_ORBIT = 0.1f;
        Vector3 focus; bool firstCam = true;
        void CameraFollow(float dt)
        {
            if (Cam.fieldOfView != CAM_FOV) Cam.fieldOfView = CAM_FOV;
            float orbit = Mathf.Max(pitch, LOW_ORBIT), up = Mathf.Max(0, LOW_ORBIT - pitch);
            float dist = CAM_D * (1 - 0.4f * Mathf.Min(1, up / 0.5f));
            float fx = -Mathf.Sin(yaw), fz = -Mathf.Cos(yaw);
            var goal = new Vector3(px + fx * AHEAD, LOOK_Y, pz + fz * AHEAD);
            focus = firstCam ? goal : Vector3.Lerp(focus, goal, 1 - Mathf.Exp(-dt * 8));
            firstCam = false;
            float back = Mathf.Cos(orbit) * dist;
            var t = Cam.transform;
            t.position = Conv.P(focus.x - fx * back, focus.y + Mathf.Sin(orbit) * dist, focus.z - fz * back);
            t.LookAt(Conv.P(focus.x, focus.y, focus.z));
            if (up > 0) t.Rotate(-up * Mathf.Rad2Deg, 0, 0, Space.Self);
        }

        bool keysOk = true;
        Vector2 MoveInput()
        {
            Vector2 k = Vector2.zero;
            if (keysOk)
            {
                try
                {
                    if (Input.GetKey(KeyCode.W) || Input.GetKey(KeyCode.UpArrow)) k.y += 1;
                    if (Input.GetKey(KeyCode.S) || Input.GetKey(KeyCode.DownArrow)) k.y -= 1;
                    if (Input.GetKey(KeyCode.D) || Input.GetKey(KeyCode.RightArrow)) k.x += 1;
                    if (Input.GetKey(KeyCode.A) || Input.GetKey(KeyCode.LeftArrow)) k.x -= 1;
                    if (Input.GetKeyDown(KeyCode.Space) || Input.GetKeyDown(KeyCode.E)) Press();
                    if (Input.GetKeyDown(KeyCode.Escape)) { if (panelKind != null) ClosePanel(); else ClosePop(); }
                }
                catch (InvalidOperationException) { keysOk = false; }
            }
            return k.sqrMagnitude > 0 ? k.normalized : stick;
        }

        /// Called by the HUD's touch layer: drag on the right side turns the camera.
        void Look(Vector2 delta)
        {
            yaw -= delta.x * 0.0062f;
            pitch = Mathf.Clamp(pitch + delta.y * 0.0045f, MIN_PITCH, MAX_PITCH);
        }
    }
}
