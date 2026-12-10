// Small building blocks for the club: recolourable merged meshes (one draw call for
// hundreds of LEDs), extra shapes (torus, tapered frond), three.js-style rotation
// matrices and a few canvas textures shared by the club files.
using System.Collections.Generic;
using UnityEngine;

namespace Zuvo.Club
{
    /// Many small shapes in one mesh whose colours change every frame (LEDs, tiles, EQ blocks).
    public class Parts
    {
        public readonly MeshBuild B = new MeshBuild();
        readonly List<Vector2Int> ranges = new List<Vector2Int>();
        Color[] cols;
        public Mesh Mesh;
        bool dirty;

        public int Count => ranges.Count;
        public int Add(Geo g, Matrix4x4 m)
        {
            int s = B.Count;
            B.Add(g, Color.white, m);
            ranges.Add(new Vector2Int(s, B.Count - s));
            return ranges.Count - 1;
        }
        public int Add(Geo g, float x, float y, float z, float sx, float sy, float sz, float rx = 0, float ry = 0, float rz = 0)
            => Add(g, Shapes.Compose(x, y, z, rx, ry, rz, sx, sy, sz));

        public Mesh Build(string name)
        {
            Mesh = B.ToMesh(name);
            Mesh.MarkDynamic();
            cols = Mesh.colors;
            return Mesh;
        }
        /// sRGB colour (values above 1 are allowed and clamp on the GPU).
        public void Set(int i, Color c)
        {
            Color l = new Color(Lin(c.r), Lin(c.g), Lin(c.b), c.a);
            var r = ranges[i];
            for (int k = r.x, e = r.x + r.y; k < e; k++) cols[k] = l;
            dirty = true;
        }
        static float Lin(float v) => v <= 0 ? 0 : v <= 1 ? Mathf.GammaToLinearSpace(v) : v * v;
        public void Apply() { if (dirty) { Mesh.colors = cols; dirty = false; } }
    }

    public static class Kit
    {
        public const float TAU = Mathf.PI * 2, PI = Mathf.PI;

        // three.js rotation matrices (right-handed, radians)
        public static Matrix4x4 RX(float a) { float c = Mathf.Cos(a), s = Mathf.Sin(a); var m = Matrix4x4.identity; m.m11 = c; m.m12 = -s; m.m21 = s; m.m22 = c; return m; }
        public static Matrix4x4 RY(float a) { float c = Mathf.Cos(a), s = Mathf.Sin(a); var m = Matrix4x4.identity; m.m00 = c; m.m02 = s; m.m20 = -s; m.m22 = c; return m; }
        public static Matrix4x4 RZ(float a) { float c = Mathf.Cos(a), s = Mathf.Sin(a); var m = Matrix4x4.identity; m.m00 = c; m.m01 = -s; m.m10 = s; m.m11 = c; return m; }
        public static Matrix4x4 T(float x, float y, float z) => Matrix4x4.Translate(new Vector3(x, y, z));
        public static Matrix4x4 T(Vector3 p) => Matrix4x4.Translate(p);
        public static Matrix4x4 S(float x, float y, float z) => Matrix4x4.Scale(new Vector3(x, y, z));

        /// A cylinder of radius r from a to b (three.js coordinates).
        public static Matrix4x4 Between(Vector3 a, Vector3 b, float r)
        {
            Vector3 d = b - a;
            return Matrix4x4.TRS((a + b) * 0.5f, Quaternion.FromToRotation(Vector3.up, d.normalized), new Vector3(r, d.magnitude, r));
        }

        static void TriN(Geo g, Vector3 a, Vector3 b, Vector3 c, Vector3 na, Vector3 nb, Vector3 nc, Vector2 ua, Vector2 ub, Vector2 uc)
        {
            if (Vector3.Dot(Vector3.Cross(b - a, c - a), na + nb + nc) < 0) g.Tri(a, c, b, ua, uc, ub, na, nc, nb);
            else g.Tri(a, b, c, ua, ub, uc, na, nb, nc);
        }

        /// THREE.TorusGeometry: ring of radius R in the xy plane, tube radius r.
        public static Geo Torus(float R, float r, int tube, int seg, float arc = TAU)
        {
            var g = new Geo();
            Vector3 P(float u, float v) => new Vector3((R + r * Mathf.Cos(v)) * Mathf.Cos(u), (R + r * Mathf.Cos(v)) * Mathf.Sin(u), r * Mathf.Sin(v));
            Vector3 N(float u, float v) => new Vector3(Mathf.Cos(v) * Mathf.Cos(u), Mathf.Cos(v) * Mathf.Sin(u), Mathf.Sin(v));
            for (int i = 0; i < seg; i++)
                for (int j = 0; j < tube; j++)
                {
                    float u0 = arc * i / seg, u1 = arc * (i + 1) / seg, v0 = TAU * j / tube, v1 = TAU * (j + 1) / tube;
                    Vector2 uv = Vector2.zero;
                    TriN(g, P(u0, v0), P(u1, v0), P(u1, v1), N(u0, v0), N(u1, v0), N(u1, v1), uv, uv, uv);
                    TriN(g, P(u0, v0), P(u1, v1), P(u0, v1), N(u0, v0), N(u1, v1), N(u0, v1), uv, uv, uv);
                }
            return g;
        }

        /// A palm frond (island.js): a tapered blade 3.6 long that droops towards -z.
        public static readonly Geo Frond = MakeFrond();
        static Geo MakeFrond()
        {
            var g = new Geo();
            const int rows = 6;
            for (int i = 0; i < rows; i++)
            {
                Vector3 A(int k, float side)
                {
                    float y = -0.1f + 3.6f * k / rows, t = y / 3.4f;
                    return new Vector3(side * 0.75f * (1 - t * 0.85f), y, -t * t * 1.6f);
                }
                Vector2 uv = Vector2.zero;
                g.Quad(A(i, -1), A(i, 1), A(i + 1, 1), A(i + 1, -1), uv, uv, uv, uv);
            }
            return g;
        }

        /// A disc pushed out to the island's wobbly shoreline, laid flat (y = 0), sized rx by rz.
        public static float Shore(float a) => 1 + 0.05f * Mathf.Sin(3 * a + 0.7f) + 0.035f * Mathf.Sin(5 * a + 2.1f) + 0.018f * Mathf.Sin(9 * a + 0.3f);
        public static Geo ShoreDisc(float inner, float outer, float rx, float rz, float amp = 1, int n = 160)
            => Shapes.Ring(inner, outer, n).Map(v =>
            {
                float k = 1 + (Shore(Mathf.Atan2(v.y, v.x)) - 1) * amp;
                return new Vector3(v.x * k * rx, 0, -v.y * k * rz);
            });

        // ---- textures
        public static Texture2D Radial(string inner, int size = 128) =>
            new Canvas(size, size).FillRadial(size / 2f, size / 2f, 0, size / 2f, size / 2f, size / 2f, 0, inner, 1, "rgba(255,255,255,0)").Rect(0, 0, size, size).ToTexture();

        public static Texture2D Flame() =>
            new Canvas(64, 128).FillRadial(32, 83, 2, 32, 77, 32, 0, "#fff6c8", 0.35, "#ffb02e", 0.7, "rgba(255,80,20,0.6)", 1, "rgba(255,60,10,0)")
                .Ellipse(32, 77, 32, 51).DoFill().ToTexture(false, false);

        /// Noise specks like venue.js noise(): n tiny white dots of random alpha.
        public static Canvas Noise(Canvas c, int n, float alpha)
        {
            for (int i = 0; i < n; i++)
                c.Fill("rgba(255,255,255," + (Random.value * alpha).ToString("0.###", System.Globalization.CultureInfo.InvariantCulture) + ")")
                 .Rect(Random.value * c.W, Random.value * c.H, 1 + Random.value * 2, 1 + Random.value * 2);
            return c;
        }

        public static string Css(Color c) => "rgb(" + Mathf.RoundToInt(Mathf.Clamp01(c.r) * 255) + "," + Mathf.RoundToInt(Mathf.Clamp01(c.g) * 255) + "," + Mathf.RoundToInt(Mathf.Clamp01(c.b) * 255) + ")";
        public static string Hsl(float h, float s, float l) => Css(Col.Hsl(h, s, l));
    }

    /// Keeps an object's renderer colour in a property block (rays, beams, lasers: no extra materials).
    public static class Tint
    {
        static readonly MaterialPropertyBlock mpb = new MaterialPropertyBlock();
        static readonly int ColorId = Shader.PropertyToID("_Color"), OpacityId = Shader.PropertyToID("_Opacity");
        public static void Set(Renderer r, Color c)
        {
            r.GetPropertyBlock(mpb); mpb.SetColor(ColorId, c); r.SetPropertyBlock(mpb);
        }
        public static void Set(Renderer r, Color c, float opacity)
        {
            r.GetPropertyBlock(mpb); mpb.SetColor(ColorId, c); mpb.SetFloat(OpacityId, opacity); r.SetPropertyBlock(mpb);
        }
    }
}
