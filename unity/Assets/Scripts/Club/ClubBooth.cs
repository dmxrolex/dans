// DJ booth, speakers, truss, bar and the light rig (venue.js + stage3d.js).
using System.Collections.Generic;
using UnityEngine;
using G = Zuvo.Shapes;
using static Zuvo.Club.Kit;

namespace Zuvo.Club
{
    public partial class ClubWorld
    {
        // the booth is built at its old size, then scaled by BOOTH around the desk's front-bottom edge
        static readonly Vector3 PIV = new Vector3(0, 1.2f, -2.66f);
        static Vector3 Bs(float x, float y, float z) => PIV + (new Vector3(x, y, z) - PIV) * BOOTH;
        public float DjFloorY = 1.56f, DjZ;

        void BuildBooth()
        {
            Box(B, "#2a3040", 0, 1.38f, -5.0f, 7, 0.36f, 3.2f);
            Box(N2, "#ffffff", 0, 1.4f, -3.4f, 7, 0.05f, 0.06f);
            SolidB(-3.5f, -6.6f, 3.5f, -3.4f);

            var bb = new MeshBuild { Base = T(PIV) * S(BOOTH, BOOTH, BOOTH) * T(-PIV) };
            var bn = new MeshBuild { Base = bb.Base };
            Box(bb, "#161a24", 0, 1.2f + 0.775f, -3.35f, 5.8f, 1.55f, 1.35f);
            Box(bb, "#2a3040", 0, 2.79f, -3.38f, 6.1f, 0.08f, 1.6f);
            Box(bn, "#ffffff", 0, 2.72f, -2.66f, 5.8f, 0.06f, 0.06f);
            foreach (float sx in new[] { -1.75f, 1.75f })
            {
                Box(bb, "#1b1e27", sx, 2.9f, -3.4f, 1.45f, 0.14f, 1.15f);
                Box(bb, "#0d0f16", sx + 0.62f, 2.98f, -3.4f, 0.06f, 0.02f, 0.7f);
                Box(bb, "#e8ecf4", sx + 0.62f, 3.0f, -3.35f, 0.12f, 0.05f, 0.08f);
            }
            Box(bb, "#20232c", 0, 2.91f, -3.4f, 1.0f, 0.16f, 1.15f);
            for (int i = 0; i < 4; i++) for (int j = 0; j < 3; j++)
                    bb.Add(G.Cylinder(0.04f, 0.045f, 0.06f, 10), j == 0 ? "#ff3d7f" : "#d0d6e2", -0.33f + i * 0.22f, 3.02f, -3.82f + j * 0.18f, 0, 0, 0, 1, 1, 1, 0);
            // laptop base + lid (logo towards the crowd)
            Box(bb, "#aab0bc", 2.55f, 2.86f, -3.55f, 0.9f, 0.03f, 0.62f);
            bb.Add(G.Box, "#aab0bc", 2.55f, 3.15f, -3.75f, 0.35f, PI, 0, 0.9f, 0.58f, 0.025f, 0);
            // headphones
            {
                var hp = T(-2.6f, 2.88f, -3.1f) * RX(-PI / 2 + 0.25f) * RZ(0.3f);
                bb.Add(Torus(0.17f, 0.02f, 8, 24, PI), Col.Hex("#1a1c24"), hp);
                foreach (float ex in new[] { -0.17f, 0.17f })
                    bb.Add(G.Cylinder(0.085f, 0.085f, 0.06f, 16), Col.Hex("#1a1c24"), hp * T(ex, 0, 0) * RZ(PI / 2));
            }
            B.Append(bb); N.Append(bn);

            // LED strips, side bars, VU meters and pads: one recolourable mesh
            desk = new Parts();
            desk.B.Base = bb.Base;
            deskLed0 = desk.Count;
            for (int i = 0; i < 112; i++) { int row = i < 56 ? 0 : 1, j = i % 56; desk.Add(G.Box, -2.75f + j * 0.1f, row == 1 ? 1.24f : 2.69f, -2.645f, 0.1f, 0.05f, 0.03f); }
            sideBar0 = desk.Count;
            foreach (float sx in new[] { -2.93f, 2.93f }) for (int i = 0; i < 6; i++) desk.Add(G.Box, sx, 1.98f, -2.75f - i * 0.2f, 0.04f, 1.2f, 0.05f);
            vu0 = desk.Count;
            foreach (float vx in new[] { -0.42f, 0.42f }) for (int i = 0; i < 10; i++) desk.Add(G.Box, vx, 3.0f, -2.95f - i * 0.045f, 0.06f, 0.012f, 0.035f);
            pad0 = desk.Count;
            foreach (float sx in new[] { -1.75f, 1.75f }) for (int r = 0; r < 2; r++) for (int c = 0; c < 4; c++) desk.Add(G.Box, sx - 0.3f + c * 0.2f, 2.985f, -2.93f + r * 0.14f, 0.13f, 0.03f, 0.11f);
            Put(desk.Build("deskLeds"), Solid("#ffffff"), name: "deskLeds");

            // front screen: now playing + spectrum
            frontC = new Canvas(512, 128);
            frontTex = new Texture2D(512, 128, TextureFormat.RGBA32, false, false) { wrapMode = TextureWrapMode.Clamp };
            var p = Bs(0, 1.98f, -2.665f);
            Put(G.Plane(5.3f * BOOTH, 1.25f * BOOTH), Solid("#ffffff", frontTex), p.x, p.y, p.z, name: "frontScreen");
            // the logo plate on the mixer front and the laptop's lid logo
            var plate = new Canvas(256, 64).Fill("#05060a").Rect(0, 0, 256, 64).Font("700 40px \"Lilita One\", Rubik, sans-serif").Align("center").Baseline("middle").Fill("#ff3d7f").Text("MIKA", 128, 34).ToTexture(false);
            p = Bs(0, 2.83f, -2.83f + 0.006f);
            Put(G.Plane(0.62f * BOOTH, 0.15f * BOOTH), Solid("#ffffff", plate), p.x, p.y, p.z, name: "logoPlate");
            var lid = new Canvas(256, 160).Fill("#c9ced8").Rect(0, 0, 256, 160).Font("700 60px \"Lilita One\", Rubik, sans-serif").Align("center").Baseline("middle").Fill("#ff3d7f").Text("CN", 128, 82).ToTexture(false);
            p = Bs(2.55f, 3.15f, -3.75f + 0.02f);
            Put(G.Plane(0.88f * BOOTH, 0.56f * BOOTH), Solid("#ffffff", lid), p.x, p.y, p.z, -0.35f, name: "lidLogo");

            // jog wheels (spin with the tempo) + their screens
            var screen = new Canvas(128, 64).Fill("#04121a").Rect(0, 0, 128, 64).Stroke("#3df5ff").LineWidth(2).Begin();
            for (int i = 0; i < 128; i++) screen.LineTo(i, 32 + Mathf.Sin(i * 0.35f) * Random.value * 18);
            screen.DoStroke().Fill("#ff3d7f").Rect(63, 0, 2, 64);
            var scrMat = Solid("#ffffff", screen.ToTexture(false));
            var plateMat = Mat.Lit("#2b2f3b"); var whiteM = Solid("#ffffff");
            var plateMesh = MeshBuild.Single(G.Cylinder(0.4f, 0.42f, 0.06f, 32));
            var ringMesh = new MeshBuild().Add(Torus(0.4f, 0.025f, 6, 32), Color.white, RX(PI / 2) * Matrix4x4.identity).ToMesh();
            foreach (float sx in new[] { -1.75f, 1.75f })
            {
                p = Bs(sx, 3.0f, -3.3f);
                var jog = Obj.Group(root, p.x, p.y, p.z, "jog").transform;
                jog.localScale = Vector3.one * BOOTH;
                Obj.Mesh(jog, plateMesh, plateMat);
                Obj.Mesh(jog, ringMesh, neon, 0, 0.035f, 0);
                Obj.Mesh(jog, G.MakeBox(0.06f, 0.02f, 0.22f), whiteM, 0, 0.04f, -0.18f);
                jogs.Add(jog);
                p = Bs(sx, 3.06f, -3.85f);
                Put(G.Plane(0.55f * BOOTH, 0.28f * BOOTH), scrMat, p.x, p.y, p.z, -1.1f, name: "deckScreen");
            }
            for (int i = 0; i < 3; i++)
            {
                p = Bs(-0.25f + i * 0.25f, 3.02f, -3.05f);
                var f = Put(G.MakeBox(0.08f * BOOTH, 0.06f * BOOTH, 0.12f * BOOTH), Mat.Lit("#ffffff"), p.x, p.y, p.z, name: "fader").transform;
                faders.Add(f); faderZ.Add(p.z);
            }
            float deskBackZ = PIV.z - 1.52f * BOOTH;
            DjZ = deskBackZ - 0.35f;

            // monitors on stands beside the desk
            foreach (float sx in new[] { -4.85f, 4.85f })
            {
                float y = DjFloorY;
                B.Add(G.Cylinder(0.34f, 0.38f, 0.05f, 20), "#3a4050", sx, y + 0.025f, -4.6f, 0, 0, 0, 1, 1, 1, 0);
                B.Add(G.Cylinder(0.045f, 0.045f, 1.2f, 10), "#3a4050", sx, y + 0.62f, -4.6f, 0, 0, 0, 1, 1, 1, 0);
                Box(B, "#3a4050", sx, y + 1.24f, -4.6f, 0.62f, 0.05f, 0.62f);
                float ry = sx < 0 ? 0.5f : -0.5f;
                var mon = T(sx, y + 1.27f + 0.45f, -4.6f) * RY(ry);
                B.Add(G.Box, Col.Hex("#161a24"), mon * S(0.7f, 0.9f, 0.7f));
                B.Add(G.Cylinder(0.22f, 0.22f, 0.01f, 20), Col.Hex("#2a2e3a"), mon * T(0, -0.08f, 0.355f) * RX(PI / 2));
            }
        }

        void BuildSpeakers()
        {
            spk = new Parts();
            var grille = new Canvas(128, 128).Fill("#0e1018").Rect(0, 0, 128, 128).Fill("#1d2130");
            for (int j = 0; j < 16; j++) for (int i = 0; i < 16; i++) grille.FillCircle(i * 8 + (j % 2) * 4 + 2, j * 8 + 4, 2.2f);
            var grilleMat = Mat.Lit("#ffffff", grille.ToTexture(true), repeat: new Vector2(3, 2));
            var coneMat = Mat.Lit("#2a2e3a", twoSided: true);
            var coneMesh = new MeshBuild().Add(G.Cylinder(0.44f, 0.2f, 0.18f, 24, false, true), "#ffffff", 0, 0, 0, 0, 0, 0, 1, 1, 1, 0)
                                          .Add(G.Cylinder(0.14f, 0.14f, 0.005f, 16), "#11131a", 0, -0.06f, 0, 0, 0, 0, 1, 1, 1, 0).ToMesh("cone");
            var ringGeo = Torus(0.5f, 0.045f, 8, 40);
            foreach (float sx in new[] { -9.4f, 9.4f })
            {
                for (int k = 0; k < 2; k++)
                {
                    float y = 1.2f + 0.6f + k * 1.22f;
                    Box(B, "#161a24", sx, y, -3.4f, 2.4f, 1.2f, 1.5f);
                    foreach (float cx in new[] { -0.55f, 0.55f })
                    {
                        cones.Add(Put(coneMesh, coneMat, sx + cx, y, -3.4f + 0.7f, PI / 2, name: "cone").transform);
                        spkIdx.Add((spk.Add(ringGeo, sx + cx, y, -3.4f + 0.76f, 1, 1, 1), k * 2 + (cx > 0 ? 1 : 0), sx > 0 ? 1 : 0));
                    }
                }
                Box(B, "#161a24", sx, 1.2f + 2.44f + 0.45f, -3.4f, 2.0f, 0.9f, 1.3f);
                Put(G.Plane(1.8f, 0.7f), grilleMat, sx, 1.2f + 2.44f + 0.45f, -3.4f + 0.66f, name: "grille");
            }
            Put(spk.Build("spkRings"), Solid("#ffffff"), name: "spkRings");
            // hanging line arrays
            foreach (float sx in new[] { -11.5f, 11.5f })
                for (int k = 0; k < 6; k++)
                {
                    var m = T(sx, 13.2f - k * 0.46f, -3.1f + k * 0.05f) * RX(-0.06f * k);
                    B.Add(G.Box, Col.Hex("#161a24"), m * S(1.4f, 0.42f, 1.0f));
                    B.Add(G.Box, Col.Hex("#1d2130"), m * T(0, 0, 0.51f) * S(1.3f, 0.3f, 0.01f));
                }
        }

        // ---- lattice truss: 4 chords + zig-zag on every face, LED strip under horizontal spans
        readonly MeshBuild truss = new MeshBuild();
        void Truss(Vector3 A, Vector3 Bp, float size = 0.5f, bool led = true)
        {
            Vector3 dir = Bp - A; float len = dir.magnitude; dir.Normalize();
            Vector3 up = Mathf.Abs(dir.y) > 0.9f ? Vector3.right : Vector3.up;
            Vector3 u = Vector3.Cross(dir, up).normalized * (size / 2), v = Vector3.Cross(dir, u).normalized * (size / 2);
            Vector3[] cs = { u + v, u - v, -u - v, -u + v };
            var col = Col.Hex("#1c2029");
            var cyl = G.Cylinder(1, 1, 1, 5, false, true);
            foreach (var c in cs) truss.Add(cyl, col, Between(A + c, Bp + c, 0.04f));
            if (led && Mathf.Abs(dir.y) < 0.1f)
            {
                Vector3 mid = (A + Bp) / 2;
                TL.Add(G.Box, Color.white, T(mid.x, mid.y - size / 2 - 0.05f, mid.z) * RY(Mathf.Atan2(Bp.x - A.x, Bp.z - A.z)) * S(0.07f, 0.05f, len));
            }
            float step = size * 1.2f; int n = Mathf.Max(1, Mathf.FloorToInt(len / step));
            for (int i = 0; i < n; i++)
            {
                Vector3 p0 = A + dir * (i * step), p1 = A + dir * ((i + 1) * step);
                for (int k = 0; k < 4; k++)
                {
                    Vector3 c0 = cs[k], c1 = cs[(k + 1) % 4];
                    truss.Add(cyl, col, Between(p0 + (i % 2 == 1 ? c0 : c1), p1 + (i % 2 == 1 ? c1 : c0), 0.022f));
                }
            }
        }

        void BuildTruss()
        {
            Truss(new Vector3(-15, 14, -3.5f), new Vector3(15, 14, -3.5f));
            Truss(new Vector3(-12, 12.6f, -9), new Vector3(12, 12.6f, -9));
            foreach (float sx in new[] { -13.6f, 13.6f }) Truss(new Vector3(sx, 14, -3.5f), new Vector3(sx, 14, 16));
            Truss(new Vector3(-13.6f, 14, 16), new Vector3(13.6f, 14, 16));
            Truss(new Vector3(-13.35f, 14, 2.5f), new Vector3(13.35f, 14, 2.5f), 0.4f);
            Truss(new Vector3(0, 14.4f, -3.25f), new Vector3(0, 14.4f, 15.75f), 0.4f);
            Box(B, "#161a24", 0, 13.55f, 2.5f, 0.5f, 0.42f, 0.5f);
            // towers (island.js): the spans stand on them
            foreach (var t in new[] { new Vector3(-13.6f, 16, 14), new Vector3(13.6f, 16, 14), new Vector3(-15, -3.5f, 14), new Vector3(15, -3.5f, 14), new Vector3(-12, -9, 12.6f), new Vector3(12, -9, 12.6f) })
            {
                Truss(new Vector3(t.x, 0, t.y), new Vector3(t.x, t.z, t.y), 0.5f, false);
                Box(B, "#1c2029", t.x, 0.15f, t.y, 1, 0.3f, 1);
                TL.Add(G.Box, Color.white, T(t.x, 0.22f, t.y) * S(1.03f, 0.05f, 1.03f));
                SolidB(t.x - 0.45f, t.y - 0.45f, t.x + 0.45f, t.y + 0.45f);
            }
            Put(truss.ToMesh("truss"), Mat.Lit("#ffffff"), name: "truss");
            // par cans on the side spans
            pars = new Parts();
            foreach (float sx in new[] { -13.6f, 13.6f })
                for (int k = 0; k < 6; k++)
                {
                    B.Add(G.Cylinder(0.18f, 0.24f, 0.42f, 12), "#1a1d26", sx, 13.5f, -1 + k * 3.2f, 0, 0, 0, 1, 1, 1, 0);
                    parIdx.Add((pars.Add(G.Cylinder(0.17f, 0.17f, 0.01f, 12), sx, 13.5f - 0.215f, -1 + k * 3.2f, 1, 1, 1), k));
                }
            Put(pars.Build("pars"), Solid("#ffffff"), name: "parLenses");
        }

        void BuildBar()
        {
            float zf = RZF;
            Box(B, "#161a24", 0, 0.575f, zf - 1.6f, 11, 1.15f, 1.3f);
            SolidB(-5.5f, zf - 2.25f, 5.5f, zf - 0.95f);
            Box(B, "#2a3040", 0, 1.19f, zf - 1.6f, 11.4f, 0.08f, 1.6f);
            Box(N2, "#ffffff", 0, 0.15f, zf - 2.27f, 11, 0.06f, 0.05f);
            Box(B, "#161a24", 0, 2.2f, zf + 0.05f, 11.8f, 4.4f, 0.35f);
            for (int k = 0; k < 2; k++) Box(B, "#2a3040", 0, 2.4f + k * 1.1f, zf - 0.3f, 11, 0.08f, 0.5f);
            var bottles = new MeshBuild();
            for (int i = 0; i < 60; i++)
                bottles.Add(G.Cylinder(0.09f, 0.11f, 0.55f, 8), Col.Hsl(i * 37, 0.8f, 0.6f), -5.2f + (i % 30) * 0.36f, 2.72f + (i / 30) * 1.1f, zf - 0.3f, 0, 0, 0, 1, 1, 1, 0);
            Put(bottles.ToMesh("bottles"), Mat.Unlit("#ffffff", null, fog: false, opacity: 0.85f), name: "bottles");
            var sign = new Canvas(512, 128).Font("700 92px \"Lilita One\", Rubik, sans-serif").Align("center").Baseline("middle")
                .Shadow("#ff3d7f", 30).Fill("#ffd1e4").Text("★ BAR ★", 256, 64).ToTexture(false);
            barSign = Glow("#ffffff", sign, 0.95f);
            Put(G.Plane(6, 1.5f), barSign, 0, 5.4f, zf - 0.1f, 0, PI, name: "barSign");
            for (int i = 0; i < 6; i++)
            {
                float x = -4.5f + i * 1.8f, z = zf - 3.0f;
                B.Add(G.Cylinder(0.32f, 0.32f, 0.1f, 16), "#ff3d7f", x, 0.92f, z, 0, 0, 0, 1, 1, 1, 0);
                B.Add(G.Cyl, "#8d97aa", x, 0.47f, z, 0, 0, 0, 0.05f, 0.85f, 0.05f, 0);
                Circles.Add(new Vector3(x, z, 0.32f));
            }
        }

        // ---- beams, lasers, glow, disco ball
        void BuildLights()
        {
            var beamMesh = new MeshBuild().Add(G.Cylinder(0, 2.6f, 20, 32, false, true), "#ffffff", 0, -10, 0, 0, 0, 0, 1, 1, 1, 0).ToMesh("beam");
            var beamShader = Shader.Find("Zuvo/Beam");
            var headMat = Solid("#ffffff");
            float[] xs = { -11, -6.5f, -2.2f, 2.2f, 6.5f, 11 };
            foreach (float x in xs)
            {
                var g = Obj.Group(root, x, 13.8f, -3.5f, "movingHead").transform;
                var b = Obj.Mesh(g, beamMesh, new Material(beamShader)).GetComponent<Renderer>();
                var h = Obj.Mesh(g, G.Sphere(0.35f, 12, 8), headMat).GetComponent<Renderer>();
                beams.Add((g, b, h));
            }
            var narrow = new MeshBuild().Add(G.Cylinder(0, 0.45f, 26, 16, false, true), "#ffffff", 0, -13, 0, 0, 0, 0, 1, 1, 1, 0).ToMesh("sharpBeam");
            for (int i = 0; i < 8; i++)
            {
                var g = Obj.Group(root, (i - 3.5f) * 2.6f, 12.5f, -9, "sharpBeam").transform;
                sharp.Add((g, Obj.Mesh(g, narrow, new Material(beamShader)).GetComponent<Renderer>()));
            }
            var laserMesh = new MeshBuild().Add(G.Box, "#ffffff", 0, 0, 25, 0, 0, 0, 0.05f, 0.05f, 50, 0).ToMesh("laser");
            var laserMat = Glow("#ffffff");
            for (int i = 0; i < 8; i++) lasers.Add(Put(laserMesh, laserMat, 0, 2.9f, -3.4f, name: "laser").GetComponent<Renderer>());

            var radial = Radial("rgba(255,255,255,1)");
            glowMat = Glow("#bfffe0", radial, 0.5f);
            glow = Put(Obj.Quad, glowMat, 0, 5, -8, name: "glow").transform;
            glow.localScale = new Vector3(22, 14, 1);
            glow.gameObject.AddComponent<Billboard>();

            disco = new DiscoBall(root, new Vector3(0, 10.2f, 2.5f), 13.34f, radial);
        }
    }
}
