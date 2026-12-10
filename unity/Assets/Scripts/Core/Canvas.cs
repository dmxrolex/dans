// A recorder for HTML 2D-canvas drawing. The commands run in the browser (ZV_Canvas in
// ZuvoBridge.jslib), so textures get real canvas text, emoji, gradients and shadows,
// drawn exactly like the old three.js version drew them. In the editor you get a flat
// placeholder colour (the first fill).
using System;
using System.Globalization;
using System.Runtime.InteropServices;
using System.Text;
using UnityEngine;

namespace Zuvo
{
    public class Canvas
    {
#if UNITY_WEBGL && !UNITY_EDITOR
        [DllImport("__Internal")] static extern int ZV_Canvas(string json, int w, int h, IntPtr buf);
#endif
        public readonly int W, H;
        readonly StringBuilder sb = new StringBuilder("[");
        bool first = true;
        Color32 placeholder = new Color32(0, 0, 0, 0);
        bool havePlaceholder;

        public Canvas(int w, int h) { W = w; H = h; }

        // ---- raw command writer
        Canvas Cmd(string name, params object[] args)
        {
            if (!first) sb.Append(',');
            first = false;
            sb.Append("[\"").Append(name).Append('"');
            foreach (object a in args)
            {
                sb.Append(',');
                switch (a)
                {
                    case string s: sb.Append(Json.Write(s)); break;
                    case float f: sb.Append(f.ToString("0.###", CultureInfo.InvariantCulture)); break;
                    case double d: sb.Append(d.ToString("0.###", CultureInfo.InvariantCulture)); break;
                    case int i: sb.Append(i); break;
                    case RawJson r: sb.Append(r.Text); break;
                    default: sb.Append(Json.Write(a)); break;
                }
            }
            sb.Append(']');
            return this;
        }
        struct RawJson { public string Text; }

        // ---- styles
        public Canvas Fill(string css) { Placeholder(css); return Cmd("fillStyle", css); }
        public Canvas Stroke(string css) => Cmd("strokeStyle", css);
        /// fillStyle = radial gradient; stops: offset, colour, offset, colour...
        public Canvas FillRadial(float x0, float y0, float r0, float x1, float y1, float r1, params object[] stops)
            => Cmd("fillStyle", new RawJson { Text = "[\"r\"," + N(x0) + "," + N(y0) + "," + N(r0) + "," + N(x1) + "," + N(y1) + "," + N(r1) + "," + Json.Write(stops) + "]" });
        public Canvas FillLinear(float x0, float y0, float x1, float y1, params object[] stops)
        {
            if (stops.Length > 1 && stops[1] is string s) Placeholder(s);
            return Cmd("fillStyle", new RawJson { Text = "[\"l\"," + N(x0) + "," + N(y0) + "," + N(x1) + "," + N(y1) + "," + Json.Write(stops) + "]" });
        }
        public Canvas StrokeLinear(float x0, float y0, float x1, float y1, params object[] stops)
            => Cmd("strokeStyle", new RawJson { Text = "[\"l\"," + N(x0) + "," + N(y0) + "," + N(x1) + "," + N(y1) + "," + Json.Write(stops) + "]" });
        public Canvas LineWidth(float w) => Cmd("lineWidth", w);
        public Canvas Font(string css) => Cmd("font", css);
        public Canvas Align(string a) => Cmd("textAlign", a);
        public Canvas Baseline(string b) => Cmd("textBaseline", b);
        public Canvas Shadow(string col, float blur, float dx = 0, float dy = 0) => Cmd("shadowColor", col).Cmd("shadowBlur", blur).Cmd("shadowOffsetX", dx).Cmd("shadowOffsetY", dy);
        public Canvas NoShadow() => Cmd("shadowColor", "rgba(0,0,0,0)").Cmd("shadowBlur", 0).Cmd("shadowOffsetX", 0).Cmd("shadowOffsetY", 0);
        public Canvas Alpha(float a) => Cmd("globalAlpha", a);
        public Canvas Cap(string c) => Cmd("lineCap", c);
        public Canvas Join(string j) => Cmd("lineJoin", j);
        public Canvas Dash(params float[] d) => Cmd("setLineDash", new RawJson { Text = Json.Write(d) });

        // ---- shapes
        public Canvas Clear() => Cmd("clearRect", 0, 0, W, H);
        public Canvas Rect(float x, float y, float w, float h) => Cmd("fillRect", x, y, w, h);
        public Canvas StrokeRect(float x, float y, float w, float h) => Cmd("strokeRect", x, y, w, h);
        public Canvas Begin() => Cmd("beginPath");
        public Canvas Close() => Cmd("closePath");
        public Canvas MoveTo(float x, float y) => Cmd("moveTo", x, y);
        public Canvas LineTo(float x, float y) => Cmd("lineTo", x, y);
        public Canvas Bezier(float a, float b, float c, float d, float e, float f) => Cmd("bezierCurveTo", a, b, c, d, e, f);
        public Canvas Arc(float x, float y, float r, float a0, float a1) => Cmd("arc", x, y, r, a0, a1);
        public Canvas Ellipse(float x, float y, float rx, float ry, float rot = 0) => Cmd("ellipse", x, y, rx, ry, rot, 0, Mathf.PI * 2);
        public Canvas Circle(float x, float y, float r) => Cmd("circle", x, y, r);
        public Canvas RRect(float x, float y, float w, float h, float r) => Cmd("rrect", x, y, w, h, r);
        /// Measures text with the current font; RRectFit then sizes a rounded rect to it.
        public Canvas Measure(string t) => Cmd("measure", t);
        public Canvas RRectFit(float cx, float y, float pad, float maxW, float h, float r) => Cmd("rrectFit", cx, y, pad, maxW, h, r);
        /// Draws an image preloaded by the page (window.__zvImgs, e.g. "coin").
        public Canvas Img(string name, float x, float y, float w, float h) => Cmd("img", name, x, y, w, h);
        /// An image + left-aligned text, centred together on (cx, cy).
        public Canvas IconText(string name, string t, float cx, float cy, float size, float gap = 8) => Cmd("iconText", name, t, cx, cy, size, gap);
        public Canvas DoFill() => Cmd("fill");
        public Canvas DoStroke() => Cmd("stroke");
        public Canvas Text(string t, float x, float y) => Cmd("fillText", t, x, y);
        public Canvas StrokeText(string t, float x, float y) => Cmd("strokeText", t, x, y);
        public Canvas Save() => Cmd("save");
        public Canvas Restore() => Cmd("restore");
        public Canvas Translate(float x, float y) => Cmd("translate", x, y);
        public Canvas Rotate(float a) => Cmd("rotate", a);

        // handy combos
        public Canvas FillCircle(float x, float y, float r) => Circle(x, y, r).DoFill();
        public Canvas FillRRect(float x, float y, float w, float h, float r) => RRect(x, y, w, h, r).DoFill();
        public Canvas StrokeRRect(float x, float y, float w, float h, float r) => RRect(x, y, w, h, r).DoStroke();

        static string N(float f) => f.ToString("0.###", CultureInfo.InvariantCulture);

        void Placeholder(string css)
        {
            if (havePlaceholder || css == null || !css.StartsWith("#")) return;
            havePlaceholder = ColorUtility.TryParseHtmlString(css, out Color c);
            if (havePlaceholder) placeholder = c;
        }

        /// Runs the drawing and returns the pixels (bottom row first).
        public byte[] Pixels()
        {
            var buf = new byte[W * H * 4];
#if UNITY_WEBGL && !UNITY_EDITOR
            string json = sb.ToString() + "]";
            var h = GCHandle.Alloc(buf, GCHandleType.Pinned);
            try { ZV_Canvas(json, W, H, h.AddrOfPinnedObject()); }
            finally { h.Free(); }
#else
            for (int i = 0; i < buf.Length; i += 4)
            { buf[i] = placeholder.r; buf[i + 1] = placeholder.g; buf[i + 2] = placeholder.b; buf[i + 3] = placeholder.a; }
#endif
            return buf;
        }

        public Texture2D ToTexture(bool repeat = false, bool mips = true)
        {
            var t = new Texture2D(W, H, TextureFormat.RGBA32, mips, false) { wrapMode = repeat ? TextureWrapMode.Repeat : TextureWrapMode.Clamp, filterMode = FilterMode.Bilinear, anisoLevel = 4 };
            t.SetPixelData(Pixels(), 0); // level 0 only; Apply builds the smaller mip levels
            t.Apply(mips, false);
            return t;
        }

        /// Redraws into an existing texture of the same size.
        public void Into(Texture2D t)
        {
            t.SetPixelData(Pixels(), 0);
            t.Apply(t.mipmapCount > 1, false);
        }
    }
}
