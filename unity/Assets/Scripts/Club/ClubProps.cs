// The areas round the dance floor (port of web/js/props.js): Planets plaza with a hologram,
// snacks + arcade against the DJ wall, the lounge (rugs, sofas, lamps, plants), the snow
// field (drifts, forts, snowmen, pines), the café, high tables by the bar, the Snakes &
// Ladders table and the Rooms portal. Furniture is merged into two meshes; only the
// glowing, spinning bits are kept for the show. Their activities come in a later phase,
// so the signs carry just the name for now.
using System.Collections.Generic;
using UnityEngine;
using G = Zuvo.Shapes;
using static Zuvo.Club.Kit;

namespace Zuvo.Club
{
    public partial class ClubWorld
    {
        MeshBuild PB, PG;                 // lit furniture, unlit static glow pieces
        readonly List<(Material m, float w, Transform t)> signs = new List<(Material, float, Transform)>();
        readonly List<Transform> holoRings = new List<Transform>();
        Material rimMat, holoBeam, portalMat, snowGlow;
        readonly List<(Material scr, Material mq, float hue)> arcades = new List<(Material, Material, float)>();
        readonly List<Material> vends = new List<Material>();
        Transform portal;
        ParticleSystem snowfall;
        Texture2D poolTex;

        void PBox(Matrix4x4 m, string col, float w, float h, float d) => PB.Add(G.Box, Col.Hex(col), m * S(w, h, d));
        void PCyl(Matrix4x4 m, string col, float rt, float rb, float h, int n = 12) => PB.Add(G.Cylinder(rt, rb, h, n), Col.Hex(col), m);
        void SolidC(float x, float z, float r) => Circles.Add(new Vector3(x, z, r));
        void SolidRot(float cx, float cz, float w, float d, float ry)
        {
            bool q = Mathf.RoundToInt(ry / (PI / 2)) % 2 != 0;
            float hw = (q ? d : w) / 2, hd = (q ? w : d) / 2;
            SolidB(cx - hw, cz - hd, cx + hw, cz + hd);
        }

        void Sign(string text, string color, float x, float y, float z, float w)
        {
            var tex = new Canvas(512, 160).Align("center").Baseline("middle").Shadow(color, 28).Fill("#fff")
                .Font("700 100px \"Lilita One\", Rubik, sans-serif").Text(text, 256, 80).Shadow(color, 18).Fill(color).Text(text, 256, 80).ToTexture(false);
            var m = Mat.Unlit("#ffffff", tex, additive: true, fog: false, opacity: 0.85f);
            var t = Put(G.Plane(w, w * 160 / 512f), m, x, y, z, name: "sign").transform;
            signs.Add((m, w, t));
        }

        void Pool(float x, float z, float r, string col, float op)
        {
            if (!poolTex) poolTex = Radial("rgba(255,255,255,1)");
            Put(G.Plane(r * 2, r * 2), Mat.Unlit(col, poolTex, additive: true, fog: false, opacity: op), x, 0.02f, z, -PI / 2, name: "pool");
        }

        void Rug(float x, float z, float w, float d, string a, string b)
        {
            var c = new Canvas(256, 256).Fill(a).Rect(0, 0, 256, 256).Stroke(b).LineWidth(10).StrokeRect(14, 14, 228, 228).LineWidth(3).StrokeRect(30, 30, 196, 196).Alpha(0.35f);
            for (int i = 0; i < 6; i++) c.Begin().Arc(128, 128, 18 + i * 16, 0, TAU).DoStroke();
            Put(G.Plane(w, d), Mat.Fade("#ffffff", c.ToTexture(false), -2), x, 0.015f, z, -PI / 2, name: "rug");
        }

        void Sofa(float cx, float cz, float ry, string col, float L = 2.4f)
        {
            var b = T(cx, 0, cz) * RY(ry);
            PBox(b * T(0, 0.21f, 0), col, L, 0.42f, 0.95f);
            PBox(b * T(0, 0.6f, -0.36f), col, L, 0.78f, 0.26f);
            foreach (int s in new[] { -1, 1 }) PBox(b * T(s * (L / 2 - 0.12f), 0.31f, 0), col, 0.24f, 0.62f, 0.95f);
            foreach (int s in new[] { -1, 1 }) PBox(b * T(s * (L / 4 - 0.02f), 0.48f, 0.06f), col, L / 2 - 0.3f, 0.14f, 0.62f);
            PBox(b * T(-L / 2 + 0.55f, 0.68f, -0.2f), "#ffd27a", 0.42f, 0.36f, 0.14f);
            SolidRot(cx, cz, L, 0.95f, ry);
        }
        void CoffeeTable(float x, float z, float w = 1.5f, float d = 0.8f)
        {
            PBox(T(x, 0.15f, z), "#14161d", w - 0.2f, 0.3f, d - 0.2f);
            PBox(T(x, 0.34f, z), "#3a2a20", w, 0.08f, d);
            PG.Add(G.Box, Col.Hex("#8f7cff"), T(x, 0.08f, z + d / 2 - 0.09f) * S(w - 0.24f, 0.03f, 0.03f));
            PCyl(T(x + 0.3f, 0.44f, z), "#eef0f5", 0.06f, 0.05f, 0.12f, 10);
            PCyl(T(x - 0.25f, 0.44f, z + 0.1f), "#eef0f5", 0.06f, 0.05f, 0.12f, 10);
            SolidB(x - w / 2, z - d / 2, x + w / 2, z + d / 2);
        }
        void Lamp(float x, float z)
        {
            PCyl(T(x, 0.025f, z), "#14161d", 0.22f, 0.26f, 0.05f, 16);
            PCyl(T(x, 0.88f, z), "#b9c2d4", 0.025f, 0.025f, 1.7f, 6);
            PG.Add(G.Cylinder(0.22f, 0.32f, 0.4f, 16), Col.Hex("#ffd59a"), T(x, 1.85f, z));
            SolidC(x, z, 0.26f);
        }
        void Plant(float x, float z, float s = 1)
        {
            PCyl(T(x, 0.275f * s, z), "#c9b7a4", 0.32f * s, 0.24f * s, 0.55f * s);
            PB.Add(G.Ico0, Col.Hex("#2fa35a"), T(x, 0.95f * s, z) * S(0.5f * s, 0.5f * s, 0.5f * s));
            PB.Add(G.Ico0, Col.Hex("#1f7f45"), T(x + 0.22f * s, 1.3f * s, z - 0.1f * s) * S(0.36f * s, 0.36f * s, 0.36f * s));
            PB.Add(G.Ico0, Col.Hex("#2fa35a"), T(x - 0.2f * s, 1.36f * s, z + 0.12f * s) * S(0.3f * s, 0.3f * s, 0.3f * s));
            SolidC(x, z, 0.36f * s);
        }
        void Chair(float cx, float cz, float ry)
        {
            var b = T(cx, 0, cz) * RY(ry);
            PBox(b * T(0, 0.46f, 0), "#7a5236", 0.46f, 0.06f, 0.46f);
            PBox(b * T(0, 0.72f, -0.2f), "#7a5236", 0.46f, 0.46f, 0.06f);
            foreach (float sx in new[] { -0.19f, 0.19f }) foreach (float sz in new[] { -0.19f, 0.19f }) PCyl(b * T(sx, 0.22f, sz), "#14161d", 0.022f, 0.022f, 0.44f, 5);
            SolidC(cx, cz, 0.28f);
        }
        void RoundTable(float x, float z, float r = 0.5f, float h = 0.75f)
        {
            PCyl(T(x, h, z), "#eef0f5", r, r, 0.05f, 20);
            PCyl(T(x, h / 2, z), "#14161d", 0.04f, 0.04f, h, 6);
            PCyl(T(x, 0.02f, z), "#14161d", 0.26f, 0.3f, 0.04f, 14);
            SolidC(x, z, r * 0.92f);
        }
        void Stool(float x, float z)
        {
            PCyl(T(x, 0.82f, z), "#e0577f", 0.22f, 0.22f, 0.08f, 14);
            PCyl(T(x, 0.4f, z), "#b9c2d4", 0.035f, 0.035f, 0.8f, 6);
            PCyl(T(x, 0.015f, z), "#b9c2d4", 0.2f, 0.2f, 0.03f, 12);
            SolidC(x, z, 0.24f);
        }
        void Bench(float cx, float cz, float ry, float L = 2.6f)
        {
            var b = T(cx, 0, cz) * RY(ry);
            PBox(b * T(0, 0.46f, 0), "#7a5236", L, 0.1f, 0.5f);
            foreach (int s in new[] { -1, 1 }) PBox(b * T(s * (L / 2 - 0.25f), 0.22f, 0), "#14161d", 0.1f, 0.44f, 0.44f);
            SolidRot(cx, cz, L, 0.5f, ry);
        }

        void BuildProps()
        {
            PB = new MeshBuild(); PG = new MeshBuild();
            const string F = "\"Lilita One\", Rubik, sans-serif";

            // ---- PLANETS plaza (behind the stage, left)
            {
                float X = -22.5f, Z = -6.5f, R = 3.2f;
                PCyl(T(X, 0.05f, Z), "#14161d", R + 0.25f, R + 0.35f, 0.1f, 48);
                var disc = new Canvas(512, 512).Fill("#120f22").Rect(0, 0, 512, 512).LineWidth(3);
                for (int i = 0; i < 7; i++) disc.Stroke("rgba(143,124,255," + (0.12f + i * 0.05f).ToString("0.00", System.Globalization.CultureInfo.InvariantCulture) + ")").Begin().Arc(256, 256, 40 + i * 30, 0, TAU).DoStroke();
                disc.Stroke("#b9adff").LineWidth(14).Shadow("#8f7cff", 30).Begin().Arc(256, 256, 92, 0, TAU).DoStroke().Fill("#fff");
                for (int i = 0; i < 3; i++) { float a = i * TAU / 3 - PI / 2; disc.FillCircle(256 + Mathf.Cos(a) * 92, 256 + Mathf.Sin(a) * 92, 20); }
                Put(G.Ring(0, R, 48), Solid("#ffffff", disc.ToTexture(false)), X, 0.105f, Z, -PI / 2, name: "planetPad");
                rimMat = Solid("#8f7cff");
                Put(Torus(R + 0.12f, 0.05f, 6, 64), rimMat, X, 0.12f, Z, PI / 2, name: "planetRim");
                var beamTex = new Canvas(4, 128).FillLinear(0, 128, 0, 0, 0, "rgba(185,173,255,0.9)", 1, "rgba(185,173,255,0)").Rect(0, 0, 4, 128).ToTexture(false, false);
                holoBeam = Mat.Unlit("#ffffff", beamTex, additive: true, fog: false, opacity: 0.35f);
                Put(G.Cylinder(1.3f, 1.6f, 5, 32, false, true), holoBeam, X, 2.6f, Z, name: "holoBeam");
                for (int k = 0; k < 2; k++) holoRings.Add(Put(Torus(1.05f - k * 0.3f, 0.04f, 6, 48), Solid(k == 1 ? "#ffffff" : "#b9adff"), X, 2.4f + k * 0.5f, Z, name: "holoRing").transform);
                Sign("PLANETS", "#8f7cff", X, 3.1f, Z - 3.8f, 4.6f);
                Pool(X, Z, 5, "#8f7cff", 0.3f);
                Bench(X - 5.6f, Z, PI / 2); Bench(X + 5.6f, Z, -PI / 2);
                Plant(X - 6.5f, -11.6f, 1.2f); Plant(X + 6.5f, -11.6f, 1.2f);
            }

            // ---- SNACKS & ARCADE (against the DJ wall, right)
            {
                float Z = RZB + 0.55f;
                foreach (var (x, hue, word) in new[] { (16.2f, 330f, "SODA"), (18f, 40f, "SNACK"), (19.8f, 190f, "JUICE"), (21.6f, 280f, "CANDY") })
                {
                    PBox(T(x, 1.2f, Z), "#22263a", 1.6f, 2.4f, 0.95f);
                    var c = new Canvas(256, 448).Fill("#0d0f18").Rect(0, 0, 256, 448).Fill(Hsl(hue, 0.9f, 0.6f)).Rect(0, 0, 256, 64)
                        .Fill("#fff").Font("700 44px " + F).Align("center").Baseline("middle").Text(word, 128, 34);
                    for (int r = 0; r < 5; r++) for (int cc = 0; cc < 4; cc++)
                        {
                            float px = 22 + cc * 46, py = 84 + r * 62;
                            c.Fill(Hsl(hue + r * 40 + cc * 25, 0.85f, 0.55f + (cc % 2) * 0.1f)).FillRRect(px, py, 32, 44, 8).Fill("rgba(255,255,255,.5)").Rect(px + 6, py + 6, 6, 30);
                        }
                    c.Fill("#1b1f2c").Rect(210, 84, 34, 300).Fill(Hsl(hue, 0.9f, 0.65f)).Rect(216, 100, 22, 14).Fill("#000").Rect(20, 396, 190, 38);
                    var m = Solid("#ffffff", c.ToTexture(false));
                    Put(G.Plane(1.36f, 2.1f), m, x, 1.28f, Z + 0.48f, name: "vendFront");
                    vends.Add(m);
                    SolidB(x - 0.8f, Z - 0.48f, x + 0.8f, Z + 0.48f);
                }
                Pool(19, Z + 2, 3.2f, "#38e8ff", 0.28f);
                Sign("SNACKS", "#38e8ff", 19, 3.05f, Z - 0.1f, 4);
                foreach (var (x, hue) in new[] { (25.2f, 0f), (27f, 120f), (28.8f, 220f), (30.6f, 300f) })
                {
                    PBox(T(x, 0.55f, Z), "#22263a", 1.15f, 1.1f, 0.95f);
                    PBox(T(x, 1.72f, Z - 0.12f), "#22263a", 1.15f, 1.25f, 0.7f);
                    PBox(T(x, 1.12f, Z + 0.3f), "#14161d", 1.2f, 0.08f, 0.5f);
                    float[] bx = { -0.25f, 0, 0.2f };
                    for (int i = 0; i < 3; i++) PG.Add(G.Cylinder(0.045f, 0.045f, 0.06f, 10), Col.Hex(i % 2 == 1 ? "#38e8ff" : "#ff3d7f"), T(x + bx[i], 1.17f, Z + 0.35f));
                    var sc = new Canvas(128, 112).Fill("#05060c").Rect(0, 0, 128, 112).Fill(Hsl(hue, 0.9f, 0.6f));
                    for (int i = 0; i < 14; i++) sc.Rect((i * 37) % 118, (i * 23) % 82 + 6, 8, 8);
                    sc.Fill("#fff").Rect(56, 90, 16, 10).Font("700 14px monospace").Text("1UP 0420", 8, 14);
                    var tex = sc.ToTexture(false, false); tex.filterMode = FilterMode.Point;
                    var sm = Solid("#ffffff", tex);
                    Put(G.Plane(0.9f, 0.78f), sm, x, 1.75f, Z + 0.24f, -0.18f, name: "arcadeScreen");
                    var mq = Solid("#ffffff");
                    Put(G.MakeBox(1.15f, 0.26f, 0.12f), mq, x, 2.5f, Z + 0.05f, name: "marquee");
                    arcades.Add((sm, mq, hue));
                    SolidB(x - 0.58f, Z - 0.48f, x + 0.58f, Z + 0.48f);
                }
                Sign("ARCADE", "#ff3d7f", 27.9f, 3.15f, Z - 0.1f, 3.6f);
                Plant(14.3f, -11.8f, 1.1f);
            }

            // ---- LOUNGE (front left)
            {
                float X = -23.5f;
                foreach (var (z, a, b, col) in new[] { (16f, "#1c1636", "#8f7cff", "#6a55e0"), (25.5f, "#10262a", "#2fd1c0", "#1fa596") })
                {
                    Rug(X, z, 7.2f, 5.4f, a, b);
                    Sofa(X, z - 1.7f, 0, col, 3);
                    Sofa(X - 2.9f, z + 0.3f, PI / 2, col, 2.2f);
                    Sofa(X + 2.9f, z + 0.4f, -PI / 2, "#e0577f", 1.15f);
                    CoffeeTable(X, z + 0.1f);
                    Lamp(X - 3.4f, z - 2.1f); Lamp(X + 3.4f, z - 2.1f);
                }
                Plant(-31.2f, 13.2f, 1.3f); Plant(-31.2f, 29.8f, 1.3f); Plant(-18, 21, 1);
                Sign("LOUNGE", "#b9adff", X, 2.7f, 11.8f, 4.4f);
            }

            // ---- SNOW field
            {
                float X = -11.6f, Z = 21.5f, R = 4.9f;
                var st = new Canvas(512, 512).FillRadial(256, 256, 256 * 0.7f, 256, 256, 256, 0, "#ffffff", 0.88, "#e8f3ff", 1, "rgba(232,243,255,0)").Rect(0, 0, 512, 512);
                for (int i = 0; i < 70; i++) { float a = Random.value * TAU, r = Mathf.Sqrt(Random.value) * 256 * 0.85f; st.Fill("rgba(150,180,220,0.10)").Ellipse(256 + Mathf.Cos(a) * r, 256 + Mathf.Sin(a) * r, 22 + Random.value * 30, 6 + Random.value * 6, Random.value * 0.4f).DoFill(); }
                for (int i = 0; i < 1200; i++) { float a = Random.value * TAU, r = Mathf.Sqrt(Random.value) * 256 * 0.92f; st.Fill(Random.value < 0.5f ? "rgba(160,190,230,0.35)" : "rgba(255,255,255,0.95)").Rect(256 + Mathf.Cos(a) * r, 256 + Mathf.Sin(a) * r, 2, 2); }
                Put(G.Ring(0, R + 0.7f, 56), Mat.Fade("#c9d6e8", st.ToTexture(false), -3), X, 0.02f, Z, -PI / 2, name: "snow");
                var snow = Col.Hex("#e4ecf6");
                for (int i = 0; i < 16; i++)
                {
                    float a = i / 16f * TAU + 0.2f, r = R - 0.1f + Mathf.Sin(i * 2.1f) * 0.35f, s = 0.6f + (i % 3) * 0.18f;
                    PB.Add(G.Ball, snow, T(X + Mathf.Cos(a) * r, 0, Z + Mathf.Sin(a) * r) * RY(-a) * S(1.5f * s, 0.45f * s, s));
                }
                void Fort(float cx, float cz, float face, int n = 5)
                {
                    for (int row = 0; row < 2; row++)
                        for (int i = 0; i < n - row; i++)
                        {
                            float a = face + (i - (n - row - 1) / 2f) * 0.34f, bx = cx + Mathf.Cos(a) * 1.5f, bz = cz + Mathf.Sin(a) * 1.5f;
                            PB.Add(G.Box, snow, T(bx, 0.18f + row * 0.36f, bz) * RY(-a + PI / 2) * RZ((Random.value - 0.5f) * 0.08f) * S(0.62f, 0.36f, 0.42f));
                            if (row == 0) SolidC(bx, bz, 0.3f);
                        }
                }
                Fort(X + 2.4f, Z - 1.4f, PI * 0.25f); Fort(X - 2.2f, Z + 1.8f, PI * 1.2f);
                for (int i = 0; i < 14; i++) { float a = i * 2.4f, r = i > 0 ? 0.2f + (i % 3) * 0.12f : 0; PB.Add(G.Ball, snow, T(X + Mathf.Cos(a) * r, i < 3 ? 0.1f + i * 0.12f : 0.1f, Z + Mathf.Sin(a) * r) * S(0.12f, 0.12f, 0.12f)); }
                void Snowman(float sx, float sz, float s, string scarf, float ry)
                {
                    PB.Add(G.Ball, snow, T(sx, 0.42f * s, sz) * S(0.48f * s, 0.48f * s, 0.48f * s));
                    PB.Add(G.Ball, snow, T(sx, 1.06f * s, sz) * S(0.34f * s, 0.34f * s, 0.34f * s));
                    PB.Add(G.Ball, snow, T(sx, 1.52f * s, sz) * S(0.24f * s, 0.24f * s, 0.24f * s));
                    float fx = Mathf.Sin(ry), fz = Mathf.Cos(ry);
                    foreach (int s2 in new[] { -1, 1 }) PB.Add(G.Ball, Col.Hex("#14161d"), T(sx + s2 * 0.09f * s * fz + fx * 0.21f * s, 1.58f * s, sz - s2 * 0.09f * s * fx + fz * 0.21f * s) * S(0.035f * s, 0.035f * s, 0.035f * s));
                    for (int i = 0; i < 3; i++) PB.Add(G.Ball, Col.Hex("#14161d"), T(sx + fx * 0.32f * s, (1.18f - i * 0.13f) * s, sz + fz * 0.32f * s) * S(0.035f * s, 0.035f * s, 0.035f * s));
                    PB.Add(G.Cylinder(0, 0.045f * s, 0.24f * s, 10), Col.Hex("#ff8a2a"), T(sx + fx * 0.32f * s, 1.52f * s, sz + fz * 0.32f * s) * RY(ry) * RX(PI / 2));
                    PCyl(T(sx, 1.74f * s, sz), "#14161d", 0.17f * s, 0.17f * s, 0.04f * s, 16);
                    PCyl(T(sx, 1.88f * s, sz), "#14161d", 0.12f * s, 0.12f * s, 0.26f * s, 16);
                    PB.Add(Torus(0.22f * s, 0.05f * s, 8, 18), Col.Hex(scarf), T(sx, 1.32f * s, sz) * RX(PI / 2));
                    foreach (int s2 in new[] { -1, 1 }) PB.Add(G.Cylinder(0.02f * s, 0.025f * s, 0.6f * s, 5), Col.Hex("#3a2a20"), T(sx + s2 * 0.45f * s * fz, 1.15f * s, sz - s2 * 0.45f * s * fx) * RY(ry) * RZ(s2 * -1.0f));
                    SolidC(sx, sz, 0.5f * s);
                }
                Snowman(X - 2.6f, Z - 2.4f, 1.15f, "#ff3d7f", 0.4f);
                Snowman(X + 3.2f, Z + 2.2f, 0.85f, "#38e8ff", -0.6f);
                void Pine(float px, float pz, float s)
                {
                    PCyl(T(px, 0.3f * s, pz), "#3a2a20", 0.1f * s, 0.13f * s, 0.6f * s, 7);
                    for (int k = 0; k < 3; k++)
                    {
                        float y = (0.75f + k * 0.55f) * s, r = (0.85f - k * 0.22f) * s;
                        PB.Add(G.Cylinder(0, r, 0.9f * s, 9), Col.Hex("#1f7f45"), T(px, y, pz));
                        PB.Add(G.Cylinder(0, r * 0.72f, 0.42f * s, 9), snow, T(px, y + 0.28f * s, pz));
                    }
                    SolidC(px, pz, 0.45f * s);
                }
                Pine(X - 4.6f, Z - 3.4f, 1.2f); Pine(X - 5.3f, Z + 0.6f, 1.0f); Pine(X - 3.6f, Z + 4.1f, 1.3f); Pine(X + 1.2f, Z + 5.4f, 0.95f);
                Pool(X, Z, R + 2.6f, "#7fd3ff", 0.12f);
                Sign("SNOW", "#9fe3ff", X, 3.1f, Z - R - 0.6f, 4.2f);
                // snowfall over the field
                var go = new GameObject("snowfall"); go.transform.SetParent(root, false);
                go.transform.localPosition = Conv.P(X, 7, Z);
                snowfall = go.AddComponent<ParticleSystem>();
                snowfall.Stop(true, ParticleSystemStopBehavior.StopEmittingAndClear);
                var main = snowfall.main; main.loop = true; main.startLifetime = 9; main.startSpeed = 0; main.startSize = new ParticleSystem.MinMaxCurve(0.06f, 0.11f);
                main.maxParticles = 700; main.simulationSpace = ParticleSystemSimulationSpace.World; main.gravityModifier = 0; main.prewarm = true;
                var em = snowfall.emission; em.rateOverTime = 72;
                var sh = snowfall.shape; sh.shapeType = ParticleSystemShapeType.Circle; sh.radius = R + 2.2f; sh.rotation = new Vector3(90, 0, 0);
                var vel = snowfall.velocityOverLifetime; vel.enabled = true; vel.space = ParticleSystemSimulationSpace.World;
                vel.x = new ParticleSystem.MinMaxCurve(-0.15f, 0.15f); vel.y = new ParticleSystem.MinMaxCurve(-0.95f, -0.55f); vel.z = new ParticleSystem.MinMaxCurve(-0.15f, 0.15f);
                var pr = go.GetComponent<ParticleSystemRenderer>();
                pr.sharedMaterial = Mat.Unlit("#ffffff", Radial("rgba(255,255,255,1)", 32), fog: false);
                snowfall.Play();
            }

            // ---- CAFE (front right)
            {
                float CX = 30.4f, Z0 = 13.4f, Z1 = 24.2f, zc = (Z0 + Z1) / 2, len = Z1 - Z0;
                PBox(T(CX, 0.55f, zc), "#7a5236", 1.25f, 1.1f, len);
                PBox(T(CX, 1.14f, zc), "#eef0f5", 1.45f, 0.08f, len + 0.2f);
                PG.Add(G.Box, Col.Hex("#ffd59a"), T(CX - 0.64f, 0.16f, zc) * S(0.04f, 0.05f, len - 0.4f));
                SolidB(CX - 0.75f, Z0 - 0.15f, CX + 0.75f, Z1 + 0.15f);
                PBox(T(CX + 0.1f, 1.5f, 15.2f), "#b9c2d4", 0.75f, 0.62f, 0.6f);
                PBox(T(CX + 0.1f, 1.85f, 15.2f), "#14161d", 0.79f, 0.1f, 0.64f);
                foreach (float dz in new[] { -0.16f, 0.16f }) PCyl(T(CX - 0.25f, 1.3f, 15.2f + dz), "#14161d", 0.05f, 0.05f, 0.14f, 8);
                PBox(T(CX, 1.22f, 18.6f), "#14161d", 0.7f, 0.08f, 1.6f);
                for (int i = 0; i < 6; i++) PB.Add(G.Ball, Col.Hex(i % 2 == 1 ? "#ffd27a" : "#e0577f"), T(CX - 0.1f + (i % 2) * 0.18f, 1.33f, 18.05f + (i / 2) * 0.5f) * S(0.1f, 0.1f, 0.1f));
                Put(G.MakeBox(0.66f, 0.5f, 1.56f), Mat.Unlit("#cfe8ff", null, opacity: 0.18f), CX, 1.5f, 18.6f, name: "pastryCase");
                for (int i = 0; i < 4; i++) PCyl(T(CX - 0.35f, 1.24f, 21 + i * 0.22f), "#eef0f5", 0.06f, 0.05f, 0.11f, 10);
                PBox(T(CX + 0.05f, 1.33f, 23.2f), "#14161d", 0.4f, 0.3f, 0.36f);
                var menu = new Canvas(512, 320).Fill("#141019").Rect(0, 0, 512, 320).Stroke("#ffd59a").LineWidth(6).StrokeRect(10, 10, 492, 300)
                    .Fill("#ffd59a").Font("700 64px " + F).Align("center").Text("CAFÉ", 256, 80).Font("500 30px " + F).Fill("#fff");
                string[][] items = { new[] { "Neon Latte", "☆3" }, new[] { "Bass Brew", "☆2" }, new[] { "Drop Mocha", "☆4" }, new[] { "Vibe Tea", "☆2" } };
                for (int i = 0; i < items.Length; i++) menu.Align("left").Text(items[i][0], 40, 140 + i * 44).Align("right").Text(items[i][1], 472, 140 + i * 44);
                Put(G.Plane(2.8f, 1.75f), Solid("#ffffff", menu.ToTexture(false)), CX - 0.2f, 2.35f, Z0 - 0.75f, name: "menu");
                foreach (float dx in new[] { -1.3f, 1.3f }) PBox(T(CX - 0.2f + dx, 1.6f, Z0 - 0.8f), "#14161d", 0.08f, 3.2f, 0.08f);
                SolidB(CX - 1.6f, Z0 - 0.9f, CX + 1.2f, Z0 - 0.7f);
                Sign("CAFÉ", "#ffb35a", 21.5f, 2.7f, 11.8f, 3.8f);
                foreach (var p in new[] { new Vector2(18.5f, 15), new Vector2(24, 15), new Vector2(18.5f, 20.8f), new Vector2(24, 20.8f), new Vector2(21.2f, 26.2f) })
                {
                    RoundTable(p.x, p.y, 0.55f);
                    Chair(p.x, p.y - 0.95f, 0); Chair(p.x, p.y + 0.95f, PI); Chair(p.x + 0.95f, p.y, -PI / 2);
                }
                Plant(15.8f, 13.2f, 1); Plant(31.2f, 27.5f, 1.2f); Lamp(27.2f, 27.8f);
            }

            // ---- high tables by the bar
            foreach (var p in new[] { new Vector2(-9.5f, 35.5f), new Vector2(-3.6f, 33.8f), new Vector2(3.6f, 33.8f), new Vector2(9.5f, 35.5f) })
            {
                RoundTable(p.x, p.y, 0.45f, 1.05f);
                Stool(p.x - 0.85f, p.y); Stool(p.x + 0.85f, p.y); Stool(p.x, p.y + 0.85f);
            }
            Plant(-13.2f, 41.6f, 1.2f); Plant(13.2f, 41.6f, 1.2f);

            // ---- GAMES: Snakes & Ladders table (back left)
            {
                float X = -23, Z = 36, SZ = 2.6f, TOP = 0.62f;
                PBox(T(X, TOP - 0.06f, Z), "#16122a", SZ + 0.24f, 0.12f, SZ + 0.24f);
                foreach (var q in new[] { new Vector4(0, -1, SZ + 0.24f, 0.04f), new Vector4(0, 1, SZ + 0.24f, 0.04f), new Vector4(-1, 0, 0.04f, SZ + 0.24f), new Vector4(1, 0, 0.04f, SZ + 0.24f) })
                    PG.Add(G.Box, Col.Hex("#ffcf3a"), T(X + q.x * (SZ / 2 + 0.12f), TOP - 0.02f, Z + q.y * (SZ / 2 + 0.12f)) * S(q.z, 0.03f, q.w));
                PBox(T(X, (TOP - 0.12f) / 2, Z), "#14161d", SZ - 0.4f, TOP - 0.12f, SZ - 0.4f);
                // the board itself (snakes.js draws the live one): a 10 x 10 grid for now
                var board = new Canvas(256, 256);
                for (int r = 0; r < 10; r++) for (int c = 0; c < 10; c++) board.Fill((r + c) % 2 == 0 ? "#ffe9a8" : "#ffd36a").Rect(c * 25.6f, r * 25.6f, 25.6f, 25.6f);
                Put(G.Plane(SZ, SZ), Mat.Lit("#ffffff", board.ToTexture(false)), X, TOP + 0.001f, Z, -PI / 2, name: "snakesBoard");
                SolidB(X - SZ / 2 - 0.12f, Z - SZ / 2 - 0.12f, X + SZ / 2 + 0.12f, Z + SZ / 2 + 0.12f);
                Pool(X, Z, 3.2f, "#ffcf3a", 0.12f);
                Bench(X, Z + 3.0f, PI, 3); Bench(X, Z - 3.0f, 0, 3);
                Sign("SNAKES & LADDERS", "#ffcf3a", X, 3.3f, Z, 5.4f);
                Plant(-31.2f, 40.8f, 1.2f);
            }

            // ---- ROOMS portal (back right)
            {
                float X = 23, Z = 36.5f;
                foreach (int s in new[] { -1, 1 })
                {
                    PBox(T(X + s * 1.75f, 1.8f, Z), "#2a3040", 0.5f, 3.6f, 0.6f);
                    PG.Add(G.Box, Col.Hex("#38e8ff"), T(X + s * 1.5f, 1.8f, Z + 0.32f) * S(0.06f, 3.3f, 0.06f));
                    SolidB(X + s * 1.75f - 0.25f, Z - 0.3f, X + s * 1.75f + 0.25f, Z + 0.3f);
                }
                PBox(T(X, 3.85f, Z), "#2a3040", 4.1f, 0.5f, 0.6f);
                var sw = new Canvas(256, 256);
                for (int i = 0; i < 90; i++)
                {
                    float a = i * 0.35f, r = i * 1.45f;
                    sw.Fill("hsla(" + (190 + i * 1.5f).ToString("0.#", System.Globalization.CultureInfo.InvariantCulture) + ",90%,65%," + (0.9f - i / 110f).ToString("0.00", System.Globalization.CultureInfo.InvariantCulture) + ")")
                      .FillCircle(128 + Mathf.Cos(a) * r, 128 + Mathf.Sin(a) * r, 10 - i / 12f);
                }
                portalMat = Mat.Unlit("#ffffff", sw.ToTexture(false), additive: true, fog: false, opacity: 0.85f);
                // the swirl turns: a round disc that spins inside the frame
                portal = Put(G.Ring(0, 1.55f, 40), portalMat, X, 1.75f, Z, name: "portal").transform;
                Pool(X, Z, 3, "#38e8ff", 0.35f);
                Sign("ROOMS", "#38e8ff", X, 4.55f, Z + 0.32f, 3.4f);
                Plant(31.2f, 33, 1.2f); Plant(31.2f, 40.8f, 1.2f);
            }

            // stage-side colliders: the stairs and the crowd barricade
            foreach (int s in new[] { -1, 1 }) SolidB(s * 7.1f, -1.7f, s * 9.3f, -0.15f);

            Put(PB.ToMesh("props"), Mat.Lit(), name: "props");
            Put(PG.ToMesh("propGlow"), Solid("#ffffff"), name: "propGlow");
        }

        void UpdateProps(Tl tl, float t)
        {
            float kick = tl.kick, e = tl.energy;
            for (int k = 0; k < holoRings.Count; k++)
            {
                var r = holoRings[k];
                r.localPosition = Conv.P(-22.5f, 2.4f + k * 0.5f + Mathf.Sin(t * 1.6f + k * 2) * 0.12f, -6.5f);
                r.localRotation = Conv.Rot(PI / 2 + Mathf.Sin(t * 0.7f + k) * 0.5f, t * (k == 1 ? -1.3f : 0.9f), 0);
            }
            rimMat.color = Mul(Col.Hex("#8f7cff"), 0.7f + kick * 0.6f);
            Mat.Opacity(holoBeam, 0.22f + kick * 0.2f + Mathf.Sin(t * 2) * 0.04f);
            float v = 0.82f + kick * 0.25f;
            foreach (var m in vends) m.color = new Color(v, v, v);
            foreach (var (scr, mq, hue) in arcades)
            {
                scr.color = Col.Hsl(hue + t * 18, 0.3f, 0.75f);
                mq.color = Col.Hsl(hue + t * 29, 0.9f, 0.5f + kick * 0.2f);
            }
            portal.localRotation = Conv.Rot(0, 0, -t * 0.9f);
            Mat.Opacity(portalMat, 0.7f + e * 0.2f + kick * 0.1f);
            // signs: fade one that stands between the camera and me
            var cam = Cam;
            foreach (var (m, w, tr) in signs)
            {
                float k = 1;
                if (cam)
                {
                    Vector3 C = Conv.P(cam.position), Fp = CamFocus, P = Conv.P(tr.position);
                    float ax = Fp.x - C.x, az = Fp.z - C.z, L2 = Mathf.Max(1e-4f, ax * ax + az * az);
                    float sx = P.x - C.x, sz = P.z - C.z, u = (sx * ax + sz * az) / L2;
                    if (u > -0.1f && u < 1.05f) k = 0.05f + 0.95f * Mathf.Clamp01((Mathf.Abs(sx * az - sz * ax) / Mathf.Sqrt(L2) - w * 0.5f) / 1.5f);
                }
                Color c = m.color; c.a = Mathf.Lerp(c.a, (0.85f + kick * 0.15f) * k, 0.15f); m.color = c;
            }
        }
        public Vector3 CamFocus;
    }
}
