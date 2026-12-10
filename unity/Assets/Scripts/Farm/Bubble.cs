using System.Globalization;
using UnityEngine;

namespace Zuvo.Farm
{
    /// A camera-facing badge over a plot, pen or animal (port of makeBubble/setBubble in farmworld.js).
    /// Kinds: "" (hidden), "sign", "need", "sale", "grow", "ready". The 256 x 256 texture is redrawn
    /// through the browser canvas only when what it shows changes.
    public class Bubble
    {
        const float TAU = Mathf.PI * 2;
        readonly GameObject go;
        readonly Texture2D tex;
        readonly Material mat;
        string key;

        public float BaseScale = 1;
        public string Kind { get; private set; } = "";
        public bool Visible => go.activeSelf;

        /// x, y, z are three.js-style local coordinates under parent.
        public Bubble(Transform parent, float x, float y, float z)
        {
            go = new GameObject("bubble");
            go.transform.SetParent(parent, false);
            go.transform.localPosition = Conv.P(x, y, z);
            go.AddComponent<MeshFilter>().sharedMesh = Obj.Quad;
            tex = new Texture2D(256, 256, TextureFormat.RGBA32, true, false) { wrapMode = TextureWrapMode.Clamp, filterMode = FilterMode.Bilinear };
            mat = Mat.Unlit("#ffffff", tex, zwrite: false, fog: false, twoSided: true);
            var r = go.AddComponent<MeshRenderer>();
            r.sharedMaterial = mat;
            r.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            r.receiveShadows = false;
            go.AddComponent<Billboard>();
            go.SetActive(false);
        }

        public void Place(float x, float y, float z, float scale)
        {
            var t = go.transform;
            t.localPosition = Conv.P(x, y, z);
            t.localScale = new Vector3(scale, scale, scale);
        }

        public void Destroy()
        {
            Object.Destroy(go);
            Object.Destroy(tex);
            Object.Destroy(mat);
        }

        public void Set(string kind, string a = "", float b = 0, string col = "", bool warm = false)
        {
            kind = kind ?? ""; a = a ?? ""; col = col ?? "";
            if (kind == "sign") col = warm ? "" : "dark";
            string k = kind + "|" + a + "|" + (kind == "grow" ? Mathf.Round(b * 48).ToString(CultureInfo.InvariantCulture) : b.ToString(CultureInfo.InvariantCulture)) + col;
            if (key == k) return;
            key = k; Kind = kind;
            go.SetActive(kind != "");
            if (kind == "") return;

            var g = new Canvas(256, 256).Align("center").Baseline("middle");
            const string emojiFont = "96px system-ui, \"Apple Color Emoji\", \"Segoe UI Emoji\", sans-serif";
            if (kind == "sign")
            {
                bool light = col == "";
                g.Font("900 44px system-ui, -apple-system, \"Apple Color Emoji\", sans-serif").Measure(a)
                 .Fill("rgba(0,0,0,0.25)").RRectFit(132, 96, 40, 230, 72, 20).DoFill()
                 .Fill(light ? "#ffd23a" : "#3a2a18").RRectFit(128, 90, 40, 230, 72, 20).DoFill()
                 .Fill(light ? "#5a3a00" : "#ffffff").Text(a, 128, 128);
            }
            else if (kind == "need")
            {
                g.Fill("rgba(0,0,0,0.22)").FillCircle(128, 136, 92)
                 .Fill("#ffffff").FillCircle(128, 128, 92)
                 .Stroke("#ffb020").LineWidth(10).Dash(18, 12).Begin().Arc(128, 128, 80, 0, TAU).DoStroke().Dash()
                 .Alpha(0.9f).Font(emojiFont).Text(a, 128, 136).Alpha(1);
            }
            else if (kind == "sale")
            {
                // a wooden price sign in the middle band of the square (three.js drew it at the top, then moved it down 64px)
                const float o = 64;
                long coins = 0;
                long.TryParse(a, NumberStyles.Any, CultureInfo.InvariantCulture, out coins);
                string txt = coins.ToString("N0", CultureInfo.InvariantCulture) + (b > 0 ? " +" + b.ToString(CultureInfo.InvariantCulture) + "💎" : "");
                g.Fill("rgba(0,0,0,0.25)").FillRRect(14, 22 + o, 228, 92, 22)
                 .Fill("#ffd23a").FillRRect(10, 14 + o, 236, 92, 22)
                 .Stroke("#fff3b0").LineWidth(5).StrokeRRect(18, 22 + o, 220, 76, 16)
                 .Font("900 " + (b > 0 ? 40 : 50) + "px system-ui, -apple-system, sans-serif")
                 .Fill("#5a3a00").IconText("coin", txt, 128, 62 + o, 46, 8);
            }
            else // grow / ready
            {
                bool ready = kind == "ready";
                g.Fill("rgba(0,0,0,0.22)").FillCircle(128, 136, 92)
                 .Fill(ready ? "#3ccf5a" : "#ffffff").FillCircle(128, 128, 92);
                if (ready) g.Stroke("#ffffff").LineWidth(10).Begin().Arc(128, 128, 84, 0, TAU).DoStroke();
                else
                {
                    g.Stroke("#e8e2d6").LineWidth(16).Begin().Arc(128, 128, 76, 0, TAU).DoStroke()
                     .Stroke(col != "" ? col : "#34c759").Cap("round").Begin()
                     .Arc(128, 128, 76, -Mathf.PI / 2, -Mathf.PI / 2 + TAU * Mathf.Max(0.02f, b)).DoStroke();
                }
                g.Font(emojiFont).Text(a, 128, 136);
                if (ready) // a little check badge
                    g.Fill("#ffffff").FillCircle(200, 56, 34)
                     .Stroke("#2fb24a").LineWidth(11).Cap("round").Join("round")
                     .Begin().MoveTo(184, 57).LineTo(196, 69).LineTo(217, 46).DoStroke();
            }
            g.Into(tex);
        }
    }
}
