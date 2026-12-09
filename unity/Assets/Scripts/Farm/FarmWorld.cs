// The farm island, ported from farmworld.js (three.js version, art pass v2 + animals).
// Layout in three.js-style local coordinates (+z towards the camera at spawn): 15 raised
// beds in the middle, barn left, market right, order board by the path, four pens,
// teleport pad behind you, windmill / pond / trees around. Static scenery is merged
// into a few vertex-coloured meshes; grass and flowers are GPU-instanced.
using System;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using G = Zuvo.Shapes;
using Rnd = UnityEngine.Random;

namespace Zuvo.Farm
{
    public class Crop
    {
        public string id, name, e, col, rar;
        public float min, y, p, c, x;
        public int lvl;
        public bool good;
        public static Crop From(J j) => new Crop
        {
            id = j["id"].Str, name = j["name"].Str, e = j["e"].Str, col = j.Has("col") ? j["col"].Str : "#34c759", rar = j["rar"].Str,
            min = j["min"].Float, y = j.Has("y") ? j["y"].Float : 1, p = j["p"].Float, c = j["c"].Float, x = j["x"].Float,
            lvl = j["lvl"].Int, good = j["good"].Bool,
        };
    }

    public class AnimalDef
    {
        public string id, name, e, feed, prod;
        public int lvl, max, fn, xp;
        public float min, cost0, cost1;
        public static AnimalDef From(J j) => new AnimalDef
        {
            id = j["id"].Str, name = j["name"].Str, e = j["e"].Str, feed = j["feed"].Str, prod = j["prod"].Str,
            lvl = j["lvl"].Int, max = j["max"].Int, fn = j["fn"].Int, xp = j["xp"].Int, min = j["min"].Float,
            cost0 = j["cost"][0].Float, cost1 = j["cost"][1].Float,
        };
    }

    public struct Zone { public float x, z, r; }
    public struct Spot { public float x, y, z; public bool noRing; }

    public class FarmWorld : MonoBehaviour
    {
        public const float FX = 0, FZ = 300;                    // world offset of the farm (three.js coords)
        public const float PLOT = 2.3f, GAP = 0.6f, FIELD_Z = -3;
        public const int COLS = 5, ROWS = 3;
        public static readonly Vector2 SPAWN = new Vector2(0, 9.5f);
        public const float WALK_R = 23;
        const float TAU = Mathf.PI * 2, PI = Mathf.PI;
        static float R(float a, float b) => Rnd.Range(a, b);

        public static Vector2 PlotLocal(int i)
        {
            int c = i % COLS, r = i / COLS;
            return new Vector2((c - (COLS - 1) / 2f) * (PLOT + GAP), FIELD_Z + ((ROWS - 1) / 2f - r) * (PLOT + GAP));
        }
        public static Vector2 PlotWorld(int i) { var p = PlotLocal(i); return new Vector2(FX + p.x, FZ + p.y); }

        // ---- state from the server
        public Func<double> ServerNow = () => Bridge.NowMs;
        public Func<Vector2> MePos;
        public J St;
        public readonly Dictionary<string, Crop> Crops = new Dictionary<string, Crop>();
        public List<AnimalDef> AnimalDefs = new List<AnimalDef>();
        J penState;
        bool penAnimTick;

        // ---- scene parts
        Transform root;
        public Zone BarnZone, MarketZone, BoardZone;
        public Vector3 BarnTop, MarketTop;
        readonly List<Plot> plots = new List<Plot>();
        public readonly Dictionary<string, Pen> Pens = new Dictionary<string, Pen>();
        readonly List<Vector4> circles = new List<Vector4>(); // x, z, r (world)
        readonly List<Vector4> boxes = new List<Vector4>();   // x0, z0, x1, z1 (world)
        readonly List<Renderer> notes = new List<Renderer>();
        Material soilDry, soilWet, cropMat, glowMat;
        Material seaMat, foamMat, runeMat, columnMat, hlMat, ringMat;
        Transform rune, blades, pond, foam, arrow, arrowRing, hl, meShadow;
        Spot? arrowAt;
        readonly List<Transform> clouds = new List<Transform>();
        readonly List<Flyer> butterflies = new List<Flyer>(), birds = new List<Flyer>();
        readonly List<Fx> fx = new List<Fx>();
        Mesh pollenMesh; Vector3[] pollenPos; Vector3[] pollenVerts;
        // instanced grass + flowers
        Mesh tuftMesh, flowerMesh; Material tuftMat, flowerMat;
        readonly List<Matrix4x4[]> tuftBatches = new List<Matrix4x4[]>(), flowerBatches = new List<Matrix4x4[]>();
        readonly List<MaterialPropertyBlock> tuftProps = new List<MaterialPropertyBlock>(), flowerProps = new List<MaterialPropertyBlock>();
        float tick;

        class Plot { public Transform g, plants; public GameObject soil, wild; public MeshFilter pf, gf; public MeshRenderer soilR; public Bubble bubble; public string key = ""; public float pop; public bool ready; public float hideUntil; public float x, z; }
        public class Pen
        {
            public string id; public float X, Z, x0, x1, z0, z1, front, tz;
            public GameObject feed; public Bubble sign; public readonly List<Animal> list = new List<Animal>();
        }
        public class Animal { public Transform m; public Bubble bubble; public float x, y, z, ry, rx, rz, tx, tz, wait, peck, ph; public string st = ""; public bool atTrough; }
        class Flyer { public Transform g, L, R; public float cx, cz, ph, sp, r, h; public Vector3 last; }
        class Fx { public Transform t; public float time, dur; public bool grow; public float y0; public Vector3 basePos; }

        // ================================================================== build
        public void Build()
        {
            root = new GameObject("FarmRoot").transform;
            root.SetParent(transform, false);
            root.localPosition = Conv.P(FX, 0, FZ);
            var B = new MeshBuild();          // static merged scenery
            var W = new MeshBuild();          // static + swaying
            var shadows = new List<Vector3>();
            void SolidC(float x, float z, float r) => circles.Add(new Vector4(FX + x, FZ + z, r));
            void SolidB(float x0, float z0, float x1, float z1) => boxes.Add(new Vector4(FX + Mathf.Min(x0, x1), FZ + Mathf.Min(z0, z1), FX + Mathf.Max(x0, x1), FZ + Mathf.Max(z0, z1)));
            GameObject Put(Geo geo, Material mat, float x, float y, float z, float ry = 0, float rx = 0, float rz = 0) => Obj.Mesh(root, geo, mat, x, y, z, rx, ry, rz);

            // ---- sky, sun, light, fog
            BuildSky();
            RenderSettings.fog = true;
            RenderSettings.fogMode = FogMode.Linear;
            RenderSettings.fogColor = Col.Hex("#d6ecff");
            RenderSettings.fogStartDistance = 55; RenderSettings.fogEndDistance = 170;
            RenderSettings.ambientMode = UnityEngine.Rendering.AmbientMode.Trilight;
            RenderSettings.ambientSkyColor = Col.Hex("#fff6e0") * 0.62f;
            RenderSettings.ambientEquatorColor = Color.Lerp(Col.Hex("#fff6e0"), Col.Hex("#4f7f3c"), 0.5f) * 0.62f;
            RenderSettings.ambientGroundColor = Col.Hex("#4f7f3c") * 0.62f;
            var sunGo = new GameObject("Sun");
            sunGo.transform.SetParent(transform, false);
            var sun = sunGo.AddComponent<Light>();
            sun.type = LightType.Directional; sun.color = Col.Hex("#ffe9c4"); sun.intensity = 0.85f; sun.shadows = LightShadows.None;
            sunGo.transform.rotation = Quaternion.LookRotation(Conv.P(30, -40, -10));
            var sunTex = Blob("rgba(255,250,225,1)", "rgba(255,230,170,0)", 128);
            Sprite(transform, Unlit(sunTex, fog: false), FX - 90, 70, FZ - 160, 46, 46);

            // ---- island: grass top, dirt cliff, beach under a moving sea, foam
            var grass = new Canvas(512, 512).Fill("#69bb4c").Rect(0, 0, 512, 512);
            string[] pc = { "rgba(120,200,90,", "rgba(88,168,64,", "rgba(140,206,96,", "rgba(96,180,70," };
            for (int i = 0; i < 70; i++)
            {
                float x = R(0, 512), y = R(0, 512), r = 30 + R(0, 70);
                grass.FillRadial(x, y, 0, x, y, r, 0, pc[i % 4] + "0.55)", 1, pc[i % 4] + "0)").Rect(x - r, y - r, r * 2, r * 2);
            }
            string[] bl = { "#5aa941", "#7ccc5a", "#62b447", "#8bd468", "#4f9d3a" };
            for (int i = 0; i < 5000; i++) grass.Fill(bl[i % 5]).Rect(R(0, 512), R(0, 512), 1.5f, 3 + R(0, 4));
            Put(G.Ring(0, 30, 72), Mat.Lit("#ffffff", grass.ToTexture(true), repeat: new Vector2(10, 10)), 0, 0, 0, 0, -PI / 2);

            var cliff = new Canvas(256, 64).Fill("#9a6b42").Rect(0, 0, 256, 64).Fill("#5fae45").Rect(0, 0, 256, 10);
            for (int x = 0; x < 256; x += 6) cliff.Rect(x, 8, 4, 4 + R(0, 8));
            for (int i = 0; i < 160; i++) cliff.Fill(Rnd.value < 0.5f ? "#86593a" : "#b07c4e").Rect(R(0, 256), 14 + R(0, 50), 4 + R(0, 6), 2 + R(0, 3));
            Put(G.Cylinder(30, 31, 1.2f, 72, false, true), Mat.Lit("#ffffff", cliff.ToTexture(true), twoSided: true, repeat: new Vector2(16, 1)), 0, -0.6f, 0);
            Put(G.Cylinder(31, 35, 1.3f, 72, false, true), Mat.Lit("#f1d699", twoSided: true), 0, -1.85f, 0);
            var sea = new Canvas(128, 128).Fill("#2f9fd3").Rect(0, 0, 128, 128);
            for (int i = 0; i < 90; i++) sea.Fill(Rnd.value < 0.5f ? "rgba(255,255,255,0.18)" : "rgba(10,90,150,0.25)").Rect(R(0, 128), R(0, 128), 6 + R(0, 14), 1.5f);
            seaMat = Mat.Lit("#ffffff", sea.ToTexture(true), emissive: "#06304a", repeat: new Vector2(60, 60));
            Put(G.Plane(700, 700), seaMat, 0, -2.05f, 0, 0, -PI / 2);
            foamMat = Mat.Unlit("#ffffff", null, opacity: 0.5f, queue: 2990);
            foam = Put(G.Ring(33.4f, 35.2f, 80), foamMat, 0, -2.0f, 0, 0, -PI / 2).transform;
            foreach (var fi in new[] { new[] { -120f, -90, 1.3f }, new[] { 95f, -130, 1.6f }, new[] { 150f, 40, 1 }, new[] { -150f, 60, 0.9f } })
            {
                B.At(fi[0], -2, fi[1], 0, fi[2]);
                B.Add(G.Cyl, "#e8cf92", 0, 0.3f, 0, 0, 0, 0, 14, 1.2f, 14, 0).Add(G.Ico, "#5ea64a", 0, 2, 0, 0, 0, 0, 11, 4, 11, 0);
                for (int k = 0; k < 4; k++) B.Add(G.Ico, "#3f8f3a", R(-7, 7), 5, R(-7, 7), 0, 0, 0, 2.5f, 3.2f, 2.5f);
            }
            B.At();

            // ---- dirt paths (soft-edged decals)
            var pathC = new Canvas(128, 256).FillLinear(0, 0, 128, 0, 0, "rgba(196,150,96,0)", 0.16, "rgba(196,150,96,1)", 0.84, "rgba(196,150,96,1)", 1, "rgba(196,150,96,0)").Rect(0, 0, 128, 256);
            string[] pcol = { "#a97c4c", "#d8b07a", "#8f6a42", "#e2c08e" };
            for (int i = 0; i < 260; i++) pathC.Fill(pcol[i % 4]).Ellipse(128 * (0.18f + R(0, 0.64f)), R(0, 256), 1 + R(0, 3), 1 + R(0, 2)).DoFill();
            var pathTex = pathC.ToTexture(true);
            void Path(float x0, float z0, float x1, float z1, float w = 2.2f)
            {
                float L = Mathf.Sqrt((x1 - x0) * (x1 - x0) + (z1 - z0) * (z1 - z0)) + w * 0.6f;
                var m = Mat.Fade("#ffffff", pathTex, -2, 1, new Vector2(1, L / 4));
                Put(G.Plane(w, L), m, (x0 + x1) / 2, 0.015f, (z0 + z1) / 2, 0, -PI / 2, Mathf.Atan2(x1 - x0, z1 - z0));
            }
            Path(0, 12, 0, 3.4f); Path(-8, 3.7f, 8, 3.7f, 2); Path(-8, 3.7f, -10.6f, 0.4f, 2); Path(8, 3.7f, 10.6f, 0.4f, 2); Path(0, 6.5f, -4.4f, 6.9f, 1.6f);

            // ---- teleport pad: stone ring, glowing runes, a faint light column
            {
                float X = SPAWN.x, Z = SPAWN.y + 1.6f;
                B.Add(G.Cyl, "#b9b2a6", X, 0.07f, Z, 0, 0, 0, 1.75f, 0.14f, 1.75f, 0).Add(G.Cyl, "#8f7cff", X, 0.1f, Z, 0, 0, 0, 1.35f, 0.14f, 1.35f, 0);
                for (int k = 0; k < 10; k++) { float a = k / 10f * TAU; B.Add(G.Box, "#d8d1c4", X + Mathf.Cos(a) * 1.58f, 0.12f, Z + Mathf.Sin(a) * 1.58f, 0, -a, 0, 0.3f, 0.22f, 0.5f); }
                var rc = new Canvas(256, 256).Translate(128, 128).Stroke("#ffffff").LineWidth(5).Shadow("#c9bfff", 12)
                    .Circle(0, 0, 100).DoStroke().Circle(0, 0, 70).DoStroke();
                for (int k = 0; k < 12; k++) rc.Save().Rotate(k / 12f * TAU).Fill("#fff").Rect(-3, -96, 6, 18).Restore();
                runeMat = Mat.Unlit("#b7a8ff", rc.ToTexture(), additive: true);
                rune = Put(G.Plane(2.7f, 2.7f), runeMat, X, 0.19f, Z, 0, -PI / 2).transform;
                var col = new Canvas(4, 64).FillLinear(0, 0, 0, 64, 0, "rgba(255,255,255,0)", 1, "rgba(255,255,255,0.7)").Rect(0, 0, 4, 64);
                columnMat = Mat.Unlit("#a596ff", col.ToTexture(false, false), additive: true, opacity: 0.35f);
                Put(G.Cylinder(1.25f, 1.3f, 3.2f, 32, false, true), columnMat, X, 1.75f, Z);
            }

            // ---- field: raised wooden beds
            var wood = new Canvas(256, 64).Fill("#9b6a3c").Rect(0, 0, 256, 64);
            for (int i = 0; i < 26; i++)
            {
                float y = R(0, 64);
                wood.Stroke(Rnd.value < 0.5f ? "rgba(90,55,25,0.45)" : "rgba(200,150,100,0.35)").LineWidth(1 + R(0, 1.5f)).Begin().MoveTo(0, y)
                    .Bezier(256 * 0.3f, y + R(-6, 6), 256 * 0.6f, y + R(-6, 6), 256, y + R(-4, 4)).DoStroke();
            }
            wood.Fill("rgba(60,35,15,0.5)").Rect(0, 0, 256, 3).Rect(0, 61, 256, 3);
            foreach (float x in new[] { 14f, 238f }) wood.Fill("#5a5a5a").FillCircle(x, 32, 3);
            var woodMat = Mat.Lit("#ffffff", wood.ToTexture());
            var soil = new Canvas(128, 128).Fill("#6e4526").Rect(0, 0, 128, 128);
            string[] sc = { "#5a3519", "#82552f", "#4b2c14", "#91623a" };
            for (int i = 0; i < 700; i++) soil.Fill(sc[i % 4]).FillCircle(R(0, 128), R(0, 128), 0.6f + R(0, 1.8f));
            var soilTex = soil.ToTexture(true);
            soilDry = Mat.Lit("#d9c2a8", soilTex, repeat: new Vector2(2, 2));
            soilWet = Mat.Lit("#8c7563", soilTex, repeat: new Vector2(2, 2));
            var wildMat = Mat.Lit("#4e9a3a");
            var ridge = G.Cylinder(0.34f, 0.34f, PLOT - 0.25f, 10, true, false, PI)
                .Map(v => new Vector3(-v.y, v.x * 0.55f, v.z)); // a half cylinder lying along x, bulging up
            var sb = new MeshBuild();
            sb.Add(G.Box, "#ffffff", 0, 0.1f, 0, 0, 0, 0, PLOT - 0.1f, 0.2f, PLOT - 0.1f, 0);
            foreach (float z in new[] { -0.62f, 0f, 0.62f }) sb.Add(ridge, "#ffffff", 0, 0.2f, z, 0, 0, 0, 1, 1, 1, 0);
            var soilMesh = sb.ToMesh("soil");
            var wildMesh = MeshBuild.Single(G.Box, "#ffffff", PLOT - 0.1f, 0.2f, PLOT - 0.1f);
            var weeds = new MeshBuild();
            string[] wc = { "#3d8a2e", "#5fae45", "#79c25a" };
            for (int k = 0; k < 14; k++) { float x = R(-0.95f, 0.95f), z = R(-0.95f, 0.95f); for (int j = 0; j < 3; j++) weeds.Add(G.Blade, wc[j], x, 0.2f, z, 0, R(0, TAU), R(-0.3f, 0.3f), 0.12f, R(0.25f, 0.5f), 1); }
            for (int k = 0; k < 3; k++) weeds.Add(G.Dodec, "#9aa0a8", R(-0.8f, 0.8f), 0.22f, R(-0.8f, 0.8f), 0, 0, 0, 0.09f);
            var weedMesh = weeds.ToMesh("weeds");
            var weedMat = Mat.Lit("#ffffff", null, 0.9f, true);
            cropMat = Mat.Lit("#ffffff", null, 0.09f);
            glowMat = Mat.Unlit("#ffffff", null, opaque: true, wind: 0.09f, twoSided: false);
            const float plankH = 0.34f, plankT = 0.12f;
            for (int i = 0; i < COLS * ROWS; i++)
            {
                var p = PlotLocal(i);
                var g = Obj.Group(root, p.x, 0, p.y, "plot " + i).transform;
                float half = PLOT / 2 + plankT / 2;
                foreach (var e in new[] { new[] { PLOT + plankT * 2, plankT, 0, half }, new[] { PLOT + plankT * 2, plankT, 0, -half }, new[] { plankT, PLOT, half, 0 }, new[] { plankT, PLOT, -half, 0 } })
                    Obj.Mesh(g, G.MakeBox(e[0], plankH, e[1]), woodMat, e[2], plankH / 2, e[3]);
                foreach (int sx in new[] { -1, 1 }) foreach (int sz in new[] { -1, 1 }) B.Add(G.Box, "#7a5030", p.x + sx * half, 0.21f, p.y + sz * half, 0, 0, 0, 0.2f, 0.42f, 0.2f);
                var soilGo = Obj.Mesh(g, soilMesh, soilDry, name: "soil");
                var wild = Obj.Group(g, name: "wild");
                Obj.Mesh(wild.transform, wildMesh, wildMat); Obj.Mesh(wild.transform, weedMesh, weedMat);
                var plants = Obj.Group(g, 0, 0.2f, 0, "plants").transform;
                var pf = Obj.Mesh(plants, (Mesh)null, cropMat, name: "crop").GetComponent<MeshFilter>();
                var gf = Obj.Mesh(plants, (Mesh)null, glowMat, name: "glow").GetComponent<MeshFilter>();
                var bubble = new Bubble(g, 0, 1.9f, 0);
                shadows.Add(new Vector3(p.x, p.y, 1.9f));
                plots.Add(new Plot { g = g, soil = soilGo, soilR = soilGo.GetComponent<MeshRenderer>(), wild = wild, plants = plants, pf = pf, gf = gf, bubble = bubble, x = p.x, z = p.y });
            }
            var hlc = new Canvas(256, 256).Stroke("#fff6c8").LineWidth(14).Shadow("#ffd84a", 26).StrokeRRect(26, 26, 204, 204, 30).DoStroke();
            hlMat = Mat.Unlit("#ffffff", hlc.ToTexture(), additive: true);
            hl = Put(G.Plane(PLOT + 0.9f, PLOT + 0.9f), hlMat, 0, 0.37f, 0, 0, -PI / 2).transform;
            hl.gameObject.SetActive(false);

            // ---- barn (left), door faces +x
            {
                float X = -14, Z = -1.5f;
                var plank = new Canvas(256, 256).Fill("#c23f2c").Rect(0, 0, 256, 256);
                for (int x = 0; x < 256; x += 21) plank.Fill("rgba(70,10,5,0.55)").Rect(x, 0, 2, 256).Fill("rgba(255,140,120,0.12)").Rect(x + 3, 0, 5, 256);
                for (int i = 0; i < 60; i++) plank.Fill("rgba(80,20,10,0.15)").Rect(R(0, 256), R(0, 256), 2, 10 + R(0, 30));
                var red = Mat.Lit("#ffffff", plank.ToTexture(true), repeat: new Vector2(2, 1));
                const string white = "#f6f1e7";
                Put(G.MakeBox(6, 4, 7), red, X, 2, Z);
                var sh = new Canvas(128, 128).Fill("#5a3a32").Rect(0, 0, 128, 128);
                for (int r = 0; r < 8; r++) for (int c = 0; c < 6; c++) sh.Fill((r + c) % 3 != 0 ? "#6e463c" : "#7d5246").Rect(c * 22 + (r % 2 == 1 ? 11 : 0), r * 16, 20, 14);
                var roofMat = Mat.Lit("#ffffff", sh.ToTexture(true), repeat: new Vector2(3, 4));
                foreach (int s in new[] { -1, 1 }) Put(G.MakeBox(3.75f, 0.25f, 7.7f), roofMat, X + s * 1.55f, 4.75f, Z, 0, 0, s * -0.62f);
                var gable = G.Polygon(new Vector2(-3, 0), new Vector2(3, 0), new Vector2(0, 2.1f));
                foreach (int s in new[] { -1, 1 }) Put(gable, Mat.Lit("#b93a29", twoSided: true), X, 4, Z + s * 3.501f, s < 0 ? PI : 0);
                B.Add(G.Box, "#7d2116", X + 3.02f, 1.4f, Z, 0, 0, 0, 0.1f, 2.8f, 2.6f, 0);
                foreach (int s in new[] { -1, 1 }) B.Add(G.Box, white, X + 3.09f, 1.4f, Z, s * 0.82f, 0, 0, 0.06f, 3.5f, 0.16f, 0);
                B.Add(G.Box, white, X + 3.08f, 2.85f, Z, 0, 0, 0, 0.08f, 0.18f, 2.9f, 0).Add(G.Box, white, X + 3.08f, 0.05f, Z, 0, 0, 0, 0.08f, 0.18f, 2.9f, 0);
                foreach (int s in new[] { -1, 1 }) B.Add(G.Box, white, X + 3.08f, 1.45f, Z + s * 1.36f, 0, 0, 0, 0.08f, 2.9f, 0.18f, 0);
                B.Add(G.Box, "#2b1d16", X + 3.02f, 3.4f, Z, 0, 0, 0, 0.1f, 0.9f, 0.9f, 0).Add(G.Box, white, X + 3.06f, 3.4f, Z, 0, 0, 0, 0.06f, 1.05f, 0.1f, 0).Add(G.Box, white, X + 3.06f, 3.4f, Z, 0, 0, 0, 0.06f, 0.1f, 1.05f, 0);
                B.Add(G.Cyl, "#3a3a3a", X, 6.6f, Z, 0, 0, 0, 0.04f, 1.2f, 0.04f, 0).Add(G.Cone4, "#3a3a3a", X, 6.9f, Z, 0, 0, PI / 2, 0.08f, 0.7f, 0.08f, 0);
                SolidB(X - 3, Z - 3.5f, X + 3, Z + 3.5f);
                foreach (var hb in new[] { new[] { 4f, -2.7f, 0.42f }, new[] { 4.95f, -2.5f, 0.42f }, new[] { 4.45f, -2.6f, 1.2f }, new[] { 3.9f, 2.7f, 0.42f } })
                { B.Add(G.Cyl, "#e6c25c", X + hb[0], hb[2], Z + hb[1], 0, 0, PI / 2, 0.42f, 0.95f, 0.42f); B.Add(G.Cyl, "#c9a443", X + hb[0], hb[2], Z + hb[1], 0, 0, PI / 2, 0.43f, 0.08f, 0.43f, 0); }
                foreach (var cb in new[] { new[] { 4.7f, 2.4f }, new[] { 4.7f, 3.2f } }) B.Add(G.Box, "#a47447", X + cb[0], 0.32f, Z + cb[1], 0, 0.3f, 0, 0.64f, 0.64f, 0.64f);
                SolidC(X + 4.45f, Z - 2.6f, 0.9f); SolidC(X + 4.4f, Z + 2.7f, 0.8f);
                Sign("BARN", "#ffffff", "#c8412f", X + 3.2f, 4.65f, Z, PI / 2, 2.4f);
                shadows.Add(new Vector3(X, Z, 6)); shadows.Add(new Vector3(X + 4.5f, Z - 2.6f, 1.4f));
                BarnZone = new Zone { x = FX + X + 4.4f, z = FZ + Z, r = 1.8f };
                BarnTop = new Vector3(FX + X + 3.4f, 5.8f, FZ + Z);
            }

            // ---- market stall (right)
            {
                float X = 14, Z = -1.5f;
                const string wd = "#9a6a3f";
                Put(G.MakeBox(4.4f, 1, 1.4f), woodMat, X, 0.5f, Z);
                B.Add(G.Box, "#d9b98a", X, 1.05f, Z, 0, 0, 0, 4.6f, 0.1f, 1.6f, 0);
                foreach (int s in new[] { -1, 1 }) foreach (int t in new[] { -1, 1 }) B.Add(G.Cyl, wd, X + s * 2.1f, 1.5f, Z + t * 0.6f - 0.3f, 0, 0, 0, 0.07f, 3, 0.07f, 0);
                var stripe = new Canvas(256, 64);
                for (int i = 0; i < 8; i++) stripe.Fill(i % 2 == 1 ? "#fff8ec" : "#ff5a5f").Rect(i * 32, 0, 32, 64);
                Put(G.MakeBox(4.8f, 0.08f, 2.2f), Mat.Lit("#ffffff", stripe.ToTexture()), X, 3.0f, Z - 0.1f, 0, -0.25f);
                var halfCyl = G.Cylinder(0.3f, 0.3f, 0.06f, 12, true, false, PI);
                for (int i = 0; i < 8; i++) B.Add(halfCyl, i % 2 == 1 ? "#fff8ec" : "#ff5a5f", X - 2.1f + i * 0.6f, 2.72f, Z + 1.0f, PI / 2, 0, 0, 1, 1, 1, 0);
                var fruit = new[] { ("#ff3b30", 0.13f), ("#ff9500", 0.15f), ("#ffd23a", 0.12f), ("#34c759", 0.14f) };
                for (int k = 0; k < fruit.Length; k++)
                {
                    float cx = X - 1.6f + k * 1.05f;
                    B.Add(G.Box, wd, cx, 1.25f, Z, 0, 0, 0, 0.85f, 0.3f, 0.7f);
                    for (int j = 0; j < 8; j++) B.Add(G.Ball, fruit[k].Item1, cx + ((j % 3) - 1) * 0.24f, 1.45f + (j > 5 ? 0.12f : 0), Z + (j / 3 - 0.8f) * 0.2f, 0, 0, 0, fruit[k].Item2);
                }
                foreach (var cr in new[] { new[] { -2.9f, 1.2f, 0.6f }, new[] { -2.9f, 1.9f, 0.5f }, new[] { 2.9f, 1.4f, 0.6f } }) B.Add(G.Box, "#b07c4e", X + cr[0], cr[2] / 2, Z + cr[1], 0, 0.4f, 0, cr[2]);
                B.Add(G.Cyl, "#3f7fd9", X + 2.9f, 0.95f, Z + 1.4f, 0, 0, 0, 0.25f, 0.1f, 0.25f);
                SolidB(X - 2.3f, Z - 0.8f, X + 2.3f, Z + 0.8f); SolidC(X - 2.9f, Z + 1.5f, 0.6f); SolidC(X + 2.9f, Z + 1.4f, 0.5f);
                Sign("MARKET", "#ffffff", "#ff5a5f", X, 3.75f, Z + 0.4f, 0, 2.6f);
                shadows.Add(new Vector3(X, Z, 5.5f));
                MarketZone = new Zone { x = FX + X - 0.2f, z = FZ + Z + 2.1f, r = 1.9f };
                MarketTop = new Vector3(FX + X, 4.6f, FZ + Z);
            }

            // ---- order board (by the path, left of spawn)
            {
                float X = -5.4f, Z = 7.1f, Rt = 0.35f, cs = Mathf.Cos(Rt), sn = Mathf.Sin(Rt);
                Vector2 Lp(float dx, float dz) => new Vector2(X + dx * cs + dz * sn, Z - dx * sn + dz * cs);
                foreach (int s in new[] { -1, 1 }) { var q = Lp(s * 1.15f, 0); B.Add(G.Box, "#7a5030", q.x, 1.1f, q.y, 0, Rt, 0, 0.16f, 2.2f, 0.16f); }
                { var q = Lp(0, 0.02f); B.Add(G.Box, "#a8774a", q.x, 1.35f, q.y, 0, Rt, 0, 2.3f, 1.35f, 0.1f); B.Add(G.Box, "#6a4428", q.x, 2.1f, q.y, 0, Rt, 0, 2.6f, 0.14f, 0.42f); }
                for (int k = 0; k < 3; k++)
                {
                    var q = Lp(-0.72f + k * 0.72f, 0.09f);
                    var n = Put(G.Plane(0.56f, 0.72f), Mat.Lit("#fff8e8", twoSided: true), q.x, 1.32f, q.y, Rt, 0, (k - 1) * 0.06f);
                    notes.Add(n.GetComponent<Renderer>());
                    var pin = Lp(-0.72f + k * 0.72f, 0.13f);
                    B.Add(G.Ball, "#ff453a", pin.x, 1.62f, pin.y, 0, 0, 0, 0.05f, 0.05f, 0.05f, 0);
                }
                var sp = Lp(0, 0.12f);
                Sign("ORDERS", "#ffffff", "#2f8de4", sp.x, 2.45f, sp.y, Rt, 1.7f);
                { var a = Lp(-1.15f, 0); var c = Lp(1.15f, 0); SolidC(a.x, a.y, 0.25f); SolidC(c.x, c.y, 0.25f); SolidB(Mathf.Min(a.x, c.x), Mathf.Min(a.y, c.y) - 0.05f, Mathf.Max(a.x, c.x), Mathf.Max(a.y, c.y) + 0.05f); }
                var zq = Lp(0, 1.4f);
                BoardZone = new Zone { x = FX + zq.x, z = FZ + zq.y, r = 1.3f };
                shadows.Add(new Vector3(X, Z, 2.8f));
            }

            // ---- animal pens
            var dirtMat = Mat.Fade("#ffffff", pathTex, -1, 0.55f);
            foreach (var ps in PEN_SPOTS)
            {
                string id = ps.Item1; float X = ps.Item2, Z = ps.Item3, w = ps.Item4, d = ps.Item5;
                float x0 = X - w / 2, x1 = X + w / 2, z0 = Z - d / 2, z1 = Z + d / 2, front = Z > 0 ? z0 : z1;
                void Run(float ax, float az, float bx, float bz)
                {
                    float L = Mathf.Sqrt((bx - ax) * (bx - ax) + (bz - az) * (bz - az)); int n = Mathf.Max(1, Mathf.RoundToInt(L / 1.1f)); float ry = -Mathf.Atan2(bz - az, bx - ax);
                    for (int i = 0; i <= n; i++) B.Add(G.Box, "#a8774a", ax + (bx - ax) * i / n, 0.4f, az + (bz - az) * i / n, 0, 0, 0, 0.14f, 0.8f, 0.14f);
                    foreach (float y in new[] { 0.28f, 0.58f }) B.Add(G.Box, "#c99a63", (ax + bx) / 2, y, (az + bz) / 2, 0, ry, 0, L, 0.09f, 0.06f, 0);
                }
                Run(x0, z0, x1, z0); Run(x0, z1, x1, z1); Run(x0, z0, x0, z1); Run(x1, z0, x1, z1);
                SolidB(x0 - 0.1f, z0 - 0.1f, x1 + 0.1f, z1 + 0.1f);
                float tz = front + (Z > 0 ? 0.55f : -0.55f);
                B.Add(G.Box, "#7a5030", X, 0.2f, tz, 0, 0, 0, 1.6f, 0.3f, 0.5f).Add(G.Box, "#5a3a20", X, 0.33f, tz, 0, 0, 0, 1.4f, 0.06f, 0.34f, 0);
                var feed = Obj.Mesh(root, MeshBuild.Single(G.Box, "#ffffff", 1.36f, 0.08f, 0.3f), Mat.Lit(FarmArt.FeedCol[id]), X, 0.34f, tz, name: "feed " + id);
                feed.SetActive(false);
                Put(G.Plane(w - 0.4f, d - 0.4f), dirtMat, X, 0.012f, Z, 0, -PI / 2);
                if (id == "chicken")
                {
                    float cx = x0 + 1.2f, cz = Z - (Z > 0 ? -0.6f : 0.6f);
                    B.Add(G.Box, "#e7d3a8", cx, 0.8f, cz, 0, 0, 0, 1.5f, 1.0f, 1.2f).Add(G.Box, "#b5452f", cx, 1.42f, cz, 0, 0, 0, 1.8f, 0.26f, 1.5f).Add(G.Box, "#3b2a1e", cx + 0.76f, 0.65f, cz, 0, 0, 0, 0.05f, 0.45f, 0.4f, 0);
                    foreach (var lg in new[] { new[] { -0.6f, -0.45f }, new[] { 0.6f, -0.45f }, new[] { -0.6f, 0.45f }, new[] { 0.6f, 0.45f } }) B.Add(G.Box, "#7a5030", cx + lg[0], 0.15f, cz + lg[1], 0, 0, 0, 0.1f, 0.3f, 0.1f, 0);
                    shadows.Add(new Vector3(cx, cz, 2.2f));
                }
                else if (id == "cow") B.Add(G.Ico, "#e6c25c", x1 - 0.9f, 0.3f, Z, 0, 0, 0, 0.7f, 0.45f, 0.6f);
                else if (id == "pig")
                {
                    var mud = Put(G.Ring(0, 1, 20), Mat.Lit("#6b4a2e"), X + 0.8f, 0.02f, Z + 0.3f, 0, -PI / 2);
                    mud.transform.localScale = new Vector3(1.2f, 0.8f, 1);
                }
                var sign = new Bubble(root, X, 1.5f, front) { BaseScale = 1.5f };
                Pens[id] = new Pen { id = id, X = X, Z = Z, x0 = x0, x1 = x1, z0 = z0, z1 = z1, front = front, tz = tz, feed = feed, sign = sign };
            }

            // ---- windmill (back left)
            {
                float X = -9, Z = -13;
                var stone = new Canvas(128, 256).Fill("#efe4d0").Rect(0, 0, 128, 256);
                for (int r = 0; r < 16; r++) for (int c = 0; c < 5; c++) stone.Fill((r * 3 + c) % 4 != 0 ? "#e5d7bd" : "#f6eddc").Rect(c * 26 + (r % 2 == 1 ? 13 : 0), r * 16 + 1, 24, 14);
                Put(G.Cylinder(1.1f, 1.6f, 6, 12), Mat.Lit("#ffffff", stone.ToTexture(true), repeat: new Vector2(3, 1)), X, 3, Z);
                B.Add(G.Cone, "#7a4a3a", X, 6.8f, Z, 0, 0, 0, 1.55f, 1.7f, 1.55f, 0).Add(G.Box, "#5a3a2a", X, 0.75f, Z + 1.5f, 0, 0, 0, 0.8f, 1.5f, 0.1f, 0).Add(G.Box, "#3a2a20", X, 3.8f, Z + 1.28f, 0, 0, 0, 0.5f, 0.6f, 0.1f, 0);
                var sail = new Canvas(64, 256).Fill("#fbf6ec").Rect(8, 0, 56, 256).Stroke("#8a6a4a").LineWidth(4).StrokeRect(8, 2, 54, 252);
                for (int y = 0; y < 256; y += 32) sail.Begin().MoveTo(8, y).LineTo(64, y).DoStroke();
                sail.Fill("#6a4a2a").Rect(0, 0, 8, 256);
                var hub = Obj.Group(transform, FX + X, 5.6f, FZ + Z + 1.3f, "windmill hub").transform;
                var sailMat = Mat.Lit("#ffffff", sail.ToTexture(), twoSided: true);
                for (int i = 0; i < 4; i++)
                {
                    var arm = new GameObject("arm").transform;
                    arm.SetParent(hub, false);
                    arm.localRotation = Conv.Rot(0, 0, i * PI / 2);
                    Obj.Mesh(arm, G.Plane(0.75f, 3.7f), sailMat, 0.3f, 2.0f, 0);
                }
                Obj.Mesh(hub, G.Sphere(0.25f, 10, 8), Mat.Lit("#5a3a2a"));
                blades = hub;
                SolidC(X, Z, 1.7f);
                shadows.Add(new Vector3(X, Z, 4));
            }

            // ---- pond (back right) with reeds and lily pads
            {
                float X = 10, Z = -13;
                var pt = new Canvas(128, 128).FillRadial(64, 64, 10, 64, 64, 64, 0, "#2b8fc7", 0.8, "#4fc3f7", 1, "#8fdcf0").Rect(0, 0, 128, 128);
                for (int i = 0; i < 40; i++) { float x = R(0, 128), y = R(0, 128); pt.Stroke("rgba(255,255,255,0.35)").LineWidth(1.2f).Begin().MoveTo(x, y).LineTo(x + 6 + R(0, 8), y).DoStroke(); }
                pond = Put(G.Ring(0, 3.2f, 40), Mat.Lit("#ffffff", pt.ToTexture(), emissive: "#06344d"), X, 0.03f, Z, 0, -PI / 2).transform;
                string[] rc = { "#9aa3ad", "#b5bcc4", "#878f99" };
                for (int i = 0; i < 18; i++) { float a = i / 18f * TAU; B.Add(G.Dodec, rc[i % 3], X + Mathf.Cos(a) * 3.35f, 0.12f, Z + Mathf.Sin(a) * 3.35f, R(0, 3), R(0, 3), 0, R(0.3f, 0.45f)); }
                foreach (var lp in new[] { new[] { -1f, 0.5f }, new[] { 0.8f, -1f }, new[] { 1.4f, 0.9f } }) B.Add(G.Cyl, "#3fae4a", X + lp[0], 0.06f, Z + lp[1], 0, 0, 0, 0.38f, 0.02f, 0.38f);
                B.Add(G.Ball, "#ff7eb6", X + 1.4f, 0.12f, Z + 0.9f, 0, 0, 0, 0.1f, 0.07f, 0.1f);
                for (int k = 0; k < 22; k++)
                {
                    float a = R(0.6f, 2.4f), r = R(2.7f, 3.1f);
                    W.Add(G.Cyl6, "#5c9c3c", X + Mathf.Cos(a) * r, 0.5f, Z + Mathf.Sin(a) * r, 0, 0, R(-0.1f, 0.1f), 0.025f, R(0.8f, 1.3f), 0.025f);
                    if (k % 3 == 0) W.Add(G.Cyl6, "#7a4a2a", X + Mathf.Cos(a) * r, 1.05f, Z + Mathf.Sin(a) * r, 0, 0, 0, 0.05f, 0.22f, 0.05f);
                }
                SolidC(X, Z, 3.3f);
            }

            // ---- trees (two kinds), bushes, rocks
            void Tree(float x, float z, float s, int kind)
            {
                B.Add(G.Cyl, "#7a5232", x, 0.8f * s, z, 0, 0, 0, 0.22f * s, 1.6f * s, 0.3f * s);
                if (kind == 0)
                {
                    B.Add(G.Ico, "#3f9e3a", x, 2.3f * s, z, 0, R(0, 3), 0, 1.35f * s).Add(G.Ico, "#58b84a", x + 0.55f * s, 2.95f * s, z + 0.2f * s, 0, 0, 0, 0.95f * s).Add(G.Ico, "#4aa842", x - 0.6f * s, 2.7f * s, z - 0.3f * s, 0, 0, 0, 0.8f * s);
                    if (Rnd.value < 0.5f) for (int k = 0; k < 6; k++) { float a = R(0, TAU); B.Add(G.Ball, "#ff4a3d", x + Mathf.Cos(a) * 1.25f * s, 2.2f * s + R(-0.4f, 0.5f), z + Mathf.Sin(a) * 1.25f * s, 0, 0, 0, 0.1f * s); }
                }
                else
                {
                    string[] tc = { "#2f7d3a", "#3a8f43", "#46a04c" };
                    for (int k = 0; k < 3; k++) B.Add(G.Cone, tc[k], x, (1.9f + k * 0.85f) * s, z, 0, R(0, 3), 0, (1.45f - k * 0.38f) * s, 1.4f * s, (1.45f - k * 0.38f) * s);
                }
                SolidC(x, z, 0.45f * s);
                shadows.Add(new Vector3(x, z, 2.8f * s));
            }
            foreach (var t in new[] { new[] { -19f, -10, 1.2f, 0 }, new[] { -21f, 4, 1, 1 }, new[] { -18f, 13, 1.3f, 0 }, new[] { 22f, -12, 1.1f, 1 }, new[] { 21f, 5, 1.2f, 0 }, new[] { 18f, 12, 1, 1 }, new[] { -3f, -17, 1.1f, 0 }, new[] { 3.5f, -18, 1.3f, 1 }, new[] { -14f, -17, 0.9f, 1 }, new[] { 15f, -18, 1, 0 }, new[] { -24f, -3, 1.1f, 1 }, new[] { 24f, -2, 1, 1 }, new[] { -8f, 18, 1, 0 }, new[] { 9f, 19, 1.1f, 1 }, new[] { -22f, 12, 0.9f, 1 }, new[] { 23f, 13, 0.9f, 0 } })
                Tree(t[0], t[1], t[2], (int)t[3]);
            string[] bc = { "#3f9a37", "#4fae42", "#5cbc4c" };
            void Bush(float x, float z, float s) { for (int k = 0; k < 3; k++) W.Add(G.Ico, bc[k], x + R(-0.4f, 0.4f) * s, 0.35f * s, z + R(-0.4f, 0.4f) * s, 0, R(0, 3), 0, R(0.45f, 0.65f) * s); shadows.Add(new Vector3(x, z, 1.6f * s)); }
            for (int i = 0; i < 26; i++) { float a = R(0, TAU), r = R(24.5f, 28.5f); Bush(Mathf.Cos(a) * r, Mathf.Sin(a) * r, R(0.8f, 1.4f)); }
            foreach (var bp in new[] { new[] { -17.5f, -3.5f }, new[] { 17.8f, 2.6f }, new[] { -6f, -16 }, new[] { 6f, 15.5f }, new[] { -16f, 6 } }) Bush(bp[0], bp[1], 1);
            string[] rk = { "#9aa3ad", "#b2b8bf", "#878f99" };
            for (int i = 0; i < 22; i++) { float a = i / 22f * TAU + R(-0.1f, 0.1f); B.Add(G.Dodec, rk[i % 3], Mathf.Cos(a) * 28.6f, 0.15f, Mathf.Sin(a) * 28.6f, R(0, 3), R(0, 3), 0, R(0.5f, 1)); }

            // fence around the field
            const string fenceCol = "#f2e6d0";
            void FenceRun(float x0, float z0, float x1, float z1)
            {
                float L = Mathf.Sqrt((x1 - x0) * (x1 - x0) + (z1 - z0) * (z1 - z0)); int n = Mathf.Max(1, Mathf.RoundToInt(L / 1.2f)); float ry = -Mathf.Atan2(z1 - z0, x1 - x0);
                for (int i = 0; i <= n; i++) { float x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n; B.Add(G.Box, fenceCol, x, 0.42f, z, 0, 0, 0, 0.13f, 0.84f, 0.13f).Add(G.Cone4, fenceCol, x, 0.9f, z, 0, PI / 4, 0, 0.1f, 0.14f, 0.1f, 0); }
                foreach (float y in new[] { 0.32f, 0.62f }) B.Add(G.Box, fenceCol, (x0 + x1) / 2, y, (z0 + z1) / 2, 0, ry, 0, L, 0.08f, 0.05f, 0);
            }
            float fx = (COLS * (PLOT + GAP)) / 2 + 0.3f, fz0 = FIELD_Z - (ROWS * (PLOT + GAP)) / 2 - 0.3f;
            FenceRun(-fx, fz0, fx, fz0); FenceRun(-fx, fz0, -fx, FIELD_Z + 3.2f); FenceRun(fx, fz0, fx, FIELD_Z + 3.2f);
            SolidB(-fx - 0.1f, fz0 - 0.1f, fx + 0.1f, fz0 + 0.1f); SolidB(-fx - 0.1f, fz0, -fx + 0.1f, FIELD_Z + 3.2f); SolidB(fx - 0.1f, fz0, fx + 0.1f, FIELD_Z + 3.2f);
            {   // scarecrow
                float X = fx - 0.9f, Z = fz0 + 0.9f;
                B.Add(G.Box, "#7a5232", X, 1, Z, 0, 0, 0, 0.1f, 2, 0.1f).Add(G.Box, "#7a5232", X, 1.45f, Z, 0, 0, 0, 1.4f, 0.08f, 0.08f).Add(G.Box, "#4a78c8", X, 1.3f, Z, 0, 0, 0, 0.6f, 0.7f, 0.3f)
                 .Add(G.Box, "#e05a3a", X, 1.3f, Z + 0.16f, 0, 0, 0, 0.18f, 0.18f, 0.02f).Add(G.Ball, "#e8c48a", X, 1.9f, Z, 0, 0, 0, 0.24f).Add(G.Cone, "#d9b45a", X, 2.15f, Z, 0, 0, 0, 0.45f, 0.35f, 0.45f).Add(G.Cyl, "#d9b45a", X, 2.02f, Z, 0, 0, 0, 0.55f, 0.03f, 0.55f);
                foreach (int s in new[] { -1, 1 }) B.Add(G.Cone, "#e6c25c", X + s * 0.75f, 1.4f, Z, 0, 0, s * PI / 2, 0.08f, 0.2f, 0.08f, 0);
            }
            {   // bunting over the market
                string[] cols = { "#ff5a5f", "#ffcc00", "#34c759", "#0a84ff", "#bf5af2", "#ff9500" };
                float x0 = 11.9f, y0 = 3.2f, z0 = -0.9f, x1 = 16.1f, y1 = 3.2f, z1 = -0.9f; int n = 9;
                for (int i = 0; i < n; i++)
                {
                    float u = (i + 0.5f) / n, sag = Mathf.Sin(u * PI) * 0.5f;
                    B.Add(G.Cone4, cols[i % cols.Length], x0 + (x1 - x0) * u, y0 + (y1 - y0) * u - sag - 0.16f, z0 + (z1 - z0) * u, PI, Mathf.Atan2(x1 - x0, z1 - z0) + PI / 4, 0, 0.16f, 0.32f, 0.03f, 0);
                }
            }

            // ---- merged scenery
            Obj.Mesh(root, B.ToMesh("scenery"), Mat.Lit(), name: "scenery");
            Obj.Mesh(root, W.ToMesh("swaying"), Mat.Lit("#ffffff", null, 0.06f), name: "swaying");

            // ---- instanced grass tufts and flowers
            bool Free(float x, float z)
            {
                if (Mathf.Sqrt(x * x + z * z) > 28.4f) return false;
                if (Mathf.Abs(x) < fx + 0.8f && z > fz0 - 0.6f && z < FIELD_Z + 4.2f) return false;
                if (Mathf.Abs(x) < 1.4f && z > 3) return false;
                if (Mathf.Abs(z - 3.7f) < 1.2f && Mathf.Abs(x) < 10) return false;
                if (Mathf.Abs(x + 14) < 4.2f && Mathf.Abs(z + 1.5f) < 4.2f) return false;
                if (Mathf.Abs(x - 14) < 3.4f && Mathf.Abs(z + 1.5f) < 2.8f) return false;
                if (Vector2.Distance(new Vector2(x, z), new Vector2(10, -13)) < 3.6f || Vector2.Distance(new Vector2(x, z), new Vector2(-9, -13)) < 2) return false;
                foreach (var ps in PEN_SPOTS) if (Mathf.Abs(x - ps.Item2) < ps.Item4 / 2 + 0.3f && Mathf.Abs(z - ps.Item3) < ps.Item5 / 2 + 0.3f) return false;
                return true;
            }
            var tuft = new MeshBuild();
            for (int j = 0; j < 5; j++) tuft.Add(G.Blade, j % 2 == 1 ? "#ffffff" : "#e6ffe0", R(-0.08f, 0.08f), 0, R(-0.08f, 0.08f), R(-0.15f, 0.15f), j / 5f * PI, R(-0.35f, 0.35f), 0.11f, R(0.28f, 0.42f), 1, 0);
            tuftMesh = tuft.ToMesh("tuft");
            tuftMat = Mat.Lit("#ffffff", null, 1.1f, true, instanced: true);
            string[] tcol = { "#5fae45", "#6fbf50", "#4f9d3a", "#7fca5c" };
            var tm = new List<Matrix4x4>(); var tc2 = new List<Vector4>();
            for (int tries = 0; tm.Count < 1400 && tries < 1400 * 6; tries++)
            {
                float a = R(0, TAU), r = Mathf.Sqrt(Rnd.value) * 28.4f, x = Mathf.Cos(a) * r, z = Mathf.Sin(a) * r;
                if (!Free(x, z)) continue;
                tm.Add(Matrix4x4.TRS(Conv.P(FX + x, 0, FZ + z), Conv.Yaw(R(0, TAU)), Vector3.one * R(0.7f, 1.4f)));
                tc2.Add(Col.Hex(tcol[tm.Count % 4]).linear);
            }
            Batch(tm, tc2, tuftBatches, tuftProps);
            var flower = new MeshBuild();
            flower.Add(G.Cyl6, "#4f9d3a", 0, 0.12f, 0, 0, 0, 0, 0.015f, 0.24f, 0.015f, 0);
            for (int k = 0; k < 5; k++) flower.Add(G.LowBall, "#ffffff", Mathf.Cos(k / 5f * TAU) * 0.055f, 0.25f, Mathf.Sin(k / 5f * TAU) * 0.055f, 0, 0, 0, 0.045f, 0.02f, 0.045f, 0);
            flower.Add(G.LowBall, "#ffd84a", 0, 0.26f, 0, 0, 0, 0, 0.03f, 0.025f, 0.03f, 0);
            flowerMesh = flower.ToMesh("flower");
            flowerMat = Mat.Lit("#ffffff", null, 2.5f, instanced: true);
            string[] fcols = { "#ff7eb6", "#ffe066", "#ffffff", "#c9a7ff", "#ffb07a", "#8fd0ff" };
            var fm = new List<Matrix4x4>(); var fc = new List<Vector4>();
            for (int tries = 0; fm.Count < 260 && tries < 260 * 8; tries++)
            {
                float cx = R(-26, 26), cz = R(-26, 26);
                string colr = fcols[Mathf.Abs((int)(cx * 7 + cz * 3 + 99)) % fcols.Length];
                for (int k = 0; k < 6 && fm.Count < 260; k++)
                {
                    float x = cx + R(-0.9f, 0.9f), z = cz + R(-0.9f, 0.9f);
                    if (!Free(x, z)) continue;
                    fm.Add(Matrix4x4.TRS(Conv.P(FX + x, 0, FZ + z), Conv.Yaw(R(0, TAU)), Vector3.one * R(0.9f, 1.5f)));
                    fc.Add(Col.Hex(colr).linear);
                }
            }
            Batch(fm, fc, flowerBatches, flowerProps);

            // ---- soft blob shadows (one merged mesh) and one that follows you
            var shTex = Blob("rgba(20,40,10,0.42)", "rgba(20,40,10,0)", 64);
            var shMat = Mat.Unlit("#ffffff", shTex, queue: 2950, offset: -1);
            var shb = new MeshBuild();
            var flat = G.Plane(1, 1);
            foreach (var s in shadows) shb.Add(flat, "#ffffff", s.x, 0.02f, s.y, -PI / 2, 0, 0, s.z, s.z, 1, 0);
            Obj.Mesh(root, shb.ToMesh("shadows"), shMat, name: "shadows");
            meShadow = Obj.Mesh(transform, G.Plane(1, 1), shMat, 0, 0, 0, -PI / 2, name: "me shadow").transform;
            meShadow.localScale = new Vector3(1.1f, 1.1f, 1);

            BuildLife();
            BuildArrow();
        }

        static readonly (string, float, float, float, float)[] PEN_SPOTS =
            { ("chicken", -13, 10.5f, 7, 5), ("cow", 13, 10.5f, 7, 5), ("sheep", -15, -10.5f, 5.5f, 4.5f), ("pig", 17, -9.5f, 5, 4.5f) };

        void Batch(List<Matrix4x4> m, List<Vector4> c, List<Matrix4x4[]> outM, List<MaterialPropertyBlock> outP)
        {
            for (int i = 0; i < m.Count; i += 1000)
            {
                int n = Mathf.Min(1000, m.Count - i);
                outM.Add(m.GetRange(i, n).ToArray());
                var mpb = new MaterialPropertyBlock();
                mpb.SetVectorArray("_Tint", c.GetRange(i, n));
                outP.Add(mpb);
            }
        }

        static Texture2D Blob(string inner, string outer, int size) =>
            new Canvas(size, size).FillRadial(size / 2f, size / 2f, 0, size / 2f, size / 2f, size / 2f, 0, inner, 1, outer).Rect(0, 0, size, size).ToTexture();

        static Material Unlit(Texture t, bool fog = true) => Mat.Unlit("#ffffff", t, fog: fog);

        /// A camera-facing quad at a three.js world point.
        static Transform Sprite(Transform parent, Material m, float x, float y, float z, float sx, float sy)
        {
            var go = Obj.Mesh(parent, Obj.Quad, m, x, y, z, name: "sprite");
            go.transform.localScale = new Vector3(sx, sy, 1);
            go.AddComponent<Billboard>();
            return go.transform;
        }

        void BuildSky()
        {
            var sphere = G.Sphere(1, 32, 24);
            var mesh = new Mesh { name = "sky" };
            var vp = new Vector3[sphere.P.Count]; var vc = new Color[vp.Length]; var idx = new int[vp.Length];
            Color[] stops = { Col.Hex("#3d8dff"), Col.Hex("#7cc4ff"), Col.Hex("#e9f6ff"), Col.Hex("#cfe9d6"), Col.Hex("#5c9c58") };
            float[] at = { 0, 0.38f, 0.49f, 0.53f, 1 };
            for (int i = 0; i < vp.Length; i++)
            {
                Vector3 p = sphere.P[i];
                vp[i] = new Vector3(p.x, p.y, -p.z) * 450;
                float v = 0.5f - Mathf.Asin(Mathf.Clamp(p.y, -1, 1)) / PI;
                int k = 0; while (k < at.Length - 2 && v > at[k + 1]) k++;
                vc[i] = Color.Lerp(stops[k], stops[k + 1], Mathf.InverseLerp(at[k], at[k + 1], v)).linear;
                idx[i] = i;
            }
            mesh.vertices = vp; mesh.colors = vc; mesh.triangles = idx; mesh.RecalculateBounds();
            var m = Mat.Unlit("#ffffff", null, fog: false, opaque: true);
            m.renderQueue = 1000; m.SetFloat("_ZWrite", 0);
            var go = Obj.Mesh(transform, mesh, m, FX, 0, FZ, name: "sky");
            go.AddComponent<FollowCamera>();
        }

        void BuildLife()
        {
            var wing = G.Ring(0, 0.11f, 8).Map(v => new Vector3(v.x + 0.1f, v.y * 1.25f, v.z), false);
            string[] bc = { "#ffcc00", "#ff7eb6", "#8fd0ff", "#ffffff", "#ff9500", "#c9a7ff" };
            for (int i = 0; i < 9; i++)
            {
                var g = new GameObject("butterfly").transform; g.SetParent(transform, false);
                var m = Mat.Unlit(bc[i % bc.Length], null, opaque: true);
                var L = Obj.Mesh(g, wing, m, name: "L").transform; var Rw = Obj.Mesh(g, wing, m, name: "R").transform; Rw.localScale = new Vector3(-1, 1, 1);
                var home = i < 4 ? new Vector2(R(-6, 6), FIELD_Z + R(-3, 3)) : new Vector2(R(-20, 20), R(-20, 20));
                butterflies.Add(new Flyer { g = g, L = L, R = Rw, cx = home.x, cz = home.y, ph = R(0, 10), sp = R(0.25f, 0.45f), r = R(1.5f, 3.5f) });
            }
            for (int i = 0; i < 4; i++)
            {
                var g = new GameObject("bird").transform; g.SetParent(transform, false);
                var m = Mat.Lit("#3a3a46");
                var wg = G.MakeBox(0.7f, 0.04f, 0.18f).Map(v => v + new Vector3(0.35f, 0, 0), false);
                var L = Obj.Mesh(g, wg, m, name: "L").transform; var Rw = Obj.Mesh(g, wg, m, name: "R").transform; Rw.localScale = new Vector3(-1, 1, 1);
                Obj.Mesh(g, G.MakeBox(0.14f, 0.1f, 0.4f), m);
                birds.Add(new Flyer { g = g, L = L, R = Rw, ph = i * 1.6f, r = 30 + i * 4, h = 15 + i * 1.5f });
            }
            // pollen: little glowing quads, one mesh
            pollenPos = new Vector3[140];
            for (int i = 0; i < pollenPos.Length; i++) pollenPos[i] = new Vector3(FX + R(-20, 20), R(0.3f, 4), FZ + R(-16, 14));
            pollenMesh = new Mesh { name = "pollen" };
            pollenVerts = new Vector3[pollenPos.Length * 4];
            var uv = new Vector2[pollenVerts.Length]; var tri = new int[pollenPos.Length * 6]; var cols = new Color[pollenVerts.Length];
            for (int i = 0; i < pollenPos.Length; i++)
            {
                uv[i * 4] = new Vector2(0, 0); uv[i * 4 + 1] = new Vector2(1, 0); uv[i * 4 + 2] = new Vector2(1, 1); uv[i * 4 + 3] = new Vector2(0, 1);
                for (int k = 0; k < 4; k++) cols[i * 4 + k] = Color.white;
                tri[i * 6] = i * 4; tri[i * 6 + 1] = i * 4 + 1; tri[i * 6 + 2] = i * 4 + 2; tri[i * 6 + 3] = i * 4; tri[i * 6 + 4] = i * 4 + 2; tri[i * 6 + 5] = i * 4 + 3;
            }
            pollenMesh.vertices = pollenVerts; pollenMesh.uv = uv; pollenMesh.colors = cols; pollenMesh.triangles = tri;
            pollenMesh.bounds = new Bounds(Conv.P(FX, 2, FZ), new Vector3(60, 10, 60));
            var pg = Obj.Mesh(transform, pollenMesh, Mat.Unlit("#fff3b0", Blob("rgba(255,255,230,1)", "rgba(255,255,200,0)", 32), additive: true), name: "pollen");
            pg.transform.localPosition = Vector3.zero;
            // clouds
            var cc = new Canvas(256, 128);
            for (int i = 0; i < 14; i++)
            {
                float x = 256 * (0.18f + R(0, 0.64f)), y = 128 * (0.45f + R(0, 0.25f)), r = 26 + R(0, 34);
                cc.FillRadial(x, y - r * 0.2f, 0, x, y, r, 0, "rgba(255,255,255,1)", 0.65, "rgba(250,252,255,0.9)", 1, "rgba(235,242,252,0)").FillCircle(x, y, r);
            }
            var cloudMat = Mat.Unlit("#ffffff", cc.ToTexture(), fog: false, opacity: 0.95f, queue: 2900);
            for (int i = 0; i < 11; i++)
            {
                float s = R(22, 38);
                clouds.Add(Sprite(transform, cloudMat, FX - 110 + i * 22 + R(-6, 6), R(24, 40), FZ - R(60, 120), s, s / 2));
            }
        }

        void BuildArrow()
        {
            var g = new GameObject("guide arrow").transform; g.SetParent(transform, false);
            var m = Mat.Unlit("#ffd23a", null, opaque: true);
            Obj.Mesh(g, G.Cylinder(0, 0.34f, 0.6f, 16), m, 0, 0.3f, 0, PI);
            Obj.Mesh(g, G.Cylinder(0.13f, 0.13f, 0.55f, 12), m, 0, 0.85f, 0);
            var rimM = Mat.Unlit("#7a4a00", null, opaque: true); rimM.SetFloat("_Cull", (float)UnityEngine.Rendering.CullMode.Front);
            Obj.Mesh(g, G.Cylinder(0, 0.4f, 0.7f, 16), rimM, 0, 0.3f, 0, PI);
            arrow = g; g.gameObject.SetActive(false);
            var rc = new Canvas(128, 128).Stroke("#ffe680").LineWidth(8).Shadow("#ffd23a", 12).Circle(64, 64, 48).DoStroke();
            ringMat = Mat.Unlit("#ffffff", rc.ToTexture(), additive: true);
            arrowRing = Obj.Mesh(transform, G.Plane(1.8f, 1.8f), ringMat, 0, 0, 0, -PI / 2, name: "arrow ring").transform;
            arrowRing.gameObject.SetActive(false);
        }

        void Sign(string text, string fg, string bg, float x, float y, float z, float ry, float w)
        {
            var c = new Canvas(512, 128)
                .Fill("rgba(0,0,0,0.25)").FillRRect(8, 12, 496, 112, 28)
                .Fill(bg).FillRRect(6, 6, 500, 112, 28)
                .Stroke("rgba(255,255,255,0.9)").LineWidth(7).StrokeRRect(16, 16, 480, 92, 20)
                .Fill(fg).Font("900 62px system-ui, -apple-system, sans-serif").Align("center").Baseline("middle")
                .Shadow("rgba(0,0,0,0.3)", 0, 0, 3).Text(text, 256, 62);
            Obj.Mesh(root, G.Plane(w, w / 4), Mat.Unlit("#ffffff", c.ToTexture(), queue: 2450), x, y, z, 0, ry, name: "sign " + text);
        }

        // ================================================================== queries
        /// Pushes a walker (three.js world x, z) out of everything solid.
        public Vector2 Collide(Vector2 p, float rad = 0.35f)
        {
            foreach (var c in circles)
            {
                Vector2 d = p - new Vector2(c.x, c.y); float m = c.z + rad;
                if (d.sqrMagnitude < m * m && d.sqrMagnitude > 1e-6f) p = new Vector2(c.x, c.y) + d.normalized * m;
            }
            foreach (var b in boxes)
            {
                float x0 = b.x - rad, z0 = b.y - rad, x1 = b.z + rad, z1 = b.w + rad;
                if (p.x <= x0 || p.x >= x1 || p.y <= z0 || p.y >= z1) continue;
                float l = p.x - x0, r = x1 - p.x, t = p.y - z0, bt = z1 - p.y, m = Mathf.Min(Mathf.Min(l, r), Mathf.Min(t, bt));
                if (m == l) p.x = x0; else if (m == r) p.x = x1; else if (m == t) p.y = z0; else p.y = z1;
            }
            var o = new Vector2(FX, FZ); Vector2 dd = p - o;
            if (dd.magnitude > WALK_R) p = o + dd.normalized * WALK_R;
            return p;
        }

        /// The plot you're standing at (owned, or the next one for sale), or -1.
        public int NearPlot(float wx, float wz)
        {
            if (St.IsNull) return -1;
            int n = St["plots"].Count, best = -1; float bd = PLOT * 0.85f;
            for (int i = 0; i < Mathf.Min(COLS * ROWS, n + 1); i++)
            {
                var p = PlotWorld(i); float d = Mathf.Max(Mathf.Abs(wx - p.x), Mathf.Abs(wz - p.y));
                if (d < bd) { bd = d; best = i; }
            }
            return best;
        }
        public void Highlight(int i)
        {
            hl.gameObject.SetActive(i >= 0);
            if (i >= 0) { var p = PlotLocal(i); hl.localPosition = Conv.P(p.x, 0.37f, p.y); }
        }
        public void PointAt(Spot? p)
        {
            arrowAt = p;
            arrow.gameObject.SetActive(p.HasValue);
            arrowRing.gameObject.SetActive(p.HasValue && !p.Value.noRing);
            if (p.HasValue) arrowRing.localPosition = Conv.P(p.Value.x, 0.4f, p.Value.z);
        }
        public string NearPen(float wx, float wz)
        {
            foreach (var P in Pens.Values)
            {
                float x = wx - FX, z = wz - FZ;
                float dx = Mathf.Max(P.x0 - x, Mathf.Max(0, x - P.x1)), dz = Mathf.Max(P.z0 - z, Mathf.Max(0, z - P.z1));
                if (Mathf.Sqrt(dx * dx + dz * dz) < 1.9f) return P.id;
            }
            return null;
        }
        public Spot PenSpot(string id) { var P = Pens[id]; return new Spot { x = FX + P.X, z = FZ + P.front + (P.Z > 0 ? -1 : 1), y = 0.3f }; }
        public List<Vector3> AnimalSpots(string id, string st)
        {
            var o = new List<Vector3>();
            if (!Pens.TryGetValue(id, out var P)) return o;
            foreach (var an in P.list) if (st == null || an.st == st) o.Add(new Vector3(FX + an.x, FarmArt.AnimalH[id], FZ + an.z));
            return o;
        }

        public void SetOrders(List<int> ok)
        {
            for (int k = 0; k < notes.Count; k++)
            {
                int v = k < ok.Count ? ok[k] : -1;
                notes[k].material.color = Col.Hex(v == 1 ? "#bff5c4" : v == 0 ? "#fff8e8" : "#d8cdb8");
            }
        }

        public void SetState(J st)
        {
            St = st;
            Refresh(true);
        }

        public struct Stage { public int stage; public double left; public float u; public Crop c; }
        public Stage StageOf(int i, double now)
        {
            J pl = St["plots"][i];
            if (pl.IsNull || string.IsNullOrEmpty(pl[0].Str) || !Crops.TryGetValue(pl[0].Str, out Crop c)) return new Stage();
            double total = c.min * 60000, left = pl[1].Num + total - now;
            float u = Mathf.Clamp01((float)(1 - left / total));
            return new Stage { stage = left <= 0 ? 3 : u < 0.3f ? 1 : 2, left = left, u = u, c = c };
        }

        public void Refresh(bool force)
        {
            if (St.IsNull) return;
            double now = ServerNow();
            int n = St["plots"].Count;
            for (int i = 0; i < plots.Count; i++)
            {
                var P = plots[i];
                bool owned = i < n;
                P.soil.SetActive(owned); P.wild.SetActive(!owned);
                var s = owned ? StageOf(i, now) : new Stage();
                P.soilR.sharedMaterial = s.c != null ? soilWet : soilDry;
                string key = owned ? (s.c != null ? s.c.id + s.stage : "e") : (i == n ? "sale" : "x");
                if (force || key != P.key)
                {
                    if (P.key != "" && key != P.key && s.c != null) P.pop = 1;
                    P.key = key;
                    if (P.pf.sharedMesh) Destroy(P.pf.sharedMesh);
                    if (P.gf.sharedMesh) Destroy(P.gf.sharedMesh);
                    P.pf.sharedMesh = null; P.gf.sharedMesh = null;
                    if (s.c != null && s.stage > 0) { var (a, g) = FarmArt.Plants(s.c.id, s.c.col, s.stage, i); P.pf.sharedMesh = a; P.gf.sharedMesh = g; }
                    P.ready = s.stage == 3;
                }
                if (s.stage == 3) P.bubble.Set("ready", s.c.e, 1, s.c.col);
                else if (s.c != null) P.bubble.Set("grow", s.c.e, s.u, s.c.col);
                else if (i == n && !St["plotNext"].IsNull) P.bubble.Set("sale", St["plotNext"][0].Str, St["plotNext"][1].Float);
                else P.bubble.Set("");
            }
        }

        public void Reap(int i)
        {
            if (i < 0 || i >= plots.Count) return;
            var P = plots[i];
            foreach (var mf in new[] { P.pf, P.gf })
            {
                if (!mf.sharedMesh) continue;
                var go = Obj.Mesh(root, Instantiate(mf.sharedMesh), mf.GetComponent<MeshRenderer>().sharedMaterial, P.x, 0.2f, P.z, name: "reap");
                fx.Add(new Fx { t = go.transform, dur = 0.45f });
            }
            P.plants.gameObject.SetActive(false); P.hideUntil = Time.time + 0.9f;
        }

        // ---- pens from the server: [[animal, [fedAt...]]] (0 = hungry)
        public void SetPens(J pens)
        {
            if (pens.IsNull) return;
            penState = pens;
            foreach (J row in pens.Items)
            {
                string id = row[0].Str; int want = row[1].Count;
                if (!Pens.TryGetValue(id, out Pen P)) continue;
                while (P.list.Count < want)
                {
                    float x = R(P.x0 + 0.8f, P.x1 - 0.8f), z = R(P.z0 + 0.8f, P.z1 - 0.8f);
                    var go = Obj.Mesh(root, FarmArt.Animal(id), Mat.Lit(), x, 0, z, name: id);
                    var an = new Animal { m = go.transform, bubble = new Bubble(root, x, 1, z) { BaseScale = 0.62f }, x = x, z = z, tx = x, tz = z, ry = R(0, TAU), wait = R(0, 2), ph = R(0, 6) };
                    P.list.Add(an);
                    if (P.list.Count > 1 || penAnimTick) { go.transform.localScale = Vector3.one * 0.01f; fx.Add(new Fx { t = go.transform, grow = true, dur = 0.5f }); }
                }
                while (P.list.Count > want) { var an = P.list[P.list.Count - 1]; P.list.RemoveAt(P.list.Count - 1); Destroy(an.m.gameObject); an.bubble.Destroy(); }
            }
            penAnimTick = true;
            RefreshPens();
        }

        public void RefreshPens()
        {
            if (penState.IsNull || AnimalDefs.Count == 0) return;
            double now = ServerNow();
            int lvl = St.IsNull ? 1 : St["level"].Int;
            foreach (J row in penState.Items)
            {
                string id = row[0].Str;
                var a = AnimalDefs.Find(x => x.id == id);
                if (!Pens.TryGetValue(id, out Pen P) || a == null) continue;
                Crops.TryGetValue(a.prod, out Crop prod); Crops.TryGetValue(a.feed, out Crop feed);
                bool eating = false; int k = 0;
                foreach (J t in row[1].Items)
                {
                    if (k >= P.list.Count) break;
                    var an = P.list[k++];
                    double fedAt = t.Num;
                    string st = fedAt == 0 ? "hungry" : now >= fedAt + a.min * 60000 ? "ready" : "eat";
                    if (st == "eat") eating = true;
                    if (st != an.st) { an.st = st; an.wait = Mathf.Min(an.wait, 0.2f); }
                    if (st == "ready" && prod != null) an.bubble.Set("ready", prod.e, 1, prod.col);
                    else if (st == "hungry" && feed != null) an.bubble.Set("need", feed.e, 0);
                    else an.bubble.Set("");
                }
                P.feed.SetActive(eating);
                if (lvl < a.lvl) P.sign.Set("sign", "🔒 Lv " + a.lvl);
                else if (row[1].Count == 0) P.sign.Set("sign", a.e + " " + a.cost0 + (a.cost1 > 0 ? " +" + a.cost1 + "💎" : ""), 0, "", true);
                else P.sign.Set("");
            }
        }

        // ================================================================== frame
        void Update()
        {
            if (!root) return;
            float t = Time.time, dt = Time.deltaTime;
            Mat.WindTime = t;
            if (blades) blades.localRotation = Conv.Rot(0, 0, -t * 0.8f);
            if (rune) { rune.localRotation = Conv.Rot(-PI / 2, 0, t * 0.4f); Mat.Opacity(runeMat, 0.7f + 0.3f * Mathf.Sin(t * 2.4f)); }
            Mat.Opacity(columnMat, 0.22f + 0.12f * Mathf.Sin(t * 1.7f));
            seaMat.mainTextureOffset = new Vector2(t * 0.004f, t * 0.002f);
            Mat.Opacity(foamMat, 0.35f + 0.25f * Mathf.Sin(t * 1.3f));
            foam.localScale = Vector3.one * (1 + 0.008f * Mathf.Sin(t * 1.3f));
            if (pond) pond.localRotation = Conv.Rot(-PI / 2, 0, t * 0.03f);
            foreach (var c in clouds)
            {
                var p = c.localPosition; p.x += dt * 0.7f; if (p.x > FX + 130) p.x = FX - 130; c.localPosition = p;
            }
            foreach (var b in butterflies)
            {
                float k = t * b.sp + b.ph;
                float x = FX + b.cx + Mathf.Sin(k) * b.r + Mathf.Sin(k * 2.3f) * 0.6f, z = FZ + b.cz + Mathf.Cos(k * 0.8f) * b.r;
                float y = 0.7f + Mathf.Sin(k * 3.1f) * 0.35f + Mathf.Max(0, Mathf.Sin(k * 0.5f)) * 0.6f;
                float ry = Mathf.Atan2(x - b.last.x, z - b.last.z);
                b.last = new Vector3(x, y, z);
                b.g.localPosition = Conv.P(x, y, z); b.g.localRotation = Conv.Yaw(ry);
                float f = Mathf.Sin(t * 22 + b.ph) * 1.1f;
                b.L.localRotation = Conv.Rot(0, f, 0); b.R.localRotation = Conv.Rot(0, -f, 0);
            }
            foreach (var b in birds)
            {
                float k = t * 0.12f + b.ph;
                b.g.localPosition = Conv.P(FX + Mathf.Cos(k) * b.r, b.h + Mathf.Sin(t * 0.7f + b.ph) * 1.2f, FZ - 10 + Mathf.Sin(k) * b.r);
                b.g.localRotation = Conv.Yaw(-k);
                float f = Mathf.Sin(t * 7 + b.ph) * 0.5f;
                b.L.localRotation = Conv.Rot(0, 0, f); b.R.localRotation = Conv.Rot(0, 0, -f);
            }
            UpdatePollen(t, dt);
            UpdateAnimals(t, dt);
            if (MePos != null) { var p = MePos(); meShadow.localPosition = Conv.P(p.x, 0.03f, p.y); }
            tick += dt;
            if (tick > 0.5f) { tick = 0; Refresh(false); RefreshPens(); }
            foreach (var P in plots)
            {
                if (P.hideUntil > 0 && Time.time > P.hideUntil) { P.hideUntil = 0; P.plants.gameObject.SetActive(true); }
                if (P.pop > 0)
                {
                    P.pop = Mathf.Max(0, P.pop - dt * 2.6f); float u = 1 - P.pop;
                    float s = 1 + 2.2f * Mathf.Pow(u - 1, 3) + 1.2f * Mathf.Pow(u - 1, 2);
                    P.plants.localScale = new Vector3(1, Mathf.Max(0.05f, s), 1);
                }
                else if (P.plants.localScale.y != 1) P.plants.localScale = Vector3.one;
                var Bb = P.bubble;
                if (Bb.Visible)
                {
                    string k = Bb.Kind;
                    float y = k == "ready" ? 2.0f + Mathf.Abs(Mathf.Sin(t * 3.2f + P.x)) * 0.25f : k == "sale" ? 1.25f : 1.75f;
                    float bs = k == "sale" ? 1.6f : 0.9f, sc = k == "ready" ? bs * (1 + 0.06f * Mathf.Sin(t * 6.4f + P.x)) : bs;
                    Bb.Place(0, y, 0, sc);
                }
            }
            for (int i = fx.Count - 1; i >= 0; i--)
            {
                var f = fx[i];
                f.time += dt / f.dur;
                if (!f.t) { fx.RemoveAt(i); continue; }
                if (f.grow)
                {
                    float u = Mathf.Min(1, f.time);
                    f.t.localScale = Vector3.one * Mathf.Max(0.01f, 1 + 2.2f * Mathf.Pow(u - 1, 3) + 1.2f * Mathf.Pow(u - 1, 2));
                    if (u >= 1) fx.RemoveAt(i);
                    continue;
                }
                if (f.time >= 1) { Destroy(f.t.GetComponent<MeshFilter>().sharedMesh); Destroy(f.t.gameObject); fx.RemoveAt(i); continue; }
                var lp = f.t.localPosition; lp.y = 0.2f + f.time * 1.2f; f.t.localPosition = lp;
                f.t.localScale = Vector3.one * Mathf.Max(0.01f, 1 + f.time * 0.3f - f.time * f.time * 1.25f);
            }
            if (hl.gameObject.activeSelf) Mat.Opacity(hlMat, 0.65f + 0.3f * Mathf.Sin(t * 4.5f));
            if (arrow.gameObject.activeSelf && arrowAt.HasValue)
            {
                var p = arrowAt.Value;
                arrow.localPosition = Conv.P(p.x, p.y + 1.1f + Mathf.Abs(Mathf.Sin(t * 3.6f)) * 0.45f, p.z);
                arrow.localRotation = Conv.Yaw(t * 1.6f);
                Mat.Opacity(ringMat, 0.5f + 0.5f * Mathf.Sin(t * 5));
            }
            for (int i = 0; i < tuftBatches.Count; i++) Graphics.DrawMeshInstanced(tuftMesh, 0, tuftMat, tuftBatches[i], tuftBatches[i].Length, tuftProps[i], UnityEngine.Rendering.ShadowCastingMode.Off, false);
            for (int i = 0; i < flowerBatches.Count; i++) Graphics.DrawMeshInstanced(flowerMesh, 0, flowerMat, flowerBatches[i], flowerBatches[i].Length, flowerProps[i], UnityEngine.Rendering.ShadowCastingMode.Off, false);
        }

        void UpdatePollen(float t, float dt)
        {
            var cam = Billboard.Cam; if (!cam) return;
            Vector3 right = cam.transform.right * 0.07f, up = cam.transform.up * 0.07f;
            for (int i = 0; i < pollenPos.Length; i++)
            {
                var p = pollenPos[i];
                p.y += dt * 0.18f; if (p.y > 4.5f) p.y = 0.2f;
                p.x += Mathf.Sin(t * 0.6f + i) * dt * 0.12f;
                pollenPos[i] = p;
                Vector3 c = Conv.P(p);
                pollenVerts[i * 4] = c - right - up; pollenVerts[i * 4 + 1] = c + right - up; pollenVerts[i * 4 + 2] = c + right + up; pollenVerts[i * 4 + 3] = c - right + up;
            }
            pollenMesh.vertices = pollenVerts;
        }

        void UpdateAnimals(float t, float dt)
        {
            foreach (var P in Pens.Values)
                foreach (var an in P.list)
                {
                    float dx = an.tx - an.x, dz = an.tz - an.z, d = Mathf.Sqrt(dx * dx + dz * dz), H = FarmArt.AnimalH[P.id];
                    if (an.wait > 0)
                    {
                        an.wait -= dt; an.peck += dt;
                        bool eating = an.st == "eat" && an.atTrough;
                        an.rx = (P.id == "chicken" || eating) ? Mathf.Max(0, Mathf.Sin(an.peck * (eating ? 5 : 9))) * (P.id == "chicken" ? 0.5f : 0.25f) : 0;
                        an.y = an.st == "ready" ? Mathf.Abs(Mathf.Sin(t * 6 + an.ph)) * 0.1f : 0;
                        an.rz = 0;
                        if (an.wait <= 0)
                        {
                            an.atTrough = an.st == "eat" && Rnd.value < 0.6f;
                            if (an.atTrough) { an.tx = P.X + R(-0.6f, 0.6f); an.tz = P.tz + (P.Z > 0 ? 0.45f : -0.45f); }
                            else { an.tx = R(P.x0 + 0.7f, P.x1 - 0.7f); an.tz = R(P.z0 + 0.7f, P.z1 - 0.7f); }
                        }
                    }
                    else if (d < 0.05f) { an.wait = an.atTrough ? R(2.5f, 5) : R(1, 3.5f); an.peck = 0; }
                    else
                    {
                        float sp = Mathf.Min(d, dt * FarmArt.AnimalSpeed[P.id]);
                        an.x += dx / d * sp; an.z += dz / d * sp;
                        float want = Mathf.Atan2(dx, dz), dr = want - an.ry; dr = Mathf.Atan2(Mathf.Sin(dr), Mathf.Cos(dr)); an.ry += dr * Mathf.Min(1, dt * 8);
                        an.rx = 0; an.rz = Mathf.Sin(t * 12 + an.ph) * 0.06f; an.y = Mathf.Abs(Mathf.Sin(t * 12 + an.ph)) * 0.05f;
                    }
                    an.m.localPosition = Conv.P(an.x, an.y, an.z);
                    an.m.localRotation = Conv.Rot(an.rx, an.ry, an.rz);
                    if (an.bubble.Visible) an.bubble.Place(an.x, H + 0.35f + (an.st == "ready" ? Mathf.Abs(Mathf.Sin(t * 3 + an.ph)) * 0.15f : 0), an.z, an.bubble.BaseScale);
                }
            foreach (var P in Pens.Values) if (P.sign.Visible) P.sign.Place(P.X, 1.5f, P.front, P.sign.BaseScale);
        }
    }

    /// Keeps the sky dome centred on the camera.
    public class FollowCamera : MonoBehaviour
    {
        void LateUpdate() { if (Billboard.Cam) transform.position = Billboard.Cam.transform.position; }
    }
}
