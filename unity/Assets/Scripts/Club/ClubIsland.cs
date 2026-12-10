// The island around the deck (port of island.js): sand and grass with a wobbly shoreline,
// the sea out to the fog, distant islands, glass railing, palms, rocks, bushes with
// flowers, beach umbrellas and loungers, a bonfire, a pier with a boat, a lighthouse
// with a turning beam, and tiki torches.
using System.Collections.Generic;
using UnityEngine;
using G = Zuvo.Shapes;
using static Zuvo.Club.Kit;

namespace Zuvo.Club
{
    public partial class ClubWorld
    {
        Material seaMat, foamMat, firePool;
        Transform foam, lightBeam, boat, fire;
        readonly List<(Transform t, float ph)> torches = new List<(Transform, float)>();

        Transform Flame(float x, float y, float z, float sx, float sy, Material m)
        {
            var t = Put(Obj.Quad, m, x, y, z, name: "flame").transform;
            t.localScale = new Vector3(sx, sy, 1);
            t.gameObject.AddComponent<Billboard>();
            return t;
        }

        void BuildIsland()
        {
            float cz = (RZB + RZF) / 2;
            var I = new MeshBuild();     // vertex-coloured island scenery
            var F = new MeshBuild();     // two-sided (fronds, umbrellas)

            // ---- ground: sand (with a wet slope into the sea), grass round the deck
            var sand = new Canvas(256, 256).Fill("#a08a63").Rect(0, 0, 256, 256).Stroke("rgba(70,50,30,0.16)").LineWidth(2);
            for (int i = 0; i < 26; i++) { float y = Random.value * 256; sand.Begin().MoveTo(0, y); for (int x = 0; x <= 256; x += 16) sand.LineTo(x, y + Mathf.Sin(x * 0.05f + i) * 3); sand.DoStroke(); }
            for (int i = 0; i < 900; i++) sand.Fill(Random.value < 0.5f ? "rgba(255,244,210,0.16)" : "rgba(60,40,20,0.14)").Rect(Random.value * 256, Random.value * 256, 1, 1);
            var sandTex = sand.ToTexture(true);
            Put(ShoreDisc(0, 1, 66, 62), Mat.Lit("#ffffff", sandTex, repeat: new Vector2(17, 17)), 0, -0.45f, cz, name: "sand");
            var slope = G.Cylinder(1, 1.12f, 1, 160, false, true).Map(v => { float k = Shore(Mathf.Atan2(-v.z, v.x)); return new Vector3(v.x * k * 66, v.y, v.z * k * 62); });
            Put(slope, Mat.Lit("#cfc0a0", sandTex, repeat: new Vector2(30, 1)), 0, -0.95f, cz, name: "beachSlope");
            var grass = new Canvas(256, 256).Fill("#2a5236").Rect(0, 0, 256, 256);
            for (int i = 0; i < 1400; i++) grass.Fill(Random.value < 0.5f ? "rgba(140,215,130,0.16)" : "rgba(10,30,15,0.22)").Rect(Random.value * 256, Random.value * 256, 1, 2 + Random.value * 2);
            Put(ShoreDisc(0, 1, 50, 46, 1.6f), Mat.Lit("#ffffff", grass.ToTexture(true), repeat: new Vector2(13, 13)), 0, -0.44f, cz, name: "grass");
            // deck sides and the steps down to the beach
            Box(I, "#3a2c24", 0, -0.22f, RZF + 0.2f, RX * 2 + 0.4f, 0.46f, 0.4f);
            foreach (int s in new[] { -1, 1 }) Box(I, "#3a2c24", s * (RX + 0.2f), -0.22f, cz, 0.4f, 0.46f, RZF - RZB);
            for (int k = 0; k < 3; k++) Box(I, "#4a382c", 0, -0.075f - k * 0.15f, RZF + 0.65f + k * 0.5f, 6, 0.15f, 0.5f);

            // ---- sea
            var wave = new Canvas(512, 512).FillLinear(0, 0, 512, 512, 0, "#0b2140", 0.5, "#0d2748", 1, "#0a1f3a").Rect(0, 0, 512, 512);
            for (int i = 0; i < 220; i++)
            {
                float x = Random.value * 512, y = Random.value * 512, l = 8 + Random.value * 30;
                wave.Stroke("rgba(150,200,255," + (0.08f + Random.value * 0.16f).ToString("0.00", System.Globalization.CultureInfo.InvariantCulture) + ")").LineWidth(1 + Random.value * 1.5f)
                    .Begin().MoveTo(x, y).Bezier(x + l / 3, y - 2, x + l * 2 / 3, y - 2, x + l, y).DoStroke();
            }
            seaMat = Mat.Lit("#ffffff", wave.ToTexture(true), emissive: "#050c1c", repeat: new Vector2(90, 90));
            Put(G.Plane(1600, 1600), seaMat, 0, -1.25f, cz, -PI / 2, name: "sea");
            Put(ShoreDisc(1.04f, 1.42f, 66, 62), Mat.Unlit("#2fc1b4", null, opacity: 0.22f, queue: 2980), 0, -1.235f, cz, name: "shallows");
            foamMat = Mat.Unlit("#dff0ff", null, opacity: 0.35f, queue: 2990);
            foam = Put(ShoreDisc(1.08f, 1.12f, 1, 1), foamMat, 0, -1.2f, cz, name: "foam").transform;
            foam.localScale = new Vector3(66, 1, 62);

            // distant islands
            var rr = new System.Random(77);
            float R0() => (float)rr.NextDouble();
            foreach (var d in new[] { new[] { -190f, -80, 34, 18 }, new[] { 170f, -140, 48, 26 }, new[] { -170f, 170, 30, 14 }, new[] { 210f, 90, 24, 12 }, new[] { 40f, -260, 60, 34 }, new[] { -60f, 300, 40, 16 } })
            {
                float x = d[0], z = d[1], rad = d[2], h = d[3];
                I.Add(G.Cylinder(0, rad, h, 12), "#20263a", x, -1.2f + h / 2 - 1.5f, z, 0, 0, 0, 1, 1, 0.65f, 0);
                I.Add(G.Cylinder(0, rad * 0.55f, h * 0.45f, 10), "#1d3a2e", x + rad * 0.05f, -1.2f + h - h * 0.22f - 1.5f, z, 0, 0, 0, 1, 1, 0.65f, 0);
                I.Add(G.Cylinder(rad * 1.05f, rad * 1.1f, 1.2f, 14), "#5e5440", x, -1.5f, z, 0, 0, 0, 1, 1, 0.65f, 0);
                for (int i = 0; i < 4; i++)
                {
                    float a = R0() * TAU, dd = rad * (0.75f + R0() * 0.2f), px = x + Mathf.Cos(a) * dd, pz = z + Mathf.Sin(a) * dd * 0.65f, ph = 5 + R0() * 4;
                    I.Add(G.Cylinder(0.25f, 0.35f, ph, 5), "#10201a", px, -1 + ph / 2, pz, 0, 0, 0, 1, 1, 1, 0);
                    I.Add(G.Cylinder(0, 2.4f, 1.2f, 6), "#10201a", px, -0.6f + ph, pz, 0, 0, 0, 1, 1, 1, 0);
                }
            }

            // ---- glass railing round the deck (gap at the front for the beach steps)
            var glass = Mat.Unlit("#bfe3ff", null, opacity: 0.12f);
            const float railH = 1.05f; float len = RZF - RZB;
            foreach (int s in new[] { -1, 1 })
            {
                float x = s * (RX - 0.15f);
                Put(G.Plane(len, railH - 0.1f), glass, x, railH / 2, cz, 0, PI / 2, name: "glass");
                Box(I, "#b9c2d4", x, railH, cz, 0.08f, 0.06f, len);
                for (float z = RZB + 1; z < RZF; z += 3) Box(I, "#b9c2d4", x, railH / 2, z, 0.06f, railH, 0.06f);
                float x0 = s * 3.2f, x1 = s * (RX - 0.15f), w = Mathf.Abs(x1 - x0), mx = (x0 + x1) / 2;
                Put(G.Plane(w, railH - 0.1f), glass, mx, railH / 2, RZF - 0.15f, name: "glass");
                Box(I, "#b9c2d4", mx, railH, RZF - 0.15f, w, 0.06f, 0.08f);
                for (float xx = x0; Mathf.Abs(xx) <= Mathf.Abs(x1); xx += s * 3) Box(I, "#b9c2d4", xx, railH / 2, RZF - 0.15f, 0.06f, railH, 0.06f);
            }

            // ---- palms
            var r = new System.Random(42);
            float Rn() => (float)r.NextDouble();
            void Palm(float x, float z, float h, float lean, float turn)
            {
                const int segs = 7;
                Vector3 prev = new Vector3(x, -0.45f, z);
                float dx = Mathf.Cos(turn) * lean, dz = Mathf.Sin(turn) * lean;
                for (int i = 0; i < segs; i++)
                {
                    float k = (i + 1f) / segs;
                    var next = new Vector3(x + dx * k * k * h, -0.45f + k * h, z + dz * k * k * h);
                    I.Add(G.Cylinder(1, 1, 1, 8, false, true), Col.Hex(i % 2 == 0 ? "#8a6a48" : "#7a5c3e"), Between(prev, next + (next - prev).normalized * 0.05f, 0.19f - k * 0.05f));
                    prev = next;
                }
                for (int i = 0; i < 10; i++)
                    F.Add(Frond, Col.Hex(i % 2 == 1 ? "#3f9a52" : "#56b862"), T(prev) * RY(i / 10f * TAU + turn + (i % 2) * 0.2f) * RX(-0.85f - (i % 3) * 0.22f));
                for (int i = 0; i < 3; i++) I.Add(G.Ball, "#5a3d22", prev.x + Mathf.Cos(i * 2.1f) * 0.22f, prev.y - 0.25f, prev.z + Mathf.Sin(i * 2.1f) * 0.22f, 0, 0, 0, 0.16f, 0.16f, 0.16f, 0);
            }
            for (int i = 0; i < 26; i++)
            {
                float a = i / 26f * TAU + Rn() * 0.15f, rx = 40 + Rn() * 14, rz = 36 + Rn() * 13;
                float x = Mathf.Cos(a) * rx, z = cz + Mathf.Sin(a) * rz;
                float h = 6 + Rn() * 3.5f, lean = 0.18f + Rn() * 0.22f, turn = Mathf.Atan2(z - cz, x) + (Rn() - 0.5f);
                if (Mathf.Abs(x) < RX + 3 && z > RZB - 2 && z < RZF + 3) continue;
                if (z < RZB - 1 && Mathf.Abs(x) < 20) continue;
                Palm(x, z, h, lean, turn);
            }
            for (int i = 0; i < 16; i++)
            {
                float a = Rn() * TAU, x = Mathf.Cos(a) * (60 + Rn() * 6), z = cz + Mathf.Sin(a) * (56 + Rn() * 6), s = 0.8f + Rn() * 1.6f;
                I.Add(G.Ico0, "#4a4f5c", x, -1.1f, z, Rn() * 3, Rn() * 3, Rn() * 3, s, s * 0.6f, s, 0.1f);
            }
            string[] bushC = { "#2e7d43", "#3d9152", "#25683a" }, petal = { "#ff5a8a", "#ffd45a", "#ff8a3d", "#c98bff" };
            for (int i = 0; i < 70; i++)
            {
                float a = Rn() * TAU, k = 0.78f + Rn() * 0.17f, x = Mathf.Cos(a) * 50 * k, z = cz + Mathf.Sin(a) * 46 * k;
                float sc = 0.6f + Rn() * 0.8f;
                if (Mathf.Abs(x) < RX + 2 && z > RZB - 1.5f && z < RZF + 2) continue;
                if (Mathf.Abs(x) < 5 && z > RZF) continue;
                I.Add(G.Ico, bushC[i % 3], x, -0.45f + sc * 0.55f, z, 0, 0, 0, sc, sc * 0.7f, sc, 0.08f);
                for (int j = 0; j < 4; j++) I.Add(G.Ico0, petal[(i + j) % 4], x + (Rn() - 0.5f) * sc * 1.4f, -0.45f + sc * (0.6f + Rn() * 0.4f), z + (Rn() - 0.5f) * sc * 1.4f, 0, 0, 0, 0.12f, 0.12f, 0.12f, 0);
            }

            // ---- front beach: umbrellas, loungers, bonfire
            const float by = -0.45f;
            string[] stripe = { "#ff4f7b", "#2bb3c0", "#ffb43a", "#8f7cff" }, towel = { "#ff6f91", "#3fc1d0", "#ffd166" };
            int ui = 0;
            foreach (var u in new[] { new[] { -24f, 52, 0.3f }, new[] { -16f, 55, -0.2f }, new[] { 16f, 55, 0.2f }, new[] { 24f, 52, -0.3f }, new[] { -30f, 46, 0.6f }, new[] { 30f, 46, -0.6f } })
            {
                float x = u[0], z = u[1], ry = u[2];
                I.Add(G.Cyl6, "#e8e2d6", x, by + 1.3f, z, 0, 0, 0, 0.05f, 2.6f, 0.05f, 0);
                for (int k = 0; k < 8; k++)
                    F.Add(G.Cylinder(0, 1.6f, 0.6f, 2, false, true, TAU / 8), Col.Hex(k % 2 == 1 ? "#f4efe6" : stripe[(k / 2 + ui) % 4]), T(x, by + 2.55f, z) * RZ(0.12f) * RY(k * TAU / 8));
                foreach (int s2 in new[] { -1, 1 })
                {
                    float lx = x + Mathf.Cos(ry) * s2 * 0.9f, lz = z - Mathf.Sin(ry) * s2 * 0.9f + 0.6f;
                    I.Add(G.Box, "#b0865a", lx, by + 0.32f, lz, 0, ry, 0, 0.7f, 0.12f, 1.9f, 0);
                    I.Add(G.Box, Col.Hex("#b0865a"), T(lx - Mathf.Sin(ry) * 0.85f, by + 0.6f, lz - Mathf.Cos(ry) * 0.85f) * RY(ry) * RX(0.9f) * S(0.7f, 0.1f, 0.8f));
                    I.Add(G.Box, towel[(ui + s2 + 3) % 3], lx, by + 0.4f, lz, 0, ry, 0, 0.56f, 0.03f, 1.6f, 0);
                }
                ui++;
            }
            var flame = Kit.Flame();
            var flameMat = Mat.Unlit("#ffffff", flame, additive: true);
            {
                float X = 0, Z = 60;
                for (int i = 0; i < 10; i++) { float a = i / 10f * TAU; I.Add(G.Ico0, "#4a4f5c", X + Mathf.Cos(a) * 1.1f, by + 0.12f, Z + Mathf.Sin(a) * 1.1f, 0, 0, 0, 0.28f, 0.28f, 0.28f, 0); }
                for (int i = 0; i < 4; i++) I.Add(G.Cyl6, Col.Hex("#4a3020"), T(X, by + 0.25f, Z) * RY(i * PI / 2) * RX(PI / 2 - 0.5f) * S(0.13f, 1.4f, 0.13f));
                foreach (float a in new[] { 0.4f, 2.0f, 3.6f, 5.1f }) I.Add(G.Cylinder(1, 1, 1, 8), Col.Hex("#6a4a30"), T(X + Mathf.Cos(a) * 3.2f, by + 0.25f, Z + Mathf.Sin(a) * 3.2f) * RY(-a) * RX(PI / 2) * S(0.25f, 2.2f, 0.25f));
                fire = Flame(X, by + 1.1f, Z, 1.6f, 2.4f, flameMat);
                firePool = Mat.Unlit("#ffffff", Radial("rgba(255,170,80,0.9)"), additive: true, opacity: 0.8f);
                Put(G.Plane(9, 9), firePool, X, by + 0.03f, Z, -PI / 2, name: "firePool");
            }
            // pier and a boat
            {
                float X = 20, z0 = 66, z1 = 104;
                Box(I, "#8b6a48", X, -0.25f, (z0 + z1) / 2, 2.4f, 0.14f, z1 - z0);
                for (float z = z0 + 1; z < z1; z += 3) foreach (int s2 in new[] { -1, 1 }) I.Add(G.Cyl6, "#4a3626", X + s2 * 1.15f, -0.9f, z, 0, 0, 0, 0.12f, 2.2f, 0.12f, 0);
                foreach (int s2 in new[] { -1, 1 }) Box(I, "#4a3626", X + s2 * 1.15f, 0.55f, (z0 + z1) / 2, 0.08f, 0.08f, z1 - z0);
                I.Add(G.Cyl6, "#4a3626", X + 1, 0.8f, z1 - 0.6f, 0, 0, 0, 0.05f, 2, 0.05f, 0);
                Flame(X + 1, 1.95f, z1 - 0.6f, 0.5f, 0.7f, Mat.Unlit("#ffe3a0", flame, additive: true));
                var hull = new MeshBuild().Add(G.Cylinder(1.1f, 0.6f, 5, 10, false, false, PI), Col.Hex("#e9e2d4"), RZ(PI) * RX(PI / 2))
                    .Add(G.Box, "#8b6a48", 0, 0.15f, 0, 0, 0, 0, 1.4f, 0.08f, 0.4f, 0)
                    .Add(G.Cyl6, "#4a3626", 0, 1.9f, -0.8f, 0, 0, 0, 0.05f, 4, 0.05f, 0);
                boat = Put(hull.ToMesh("boat"), Mat.Lit("#ffffff", twoSided: true), X + 3.4f, -0.9f, 96, name: "boat").transform;
            }
            // lighthouse on a rocky islet with a turning beam
            {
                float X = -95, Z = 55;
                I.Add(G.Ico, "#4a4f5c", X, -4, Z, 0, 0, 0, 9, 9 * 0.55f, 9, 0.1f);
                var stripes = new Canvas(64, 256);
                for (int i = 0; i < 6; i++) stripes.Fill(i % 2 == 1 ? "#d9394e" : "#f2efe8").Rect(0, i * 256 / 6f, 64, 256 / 6f);
                Put(G.Cylinder(1.4f, 2.2f, 16, 16), Mat.Lit("#ffffff", stripes.ToTexture(false)), X, 8.5f, Z, name: "lighthouse");
                I.Add(G.Cylinder(2.0f, 2.0f, 0.4f, 16), "#2a2f3a", X, 16.7f, Z, 0, 0, 0, 1, 1, 1, 0);
                Put(G.Cylinder(1.1f, 1.1f, 1.8f, 12), Solid("#fff1b8", null, true), X, 17.8f, Z, name: "lamp");
                I.Add(G.Cylinder(0, 1.5f, 1.4f, 12), "#d9394e", X, 19.4f, Z, 0, 0, 0, 1, 1, 1, 0);
                lightBeam = Obj.Group(root, X, 17.8f, Z, "lighthouseBeam").transform;
                var bm = new Material(Shader.Find("Zuvo/Beam"));
                bm.SetColor("_Color", Col.Hex("#fff3cc")); bm.SetFloat("_Opacity", 0.55f);
                foreach (int s2 in new[] { -1, 1 })
                {
                    var g = new MeshBuild().Add(G.Cylinder(0, 5, 60, 16, false, true), Color.white, RZ(s2 * PI / 2) * T(0, -30, 0)).ToMesh("lhBeam");
                    Obj.Mesh(lightBeam, g, bm);
                }
            }
            // tiki torches along the front beach and the sides
            var poleC = Col.Hex("#5a4030");
            var at = new List<Vector2>();
            foreach (float x in new[] { -27f, -15, -4.5f, 4.5f, 15, 27 }) at.Add(new Vector2(x, RZF + 3.2f));
            foreach (int s in new[] { -1, 1 }) foreach (float z in new[] { 2f, 22, 40 }) at.Add(new Vector2(s * (RX + 2.8f), z));
            foreach (var p in at)
            {
                I.Add(G.Cyl6, poleC, T(p.x, 0.65f, p.y) * S(0.07f, 2.2f, 0.07f));
                I.Add(G.Cylinder(0.16f, 0.11f, 0.3f, 8), poleC, T(p.x, 1.85f, p.y));
                torches.Add((Flame(p.x, 2.35f, p.y, 0.6f, 1.1f, flameMat), p.x * 0.37f + p.y * 0.11f));
            }

            Put(I.ToMesh("island"), Mat.Lit(), name: "island");
            Put(F.ToMesh("fronds"), Mat.Lit("#ffffff", twoSided: true), name: "fronds");
        }

        void UpdateIsland(float t)
        {
            seaMat.mainTextureOffset = new Vector2(t * 0.004f, Mathf.Sin(t * 0.3f) * 0.01f);
            float k = 0.5f + 0.5f * Mathf.Sin(t * 0.8f);
            Mat.Opacity(foamMat, 0.18f + k * 0.25f);
            foam.localScale = new Vector3(66 + k * 0.8f, 1, 62 + k * 0.8f);
            lightBeam.localRotation = Conv.Yaw(t * 0.6f);
            boat.localPosition = Conv.P(23.4f, -0.9f + Mathf.Sin(t * 1.1f) * 0.06f, 96);
            boat.localRotation = Conv.Rot(0, 0, Mathf.Sin(t * 0.9f) * 0.04f);
            float fl = 0.9f + Mathf.Sin(t * 11) * 0.07f + Mathf.Sin(t * 27) * 0.05f;
            fire.localScale = new Vector3(1.6f * fl, 2.4f * (2 - fl), 1);
            Mat.Opacity(firePool, 0.7f + (fl - 0.9f) * 2);
            foreach (var (tr, ph) in torches)
            {
                float f = 0.85f + Mathf.Sin(t * 9 + ph) * 0.08f + Mathf.Sin(t * 23 + ph * 2) * 0.05f;
                tr.localScale = new Vector3(0.6f * f, 1.1f * (2 - f), 1);
            }
        }
    }
}
