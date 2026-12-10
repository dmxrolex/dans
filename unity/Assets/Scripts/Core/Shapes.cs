// Geometry for the procedural world, ported from the three.js version.
//
// Coordinates: all building code keeps three.js's right-handed numbers (x right, y up,
// +z towards the viewer at spawn) so layouts port 1:1. Conversion to Unity's
// left-handed space happens only at output: z is negated (which also turns three.js
// counter-clockwise front faces into Unity clockwise ones). For moving objects use Conv.P(...) and Conv.Rot(...).
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace Zuvo
{
    /// three.js space -> Unity space.
    public static class Conv
    {
        public static Vector3 P(float x, float y, float z) => new Vector3(x, y, -z);
        public static Vector3 P(Vector3 v) => new Vector3(v.x, v.y, -v.z);
        /// three.js Euler (XYZ order, radians) -> Unity rotation of the mirrored object.
        public static Quaternion Rot(float rx, float ry, float rz) =>
            Quaternion.AngleAxis(-rx * Mathf.Rad2Deg, Vector3.right) *
            Quaternion.AngleAxis(-ry * Mathf.Rad2Deg, Vector3.up) *
            Quaternion.AngleAxis(rz * Mathf.Rad2Deg, Vector3.forward);
        public static Quaternion Yaw(float ry) => Quaternion.AngleAxis(-ry * Mathf.Rad2Deg, Vector3.up);
    }

    /// A triangle soup (non-indexed): positions, normals, uvs. Shared, never modified.
    public class Geo
    {
        public readonly List<Vector3> P = new List<Vector3>();
        public readonly List<Vector3> N = new List<Vector3>();
        public readonly List<Vector2> U = new List<Vector2>();

        public void Tri(Vector3 a, Vector3 b, Vector3 c, Vector2 ua, Vector2 ub, Vector2 uc, Vector3? na = null, Vector3? nb = null, Vector3? nc = null)
        {
            Vector3 fn = Vector3.Cross(b - a, c - a).normalized; // counter-clockwise = front (three.js)
            P.Add(a); P.Add(b); P.Add(c);
            N.Add(na ?? fn); N.Add(nb ?? fn); N.Add(nc ?? fn);
            U.Add(ua); U.Add(ub); U.Add(uc);
        }
        /// A triangle turned to face away from the origin (convex shapes).
        public void TriOut(Vector3 a, Vector3 b, Vector3 c, Vector2 ua, Vector2 ub, Vector2 uc, Vector3? na = null, Vector3? nb = null, Vector3? nc = null)
        {
            if (Vector3.Dot(Vector3.Cross(b - a, c - a), a + b + c) < 0) Tri(a, c, b, ua, uc, ub, na, nc, nb);
            else Tri(a, b, c, ua, ub, uc, na, nb, nc);
        }
        public void Quad(Vector3 a, Vector3 b, Vector3 c, Vector3 d, Vector2 ua, Vector2 ub, Vector2 uc, Vector2 ud, Vector3? n = null)
        {
            Tri(a, b, c, ua, ub, uc, n, n, n);
            Tri(a, c, d, ua, uc, ud, n, n, n);
        }
        public Geo Map(System.Func<Vector3, Vector3> f, bool renormal = true)
        {
            var g = new Geo();
            for (int i = 0; i < P.Count; i += 3)
            {
                Vector3 a = f(P[i]), b = f(P[i + 1]), c = f(P[i + 2]);
                if (renormal) g.Tri(a, b, c, U[i], U[i + 1], U[i + 2]);
                else g.Tri(a, b, c, U[i], U[i + 1], U[i + 2], N[i], N[i + 1], N[i + 2]);
            }
            return g;
        }
    }

    public static class Shapes
    {
        const float TAU = Mathf.PI * 2;

        public static readonly Geo Box = MakeBox(1, 1, 1);
        public static readonly Geo Cyl = Cylinder(1, 1, 1, 8);
        public static readonly Geo Cyl6 = Cylinder(1, 1, 1, 6);
        public static readonly Geo Cone = Cylinder(0, 1, 1, 7);
        public static readonly Geo Cone4 = Cylinder(0, 1, 1, 4);
        public static readonly Geo Ball = Sphere(1, 10, 8);
        public static readonly Geo LowBall = Sphere(1, 7, 5);
        public static readonly Geo Ico = Icosphere(1, true);
        public static readonly Geo Ico0 = Icosphere(0, false);
        public static readonly Geo Dodec = Icosphere(0, false);
        public static readonly Geo Octa = Octahedron();
        public static readonly Geo Leaf = Sphere(1, 8, 4, 0, Mathf.PI / 2).Map(v => new Vector3(v.x, v.y * 0.25f, v.z), false);
        public static readonly Geo Blade = MakeBlade();
        public static readonly Geo Star = MakeStar();
        public static readonly Geo Petal = Sphere(1, 6, 4).Map(v => new Vector3(v.x * 0.35f, v.y * 0.08f, v.z + 1), false);

        public static Geo MakeBox(float w, float h, float d)
        {
            var g = new Geo();
            float x = w / 2, y = h / 2, z = d / 2;
            Vector2 a = new Vector2(0, 0), b = new Vector2(1, 0), c = new Vector2(1, 1), e = new Vector2(0, 1);
            g.Quad(new Vector3(-x, -y, z), new Vector3(x, -y, z), new Vector3(x, y, z), new Vector3(-x, y, z), a, b, c, e, Vector3.forward);
            g.Quad(new Vector3(x, -y, -z), new Vector3(-x, -y, -z), new Vector3(-x, y, -z), new Vector3(x, y, -z), a, b, c, e, Vector3.back);
            g.Quad(new Vector3(x, -y, z), new Vector3(x, -y, -z), new Vector3(x, y, -z), new Vector3(x, y, z), a, b, c, e, Vector3.right);
            g.Quad(new Vector3(-x, -y, -z), new Vector3(-x, -y, z), new Vector3(-x, y, z), new Vector3(-x, y, -z), a, b, c, e, Vector3.left);
            g.Quad(new Vector3(-x, y, z), new Vector3(x, y, z), new Vector3(x, y, -z), new Vector3(-x, y, -z), a, b, c, e, Vector3.up);
            g.Quad(new Vector3(-x, -y, -z), new Vector3(x, -y, -z), new Vector3(x, -y, z), new Vector3(-x, -y, z), a, b, c, e, Vector3.down);
            return g;
        }

        /// Like THREE.CylinderGeometry(rTop, rBottom, h, n) (rTop 0 = a cone): centred, along y.
        public static Geo Cylinder(float rTop, float rBot, float h, int n, bool caps = true, bool open = false, float thetaLen = TAU)
        {
            var g = new Geo();
            float y0 = -h / 2, y1 = h / 2, slope = (rBot - rTop) / h;
            for (int i = 0; i < n; i++)
            {
                float a0 = thetaLen * i / n, a1 = thetaLen * (i + 1) / n;
                Vector3 d0 = new Vector3(Mathf.Sin(a0), 0, Mathf.Cos(a0)), d1 = new Vector3(Mathf.Sin(a1), 0, Mathf.Cos(a1));
                Vector3 n0 = new Vector3(d0.x, slope, d0.z).normalized, n1 = new Vector3(d1.x, slope, d1.z).normalized;
                Vector3 b0 = d0 * rBot + Vector3.up * y0, b1 = d1 * rBot + Vector3.up * y0;
                Vector3 t0 = d0 * rTop + Vector3.up * y1, t1 = d1 * rTop + Vector3.up * y1;
                float u0 = (float)i / n, u1 = (float)(i + 1) / n;
                if (rTop > 0) g.Tri(t0, b0, t1, new Vector2(u0, 1), new Vector2(u0, 0), new Vector2(u1, 1), n0, n0, n1);
                g.Tri(b0, b1, t1, new Vector2(u0, 0), new Vector2(u1, 0), new Vector2(u1, 1), n0, n1, n1);
                if (rTop <= 0) { } // apex handled by the single triangle above
                if (caps && !open)
                {
                    if (rTop > 0) g.Tri(Vector3.up * y1, t0, t1, new Vector2(.5f, .5f), new Vector2(.5f + d0.x / 2, .5f + d0.z / 2), new Vector2(.5f + d1.x / 2, .5f + d1.z / 2), Vector3.up, Vector3.up, Vector3.up);
                    if (rBot > 0) g.Tri(Vector3.up * y0, b1, b0, new Vector2(.5f, .5f), new Vector2(.5f + d1.x / 2, .5f + d1.z / 2), new Vector2(.5f + d0.x / 2, .5f + d0.z / 2), Vector3.down, Vector3.down, Vector3.down);
                }
            }
            return g;
        }

        /// Like THREE.SphereGeometry(r, w, h, 0, 2PI, thetaStart, thetaLength), smooth normals.
        public static Geo Sphere(float r, int ws, int hs, float th0 = 0, float thLen = Mathf.PI)
        {
            var g = new Geo();
            Vector3 V(int x, int y)
            {
                float u = (float)x / ws, v = (float)y / hs;
                float ph = u * TAU, th = th0 + v * thLen;
                return new Vector3(-Mathf.Cos(ph) * Mathf.Sin(th), Mathf.Cos(th), Mathf.Sin(ph) * Mathf.Sin(th));
            }
            for (int y = 0; y < hs; y++)
                for (int x = 0; x < ws; x++)
                {
                    Vector3 a = V(x, y), b = V(x, y + 1), c = V(x + 1, y + 1), d = V(x + 1, y);
                    Vector2 ua = new Vector2((float)x / ws, 1 - (float)y / hs), ub = new Vector2((float)x / ws, 1 - (float)(y + 1) / hs),
                            uc = new Vector2((float)(x + 1) / ws, 1 - (float)(y + 1) / hs), ud = new Vector2((float)(x + 1) / ws, 1 - (float)y / hs);
                    if (y != 0 || th0 > 0) g.TriOut(a * r, b * r, d * r, ua, ub, ud, a, b, d);
                    if (y != hs - 1 || th0 + thLen < Mathf.PI - 0.001f) g.TriOut(b * r, c * r, d * r, ub, uc, ud, b, c, d);
                }
            return g;
        }

        static Geo Icosphere(int detail, bool smooth)
        {
            float t = (1 + Mathf.Sqrt(5)) / 2;
            var v = new List<Vector3> {
                new Vector3(-1, t, 0), new Vector3(1, t, 0), new Vector3(-1, -t, 0), new Vector3(1, -t, 0),
                new Vector3(0, -1, t), new Vector3(0, 1, t), new Vector3(0, -1, -t), new Vector3(0, 1, -t),
                new Vector3(t, 0, -1), new Vector3(t, 0, 1), new Vector3(-t, 0, -1), new Vector3(-t, 0, 1) };
            int[] f = { 0,11,5, 0,5,1, 0,1,7, 0,7,10, 0,10,11, 1,5,9, 5,11,4, 11,10,2, 10,7,6, 7,1,8,
                        3,9,4, 3,4,2, 3,2,6, 3,6,8, 3,8,9, 4,9,5, 2,4,11, 6,2,10, 8,6,7, 9,8,1 };
            var tris = new List<Vector3[]>();
            for (int i = 0; i < f.Length; i += 3) tris.Add(new[] { v[f[i]].normalized, v[f[i + 1]].normalized, v[f[i + 2]].normalized });
            for (int d = 0; d < detail; d++)
            {
                var next = new List<Vector3[]>();
                foreach (var tr in tris)
                {
                    Vector3 a = tr[0], b = tr[1], c = tr[2];
                    Vector3 ab = ((a + b) / 2).normalized, bc = ((b + c) / 2).normalized, ca = ((c + a) / 2).normalized;
                    next.Add(new[] { a, ab, ca }); next.Add(new[] { ab, b, bc }); next.Add(new[] { ca, bc, c }); next.Add(new[] { ab, bc, ca });
                }
                tris = next;
            }
            var g = new Geo();
            foreach (var tr in tris)
            {
                Vector2 uv = Vector2.zero;
                if (smooth) g.TriOut(tr[0], tr[1], tr[2], uv, uv, uv, tr[0], tr[1], tr[2]);
                else g.TriOut(tr[0], tr[1], tr[2], uv, uv, uv);
            }
            return g;
        }

        static Geo Octahedron()
        {
            var g = new Geo();
            Vector3[] a = { Vector3.right, Vector3.left, Vector3.up, Vector3.down, Vector3.forward, Vector3.back };
            int[] f = { 0, 2, 4, 0, 4, 3, 0, 3, 5, 0, 5, 2, 1, 2, 5, 1, 5, 3, 1, 3, 4, 1, 4, 2 };
            for (int i = 0; i < f.Length; i += 3) g.TriOut(a[f[i]], a[f[i + 1]], a[f[i + 2]], Vector2.zero, Vector2.zero, Vector2.zero);
            return g;
        }

        static Geo MakeBlade()
        {
            var g = new Geo();
            Vector3 n = new Vector3(0, 0.3f, 1);
            g.Tri(new Vector3(-0.5f, 0, 0), new Vector3(0.5f, 0, 0), new Vector3(0, 1, 0), Vector2.zero, Vector2.right, new Vector2(0.5f, 1), n, n, n);
            return g;
        }

        static Geo MakeStar()
        {
            var g = new Geo();
            var pts = new Vector2[10];
            for (int i = 0; i < 10; i++)
            {
                float a = i / 10f * TAU + Mathf.PI / 2, r = i % 2 == 1 ? 0.5f : 1.1f;
                pts[i] = new Vector2(Mathf.Cos(a) * r, Mathf.Sin(a) * r);
            }
            float z = 0.4f;
            Vector2 uv = Vector2.zero;
            for (int i = 0; i < 10; i++)
            {
                Vector2 p = pts[i], q = pts[(i + 1) % 10];
                g.TriOut(new Vector3(0, 0, z), new Vector3(p.x, p.y, z * 0.6f), new Vector3(q.x, q.y, z * 0.6f), uv, uv, uv);
                g.TriOut(new Vector3(0, 0, -z), new Vector3(q.x, q.y, -z * 0.6f), new Vector3(p.x, p.y, -z * 0.6f), uv, uv, uv);
                { Vector3 s0 = new Vector3(p.x, p.y, -z * 0.6f), s1 = new Vector3(q.x, q.y, -z * 0.6f), s2 = new Vector3(q.x, q.y, z * 0.6f), s3 = new Vector3(p.x, p.y, z * 0.6f); g.TriOut(s0, s1, s2, uv, uv, uv); g.TriOut(s0, s2, s3, uv, uv, uv); }
            }
            return g;
        }

        /// THREE.PlaneGeometry(w, h): in the xy plane, facing +z.
        public static Geo Plane(float w, float h, float u = 1, float v = 1)
        {
            var g = new Geo();
            g.Quad(new Vector3(-w / 2, -h / 2, 0), new Vector3(w / 2, -h / 2, 0), new Vector3(w / 2, h / 2, 0), new Vector3(-w / 2, h / 2, 0),
                   new Vector2(0, 0), new Vector2(u, 0), new Vector2(u, v), new Vector2(0, v), Vector3.forward);
            return g;
        }

        /// THREE.CircleGeometry / RingGeometry in the xy plane (inner 0 = disc).
        public static Geo Ring(float inner, float outer, int n)
        {
            var g = new Geo();
            for (int i = 0; i < n; i++)
            {
                float a0 = TAU * i / n, a1 = TAU * (i + 1) / n;
                Vector3 o0 = new Vector3(Mathf.Cos(a0), Mathf.Sin(a0)) * outer, o1 = new Vector3(Mathf.Cos(a1), Mathf.Sin(a1)) * outer;
                Vector2 uo0 = new Vector2(0.5f + o0.x / (2 * outer), 0.5f + o0.y / (2 * outer)), uo1 = new Vector2(0.5f + o1.x / (2 * outer), 0.5f + o1.y / (2 * outer));
                if (inner <= 0) { g.Tri(Vector3.zero, o0, o1, new Vector2(.5f, .5f), uo0, uo1, Vector3.forward, Vector3.forward, Vector3.forward); continue; }
                Vector3 i0 = new Vector3(Mathf.Cos(a0), Mathf.Sin(a0)) * inner, i1 = new Vector3(Mathf.Cos(a1), Mathf.Sin(a1)) * inner;
                Vector2 ui0 = new Vector2(0.5f + i0.x / (2 * outer), 0.5f + i0.y / (2 * outer)), ui1 = new Vector2(0.5f + i1.x / (2 * outer), 0.5f + i1.y / (2 * outer));
                g.Quad(i0, o0, o1, i1, ui0, uo0, uo1, ui1, Vector3.forward);
            }
            return g;
        }

        /// A flat triangle-fan shape in the xy plane (e.g. a barn gable).
        public static Geo Polygon(params Vector2[] pts)
        {
            var g = new Geo();
            for (int i = 1; i < pts.Length - 1; i++)
                g.Tri(pts[0], pts[i], pts[i + 1], pts[0], pts[i], pts[i + 1], Vector3.forward, Vector3.forward, Vector3.forward);
            return g;
        }

        /// A rounded box (bevelled edges) like venue.js roundedBox.
        public static Geo RoundedBox(float w, float h, float d, float r) => MakeBox(w, h, d);

        public static Matrix4x4 RotXYZ(float rx, float ry, float rz)
        {
            float cx = Mathf.Cos(rx), sx = Mathf.Sin(rx), cy = Mathf.Cos(ry), sy = Mathf.Sin(ry), cz = Mathf.Cos(rz), sz = Mathf.Sin(rz);
            var X = Matrix4x4.identity; X.m11 = cx; X.m12 = -sx; X.m21 = sx; X.m22 = cx;
            var Y = Matrix4x4.identity; Y.m00 = cy; Y.m02 = sy; Y.m20 = -sy; Y.m22 = cy;
            var Z = Matrix4x4.identity; Z.m00 = cz; Z.m01 = -sz; Z.m10 = sz; Z.m11 = cz;
            return X * Y * Z;
        }

        /// three.js Matrix4.compose(position, Euler XYZ, scale).
        public static Matrix4x4 Compose(float x, float y, float z, float rx, float ry, float rz, float sx, float sy, float sz)
        {
            var S = Matrix4x4.Scale(new Vector3(sx, sy, sz));
            var T = Matrix4x4.Translate(new Vector3(x, y, z));
            return T * RotXYZ(rx, ry, rz) * S;
        }
    }

    /// Merges many transformed, coloured copies of shapes into one mesh
    /// (the Build class of farmworld.js).
    public class MeshBuild
    {
        readonly List<Vector3> p = new List<Vector3>();
        readonly List<Vector3> n = new List<Vector3>();
        readonly List<Vector2> u = new List<Vector2>();
        readonly List<Color> c = new List<Color>();
        public Matrix4x4 Base = Matrix4x4.identity;
        public bool Empty => p.Count == 0;
        public System.Random Rng = new System.Random(7);

        public MeshBuild At(float x = 0, float y = 0, float z = 0, float ry = 0, float s = 1)
        { Base = Shapes.Compose(x, y, z, 0, ry, 0, s, s, s); return this; }

        public MeshBuild Add(Geo g, string col, float x = 0, float y = 0, float z = 0, float rx = 0, float ry = 0, float rz = 0,
                             float sx = 1, float sy = float.NaN, float sz = float.NaN, float jit = 0.06f)
            => Add(g, Col.Hex(col), x, y, z, rx, ry, rz, sx, sy, sz, jit);

        public MeshBuild Add(Geo g, Color col, float x = 0, float y = 0, float z = 0, float rx = 0, float ry = 0, float rz = 0,
                             float sx = 1, float sy = float.NaN, float sz = float.NaN, float jit = 0.06f)
        {
            if (float.IsNaN(sy)) sy = sx;
            if (float.IsNaN(sz)) sz = sx;
            return Add(g, col, Shapes.Compose(x, y, z, rx, ry, rz, sx, sy, sz), jit);
        }

        public int Count => p.Count;

        /// Adds a shape with any transform (three.js coordinates), after Base.
        public MeshBuild Add(Geo g, Color col, Matrix4x4 local, float jit = 0)
        {
            Matrix4x4 M = Base * local;
            Matrix4x4 NM = M.inverse.transpose;
            if (jit > 0) col = Col.Lighten(col, ((float)Rng.NextDouble() - 0.5f) * jit);
            Color lin = col.linear;
            for (int i = 0; i < g.P.Count; i++)
            {
                p.Add(M.MultiplyPoint3x4(g.P[i]));
                n.Add(NM.MultiplyVector(g.N[i]).normalized);
                u.Add(g.U[i]);
                c.Add(lin);
            }
            return this;
        }

        /// Copies another builder's triangles in (already transformed).
        public MeshBuild Append(MeshBuild o)
        {
            p.AddRange(o.p); n.AddRange(o.n); u.AddRange(o.u); c.AddRange(o.c);
            return this;
        }

        /// The Unity mesh (z mirrored).
        public Mesh ToMesh(string name = "build")
        {
            var m = new Mesh { name = name };
            int count = p.Count;
            if (count > 65000) m.indexFormat = IndexFormat.UInt32;
            var vp = new Vector3[count];
            var vn = new Vector3[count];
            for (int i = 0; i < count; i++)
            {
                vp[i] = new Vector3(p[i].x, p[i].y, -p[i].z);
                vn[i] = new Vector3(n[i].x, n[i].y, -n[i].z);
            }
            var idx = new int[count];
            for (int i = 0; i < count; i++) idx[i] = i; // mirroring z already turns three.js CCW into Unity CW
            m.vertices = vp;
            m.normals = vn;
            m.uv = u.ToArray();
            m.colors = c.ToArray();
            m.triangles = idx;
            m.RecalculateBounds();
            return m;
        }

        public static Mesh Single(Geo g, string col = "#ffffff", float sx = 1, float sy = float.NaN, float sz = float.NaN)
            => new MeshBuild().Add(g, col, 0, 0, 0, 0, 0, 0, sx, sy, sz, 0).ToMesh();
    }

    public static class Col
    {
        static readonly Dictionary<string, Color> cache = new Dictionary<string, Color>();
        public static Color Hex(string s)
        {
            if (cache.TryGetValue(s, out Color c)) return c;
            if (!ColorUtility.TryParseHtmlString(s, out c)) c = Color.magenta;
            cache[s] = c;
            return c;
        }
        /// Like THREE.Color.setHSL with h in degrees (wraps), s and l 0..1. sRGB.
        public static Color Hsl(float h, float s, float l)
        {
            h = ((h % 360) + 360) % 360 / 360f;
            if (s <= 0) return new Color(l, l, l);
            float q = l < 0.5f ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
            return new Color(Hue(p, q, h + 1 / 3f), Hue(p, q, h), Hue(p, q, h - 1 / 3f));
        }
        static float Hue(float p, float q, float t)
        {
            if (t < 0) t += 1; if (t > 1) t -= 1;
            if (t < 1 / 6f) return p + (q - p) * 6 * t;
            if (t < 0.5f) return q;
            if (t < 2 / 3f) return p + (q - p) * (2 / 3f - t) * 6;
            return p;
        }
        /// Like THREE.Color.offsetHSL(0, 0, d).
        public static Color Lighten(Color c, float d)
        {
            Color.RGBToHSV(c, out float h, out float s, out float v);
            float l = v * (1 - s / 2);
            float sl = l == 0 || l == 1 ? 0 : (v - l) / Mathf.Min(l, 1 - l);
            l = Mathf.Clamp01(l + d);
            float nv = l + sl * Mathf.Min(l, 1 - l);
            float ns = nv == 0 ? 0 : 2 * (1 - l / nv);
            Color o = Color.HSVToRGB(h, ns, nv);
            o.a = c.a;
            return o;
        }
    }
}
