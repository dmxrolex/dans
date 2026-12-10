using System;
using System.Collections.Generic;
using System.Globalization;
using System.Text;
using UnityEngine;
using UnityEngine.UIElements;

namespace Zuvo
{
    /// The UI Toolkit screen: one UIDocument built from code + USS files in Resources/UI.
    /// Sizes in USS are in "phone points": the panel scales so the shorter screen side is 390.
    public class UI : MonoBehaviour
    {
        public static UI I;
        public VisualElement Root;
        PanelSettings ps;
        readonly List<Flyer> flyers = new List<Flyer>();
        readonly List<Roll> rolls = new List<Roll>();
        VisualElement toast; float toastUntil;

        public static UI Create(params string[] sheets)
        {
            var go = new GameObject("UI");
            DontDestroyOnLoad(go);
            var ui = I = go.AddComponent<UI>();
            ui.ps = ScriptableObject.CreateInstance<PanelSettings>();
            ui.ps.scaleMode = PanelScaleMode.ConstantPixelSize;
            ui.ps.sortingOrder = 10;
            ui.ps.themeStyleSheet = ScriptableObject.CreateInstance<ThemeStyleSheet>(); // all styling comes from our USS
            var doc = go.AddComponent<UIDocument>();
            doc.panelSettings = ui.ps;
            ui.Root = doc.rootVisualElement;
            ui.Root.AddToClassList("zv-root");
            ui.Root.pickingMode = PickingMode.Ignore;
            ui.Root.style.position = Position.Absolute;
            ui.Root.style.left = 0; ui.Root.style.top = 0; ui.Root.style.right = 0; ui.Root.style.bottom = 0;
            foreach (var s in sheets) { var ss = Resources.Load<StyleSheet>("UI/" + s); if (ss) ui.Root.styleSheets.Add(ss); }
            ui.toast = El("zv-toast hidden", ui.Root);
            ui.Rescale();
            return ui;
        }

        /// Clears the HUD of the mode we are leaving (club <-> farm); the toast stays.
        public void Reset()
        {
            Root.Clear(); flyers.Clear(); rolls.Clear();
            Root.Add(toast);
        }

        int lastW, lastH;
        void Rescale()
        {
            lastW = Screen.width; lastH = Screen.height;
            ps.scale = Mathf.Max(0.5f, Mathf.Min(Screen.width, Screen.height) / 390f);
        }

        void Update()
        {
            if (Screen.width != lastW || Screen.height != lastH) Rescale();
            float t = Time.unscaledTime;
            for (int i = flyers.Count - 1; i >= 0; i--) if (!flyers[i].Step(t)) flyers.RemoveAt(i);
            for (int i = rolls.Count - 1; i >= 0; i--) if (!rolls[i].Step(t)) rolls.RemoveAt(i);
            if (toastUntil > 0 && t > toastUntil) { toastUntil = 0; toast.AddToClassList("hidden"); }
        }

        // ------------------------------------------------------------ building helpers
        public static VisualElement El(string cls = null, VisualElement parent = null, bool pick = false)
        {
            var e = new VisualElement { pickingMode = pick ? PickingMode.Position : PickingMode.Ignore };
            AddClasses(e, cls);
            parent?.Add(e);
            return e;
        }
        public static Label Txt(string text, string cls = null, VisualElement parent = null)
        {
            var l = new Label(text) { pickingMode = PickingMode.Ignore };
            AddClasses(l, cls);
            parent?.Add(l);
            return l;
        }
        /// Text that may hold emoji: plain runs become Labels, emoji become small images
        /// (UI Toolkit fonts have no emoji). Returns a row element.
        public static VisualElement Rich(string text, string cls = null, VisualElement parent = null)
        {
            var row = El("rich" + (cls != null ? " " + cls : ""), parent);
            SetRich(row, text);
            return row;
        }
        public static void SetRich(VisualElement row, string text)
        {
            row.Clear();
            var plain = new StringBuilder();
            void Flush() { var t = plain.ToString().Trim(); if (t.Length > 0) Txt(t, "rt", row); plain.Clear(); }
            var e = StringInfo.GetTextElementEnumerator(text ?? "");
            while (e.MoveNext())
            {
                string g = e.GetTextElement();
                if (IsEmoji(g)) { Flush(); Icon(g, "ei", row); }
                else plain.Append(g);
            }
            Flush();
        }
        static bool IsEmoji(string g)
        {
            int cp = char.ConvertToUtf32(g, 0);
            return cp >= 0x2190 && !(cp >= 0x3000 && cp < 0xF900) && cp != 0xFE0F;
        }

        /// A tappable element (not a Button: no theme styles to fight).
        public static VisualElement Btn(string cls, VisualElement parent, Action onTap)
        {
            var b = El(cls, parent, true);
            b.AddToClassList("zv-btn");
            b.RegisterCallback<ClickEvent>(e => { if (b.ClassListContains("disabled")) return; e.StopPropagation(); onTap?.Invoke(); });
            return b;
        }
        static void AddClasses(VisualElement e, string cls)
        {
            if (string.IsNullOrEmpty(cls)) return;
            foreach (var c in cls.Split(' ')) if (c.Length > 0) e.AddToClassList(c);
        }
        public static void Show(VisualElement e, bool on) { if (on) e.RemoveFromClassList("hidden"); else e.AddToClassList("hidden"); }
        public static bool Shown(VisualElement e) => !e.ClassListContains("hidden");

        // ------------------------------------------------------------ icons
        static readonly Dictionary<string, Texture2D> named = new Dictionary<string, Texture2D>();
        /// An emoji, or a named page image ("coin", "crystal"), as a square element.
        public static VisualElement Icon(string what, string cls = "ic", VisualElement parent = null)
        {
            var e = El(cls, parent);
            SetIcon(e, what);
            return e;
        }
        public static void SetIcon(VisualElement e, string what)
        {
            e.style.backgroundImage = new StyleBackground(IconTex(what));
        }
        public static Texture2D IconTex(string what)
        {
            if (what == "coin" || what == "crystal")
            {
                if (!named.TryGetValue(what, out var t) || !t)
                    named[what] = t = new Canvas(96, 96).Fill(what == "coin" ? "#ffc22e" : "#7ad7ff").Img(what, 0, 0, 96, 96).ToTexture(false, true);
                return t;
            }
            return Bridge.Emoji(what ?? "", 96);
        }

        // ------------------------------------------------------------ text helpers
        public static string Nf(double n) => Math.Round(n).ToString("N0", CultureInfo.InvariantCulture);
        public static string Short(double n)
        {
            if (n >= 1e6) return (n / 1e6).ToString(n >= 1e7 ? "0" : "0.#", CultureInfo.InvariantCulture) + "M";
            if (n >= 1e4) return (n / 1e3).ToString(n >= 1e5 ? "0" : "0.#", CultureInfo.InvariantCulture) + "k";
            return Nf(n);
        }
        public static string Left(double ms)
        {
            long s = (long)Math.Max(0, Math.Ceiling(ms / 1000));
            if (s >= 3600) return s / 3600 + "h " + ((s % 3600) / 60).ToString("00") + "m";
            return s / 60 + ":" + (s % 60).ToString("00");
        }
        public static string Mins(float m) => m >= 60 ? (m / 60).ToString(CultureInfo.InvariantCulture) + "h" : m.ToString(CultureInfo.InvariantCulture) + "m";

        // ------------------------------------------------------------ toast
        public void Toast(string text, float sec = 2f)
        {
            SetRich(toast, text);
            toast.RemoveFromClassList("hidden");
            toastUntil = Time.unscaledTime + sec;
        }

        // ------------------------------------------------------------ positions
        /// Panel coordinates of a world point (three.js coords), or null when behind the camera.
        public Vector2? WorldToPanel(Camera cam, float x, float y, float z)
        {
            var p = Conv.P(x, y, z);
            if (Vector3.Dot(p - cam.transform.position, cam.transform.forward) <= 0) return null;
            return RuntimePanelUtils.CameraTransformWorldToPanel(Root.panel, p, cam);
        }
        public static Vector2 Center(VisualElement e) { var r = e.worldBound; return new Vector2(r.x + Mathf.Min(r.width / 2, 22), r.y + r.height / 2); }

        // ------------------------------------------------------------ flying loot
        class Flyer
        {
            public VisualElement el, target; public Vector2 a, b, m, j; public float t0, dur; public Action done;
            public bool Step(float t)
            {
                float u = (t - t0) / dur;
                if (u < 0) { el.style.opacity = 0; return true; }
                if (u >= 1)
                {
                    el.RemoveFromHierarchy();
                    if (target != null) { target.RemoveFromClassList("bump"); target.schedule.Execute(() => target.AddToClassList("bump")).ExecuteLater(10); target.schedule.Execute(() => target.RemoveFromClassList("bump")).ExecuteLater(220); }
                    done?.Invoke();
                    return false;
                }
                float e = u < 0.5f ? 2 * u * u : 1 - Mathf.Pow(-2 * u + 2, 2) / 2;
                Vector2 p; float s, o;
                if (u < 0.22f) { float k = u / 0.22f; p = Vector2.Lerp(a, j, k); s = Mathf.Lerp(0.3f, 1.2f, k); o = k; }
                else
                {
                    float k = (e - 0.1f) / 0.9f; k = Mathf.Clamp01(k);
                    Vector2 q0 = Vector2.Lerp(j, m, k), q1 = Vector2.Lerp(m, b, k);
                    p = Vector2.Lerp(q0, q1, k); s = Mathf.Lerp(1.2f, 0.55f, k); o = Mathf.Lerp(1, 0.85f, k);
                }
                el.style.left = p.x; el.style.top = p.y;
                el.style.scale = new Scale(new Vector3(s, s, 1));
                el.style.opacity = o;
                return true;
            }
        }
        /// Something flies along an arc from a panel point into an element (or a point).
        public void Fly(Vector2 from, VisualElement toEl, Vector2 toPt, string icon, float delay = 0, float dur = 0.8f, Action done = null, string cls = "zv-fly")
        {
            Vector2 to = toEl != null ? Center(toEl) : toPt;
            var el = Icon(icon, cls, Root);
            el.style.position = Position.Absolute;
            el.style.opacity = 0;
            var R = UnityEngine.Random.value;
            var f = new Flyer
            {
                el = el, target = toEl, a = from, b = to, t0 = Time.unscaledTime + delay, dur = dur, done = done,
                j = from + new Vector2((UnityEngine.Random.value - 0.5f) * 50, -36),
                m = new Vector2((from.x + to.x) / 2 + (R - 0.5f) * 90, Mathf.Min(from.y, to.y) - 50 - UnityEngine.Random.value * 70),
            };
            flyers.Add(f);
        }
        /// A label that floats up and fades (e.g. "+12 XP").
        public void FloatText(string text, Vector2 at, string cls = "zv-float")
        {
            var l = Rich(text, cls, Root);
            l.style.position = Position.Absolute;
            l.style.left = at.x; l.style.top = at.y;
            float t0 = Time.unscaledTime;
            var f = new Flyer { el = l, a = at, b = at + new Vector2(0, -60), j = at, m = at + new Vector2(0, -30), t0 = t0, dur = 1.3f };
            flyers.Add(f);
        }

        // ------------------------------------------------------------ rolling numbers
        class Roll
        {
            public Label l; public double from, to; public float t0; public Func<double, string> fmt;
            public bool Step(float t)
            {
                float u = Mathf.Clamp01((t - t0) / 0.6f);
                if (u <= 0) return true;
                double e = 1 - Math.Pow(1 - u, 3);
                l.text = fmt(Math.Round(from + (to - from) * e));
                return u < 1;
            }
        }
        public void RollTo(Label l, double? from, double to, float delay, Func<double, string> fmt = null)
        {
            fmt = fmt ?? Short;
            rolls.RemoveAll(r => r.l == l);
            if (from == null || from == to) { l.text = fmt(to); return; }
            rolls.Add(new Roll { l = l, from = from.Value, to = to, t0 = Time.unscaledTime + delay, fmt = fmt });
        }
    }

    /// A circular progress ring drawn as a triangle strip (Painter2D is not available everywhere).
    public class Ring : VisualElement
    {
        float u; Color col = new Color(0.2f, 0.78f, 0.35f), track = new Color(1, 1, 1, 0.25f);
        public float Width = 5;
        public Ring() { pickingMode = PickingMode.Ignore; generateVisualContent += Draw; }
        public void Set(float progress, Color c) { u = Mathf.Clamp01(progress); col = c; MarkDirtyRepaint(); }
        public Color Track { set { track = value; MarkDirtyRepaint(); } }

        void Draw(MeshGenerationContext ctx)
        {
            var r = contentRect;
            float R = Mathf.Min(r.width, r.height) / 2 - Width / 2;
            if (R <= 0) return;
            var c = r.center;
            Arc(ctx, c, R, 0, 1, track);
            if (u > 0) Arc(ctx, c, R, 0, Mathf.Max(0.02f, u), col);
        }

        void Arc(MeshGenerationContext ctx, Vector2 c, float R, float u0, float u1, Color color)
        {
            int seg = Mathf.Max(2, Mathf.CeilToInt(64 * (u1 - u0)));
            var md = ctx.Allocate((seg + 1) * 2, seg * 12);
            float ri = R - Width / 2, ro = R + Width / 2;
            for (int i = 0; i <= seg; i++)
            {
                float a = (u0 + (u1 - u0) * i / seg) * Mathf.PI * 2 - Mathf.PI / 2;
                var d = new Vector2(Mathf.Cos(a), Mathf.Sin(a));
                md.SetNextVertex(new Vertex { position = new Vector3(c.x + d.x * ri, c.y + d.y * ri, Vertex.nearZ), tint = color });
                md.SetNextVertex(new Vertex { position = new Vector3(c.x + d.x * ro, c.y + d.y * ro, Vertex.nearZ), tint = color });
            }
            for (int i = 0; i < seg; i++)
            {
                ushort a = (ushort)(i * 2), b = (ushort)(a + 1), cc = (ushort)(a + 2), d = (ushort)(a + 3);
                // both windings, so the strip shows whatever the backend's culling
                md.SetNextIndex(a); md.SetNextIndex(b); md.SetNextIndex(cc);
                md.SetNextIndex(b); md.SetNextIndex(d); md.SetNextIndex(cc);
                md.SetNextIndex(a); md.SetNextIndex(cc); md.SetNextIndex(b);
                md.SetNextIndex(b); md.SetNextIndex(cc); md.SetNextIndex(d);
            }
        }
    }
}
