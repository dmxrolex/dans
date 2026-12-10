// The club (port of web/js/stage3d.js build() + venue.js): an open-air deck on an island at
// night. DJ wall with a glow screen and the voxel EQ wall, stage with LED skirts, the raised
// checker dance floor, the DJ booth (decks, mixer, LED strips, front screen), speaker
// stacks, truss with moving-head beams, lasers, LED pillars, the disco ball and the bar.
// Everything moves with the shared beat (Beat.cs). Coordinates are three.js ones.
using System.Collections.Generic;
using UnityEngine;
using G = Zuvo.Shapes;
using static Zuvo.Club.Kit;

namespace Zuvo.Club
{
    public partial class ClubWorld : MonoBehaviour
    {
        // raised dance floor (venue.js DANCE) and the deck (ROOM)
        public const float DX = 9.3f, DZ0 = -1.6f, DZ1 = 13.0f, RISE = 0.4f, STAIR = 0.9f;
        public const float RX = 34, RZB = -13, RZF = 44, RH = 17;
        public const float BOOTH = 1.45f;
        public const string NIGHT = "#1d1840";
        const int EQ_COLS = 22, EQ_ROWS = 15, TCOLS = 15, TROWS = 11;

        public static float GroundAt(float x, float z)
        {
            float ox = Mathf.Abs(x) - DX, oz = z - DZ1;
            if (z < DZ0) return 0;
            float o = Mathf.Max(ox, oz, 0);
            return o >= STAIR ? 0 : RISE * (1 - o / STAIR);
        }

        public readonly List<Vector4> Boxes = new List<Vector4>();   // x0, z0, x1, z1
        public readonly List<Vector3> Circles = new List<Vector3>(); // x, z, r

        Transform root;
        MeshBuild B, N, N2, TL;
        Material neon, neon2, trussLed, skirt, gridMat, glowMat, barSign;
        Light sun;
        Parts tilesGlow, eq, rings, desk, spk, pars;
        readonly List<(int i, int k)> ringIdx = new List<(int, int)>();
        readonly List<(int i, int k, int side)> spkIdx = new List<(int, int, int)>();
        readonly List<(int i, int k)> parIdx = new List<(int, int)>();
        int deskLed0, sideBar0, vu0, pad0;
        readonly float[] eqH = new float[EQ_COLS];
        readonly List<Transform> cones = new List<Transform>(), jogs = new List<Transform>(), faders = new List<Transform>();
        readonly List<float> faderZ = new List<float>();
        readonly List<(Transform g, Renderer beam, Renderer head)> beams = new List<(Transform, Renderer, Renderer)>();
        readonly List<(Transform g, Renderer r)> sharp = new List<(Transform, Renderer)>();
        readonly List<Renderer> lasers = new List<Renderer>();
        readonly float[] laserA = new float[8];
        Texture2D bgTex, pillarTex, frontTex;
        Transform glow;
        DiscoBall disco;
        Canvas frontC;
        string bgKey;
        int frame;
        public Tl Now;
        public byte[] Spec;     // live spectrum (null when no audio)
        public Transform Cam => Billboard.Cam ? Billboard.Cam.transform : null;

        GameObject Put(Mesh mesh, Material m, float x = 0, float y = 0, float z = 0, float rx = 0, float ry = 0, float rz = 0, string name = "mesh")
            => Obj.Mesh(root, mesh, m, x, y, z, rx, ry, rz, name);
        GameObject Put(Geo g, Material m, float x = 0, float y = 0, float z = 0, float rx = 0, float ry = 0, float rz = 0, string name = "mesh")
            => Obj.Mesh(root, g, m, x, y, z, rx, ry, rz, name);
        void Box(MeshBuild b, string col, float x, float y, float z, float w, float h, float d, float ry = 0)
            => b.Add(G.Box, col, x, y, z, 0, ry, 0, w, h, d, 0);
        void SolidB(float x0, float z0, float x1, float z1) => Boxes.Add(new Vector4(Mathf.Min(x0, x1), Mathf.Min(z0, z1), Mathf.Max(x0, x1), Mathf.Max(z0, z1)));
        static Material Glow(string col, Texture t = null, float opacity = 1) => Mat.Unlit(col, t, additive: true, fog: false, opacity: opacity);
        static Material Solid(string col, Texture t = null, bool fog = false) => Mat.Unlit(col, t, opaque: true, fog: fog);

        // ================================================================== build
        public void Build()
        {
            Random.InitState(7);
            root = new GameObject("ClubRoot").transform;
            root.SetParent(transform, false);
            B = new MeshBuild(); N = new MeshBuild(); N2 = new MeshBuild(); TL = new MeshBuild();

            // ---- night sky, fog and light
            BuildSky();
            RenderSettings.fog = true;
            RenderSettings.fogMode = FogMode.Linear;
            RenderSettings.fogColor = Col.Hex(NIGHT);
            RenderSettings.fogStartDistance = 140; RenderSettings.fogEndDistance = 560;
            RenderSettings.ambientMode = UnityEngine.Rendering.AmbientMode.Trilight;
            RenderSettings.ambientSkyColor = new Color(0.62f, 0.6f, 0.75f);
            RenderSettings.ambientEquatorColor = new Color(0.42f, 0.45f, 0.55f);
            RenderSettings.ambientGroundColor = Col.Hex("#5a8a8a") * 0.55f;
            DynamicGI.UpdateEnvironment();
            var sunGo = new GameObject("Moonlight"); sunGo.transform.SetParent(transform, false);
            sun = sunGo.AddComponent<Light>();
            sun.type = LightType.Directional; sun.color = Color.white; sun.intensity = 0.75f; sun.shadows = LightShadows.None;
            sunGo.transform.rotation = Quaternion.LookRotation(-Conv.P(5, 12, 10));

            neon = Solid("#7dffb0"); neon2 = Solid("#ff3d7f"); trussLed = Solid("#ff3d7f");

            BuildVenue();
            BuildStage();
            BuildBooth();
            BuildSpeakers();
            BuildTruss();
            BuildBar();
            BuildLights();
            BuildIsland();
            BuildProps();

            Put(B.ToMesh("club"), Mat.Lit(), name: "club");
            Put(N.ToMesh("neon"), neon, name: "neon");
            Put(N2.ToMesh("neon2"), neon2, name: "neon2");
            Put(TL.ToMesh("trussLed"), trussLed, name: "trussLed");
        }

        void BuildSky()
        {
            var c = new Canvas(1024, 512).FillLinear(0, 0, 0, 256, 0, "#05040f", 0.55, "#100c28", 0.85, "#2a1f55", 1, NIGHT).Rect(0, 0, 1024, 256)
                .Fill(NIGHT).Rect(0, 256, 1024, 256);
            for (int i = 0; i < 700; i++)
            {
                float el = Mathf.Asin(0.08f + Random.value * 0.92f), y = (0.5f - el / PI) * 512;
                float a = (0.2f + Random.value * 0.6f) * Mathf.Min(1, (256 - y) / (512 * 0.08f));
                bool big = Random.value < 0.05f;
                c.Fill("rgba(255,255,255," + (big ? Mathf.Min(1, a + 0.3f) : a).ToString("0.00", System.Globalization.CultureInfo.InvariantCulture) + ")")
                 .Rect(Random.value * 1024, y, big ? 1.6f : 1, big ? 1.6f : 1);
            }
            float mx = 1024 * 0.27f, my = 512 * (0.5f - 24 / 180f);
            c.FillRadial(mx, my, 0, mx, my, 60, 0, "rgba(255,244,214,0.5)", 1, "rgba(255,244,214,0)").Rect(mx - 60, my - 60, 120, 120)
             .Fill("#fff4d6").Ellipse(mx, my, 13, 12).DoFill();
            var tex = c.ToTexture(true, false);
            tex.wrapModeV = TextureWrapMode.Clamp;

            // a sphere with equirectangular uvs (three.js EquirectangularReflectionMapping)
            var vp = new List<Vector3>(); var uv = new List<Vector2>();
            const int W = 48, H = 24;
            Vector3 Dir(int i, int j) { float th = TAU * i / W, ph = PI * j / H; return new Vector3(Mathf.Sin(ph) * Mathf.Cos(th), Mathf.Cos(ph), Mathf.Sin(ph) * Mathf.Sin(th)); }
            Vector2 U(Vector3 d, int i) => new Vector2((float)i / W + 0.5f, Mathf.Asin(Mathf.Clamp(d.y, -1, 1)) / PI + 0.5f);
            for (int i = 0; i < W; i++)
                for (int j = 0; j < H; j++)
                {
                    Vector3 a = Dir(i, j), b = Dir(i + 1, j), cc = Dir(i + 1, j + 1), d = Dir(i, j + 1);
                    // u from atan2(z, x): th itself (th = atan2(z, x))
                    void T3(Vector3 p0, int i0, Vector3 p1, int i1, Vector3 p2, int i2) { vp.Add(p0); vp.Add(p1); vp.Add(p2); uv.Add(U(p0, i0)); uv.Add(U(p1, i1)); uv.Add(U(p2, i2)); }
                    T3(a, i, cc, i + 1, b, i + 1); T3(a, i, d, i, cc, i + 1);
                }
            var mesh = new Mesh { name = "nightSky" };
            var verts = new Vector3[vp.Count]; var idx = new int[vp.Count];
            for (int k = 0; k < vp.Count; k++) { verts[k] = Conv.P(vp[k] * 450); idx[k] = k; }
            mesh.vertices = verts; mesh.uv = uv.ToArray(); mesh.triangles = idx; mesh.RecalculateBounds();
            var m = Mat.Unlit("#ffffff", tex, fog: false, opaque: true);
            m.renderQueue = 1000; m.SetFloat("_ZWrite", 0);
            var go = Obj.Mesh(transform, mesh, m, name: "sky");
            go.AddComponent<Zuvo.Farm.FollowCamera>();
        }

        // ================================================================== deck, edges, posts
        void BuildVenue()
        {
            var conc = Noise(new Canvas(512, 512).FillLinear(0, 0, 512, 512, 0, "#1b2130", 1, "#141826").Rect(0, 0, 512, 512), 1500, 0.05f)
                .Stroke("rgba(0,0,0,0.45)").LineWidth(3);
            for (int i = 0; i <= 4; i++) conc.Begin().MoveTo(i * 128, 0).LineTo(i * 128, 512).DoStroke().Begin().MoveTo(0, i * 128).LineTo(512, i * 128).DoStroke();
            float cz = (RZF + RZB) / 2, len = RZF - RZB;
            Put(G.Plane(RX * 2, len), Mat.Lit("#ffffff", conc.ToTexture(true), repeat: new Vector2(16, 15)), 0, 0, cz, -PI / 2, name: "deck");

            // LED strips along the deck edges
            foreach (int s in new[] { -1, 1 }) Box(N2, "#ffffff", s * (RX - 0.05f), 0.3f, cz, 0.08f, 0.12f, len);
            Box(N2, "#ffffff", 0, 0.3f, RZF - 0.05f, RX * 2, 0.12f, 0.08f);
            // panels either side of the DJ wall's glow screen
            var panel = new Canvas(256, 256).Fill("#151a28").Rect(0, 0, 256, 256);
            for (int j = 0; j < 4; j++) for (int i = 0; i < 2; i++)
                {
                    float px = i * 128 + 6, py = j * 64 + 6;
                    panel.FillLinear(px, py, px, py + 52, 0, "#20273a", 1, "#171c2b").Rect(px, py, 116, 52)
                         .Fill("rgba(255,255,255,0.07)").Rect(px, py, 116, 2).Fill("rgba(0,0,0,0.35)").Rect(px, py + 50, 116, 2);
                    for (int k = 0; k < 9; k++) panel.Fill("rgba(0,0,0,0.18)").Rect(px + 8 + k * 12, py + 8, 3, 36);
                }
            var wallMat = Mat.Lit("#ffffff", panel.ToTexture(true), repeat: new Vector2(4, 4));
            foreach (int s in new[] { -1, 1 })
            {
                float w = RX - 17;
                Put(G.Plane(w, RH), wallMat, s * (17 + w / 2), RH / 2, RZB + 0.02f);
                Box(N2, "#ffffff", s * (17 + w / 2), 0.3f, RZB + 0.06f, w, 0.12f, 0.08f);
            }

            // LED light posts along the deck sides, rings light up in turn
            rings = new Parts();
            foreach (float x in new[] { -(RX - 1.6f), RX - 1.6f })
                foreach (float z in new[] { -2f, 9, 20, 31, 41 })
                {
                    Box(B, "#2a3040", x, 1.7f, z, 1.1f, 3.4f, 1.1f);
                    SolidB(x - 0.55f, z - 0.55f, x + 0.55f, z + 0.55f);
                    for (int k = 0; k < 4; k++) ringIdx.Add((rings.Add(G.Box, x, 0.7f + k * 0.75f, z, 1.2f, 0.1f, 1.2f), k));
                }
            Put(rings.Build("rings"), Solid("#ffffff"), name: "postRings");
        }

        // ================================================================== stage + dance floor
        void BuildStage()
        {
            const float SZ0 = -12.9f, SZ1 = -1.6f, SD = SZ1 - SZ0, SC = (SZ0 + SZ1) / 2;
            Box(B, "#161a24", 0, 0.6f, SC, 22, 1.2f, SD);
            SolidB(-11, SZ0, 11, SZ1);
            var deck = Noise(new Canvas(256, 256).Fill("#2a3140").Rect(0, 0, 256, 256), 400, 0.06f);
            for (int i = 0; i < 8; i++) deck.Fill(i % 2 == 1 ? "#2e3646" : "#283040").Rect(0, i * 32, 256, 31).Fill("rgba(0,0,0,0.4)").Rect(0, i * 32 + 31, 256, 1);
            Put(G.Plane(21.6f, SD - 0.4f), Mat.Lit("#ffffff", deck.ToTexture(true), repeat: new Vector2(6, 3)), 0, 1.211f, SC, -PI / 2, name: "stageDeck");
            // LED skirt (white chevrons tinted by the material, scrolling with the tempo)
            var sk = new Canvas(512, 64).Fill("#000").Rect(0, 0, 512, 64).Fill("#fff");
            for (int i = 0; i < 16; i++) { float cx = i * 32; sk.Begin().MoveTo(cx, 10).LineTo(cx + 14, 32).LineTo(cx, 54).LineTo(cx + 8, 54).LineTo(cx + 22, 32).LineTo(cx + 8, 10).Close().DoFill(); }
            sk.Fill("rgba(255,255,255,0.35)");
            for (int i = 0; i < 64; i++) sk.Rect(i * 8 + 2, 2, 3, 3).Rect(i * 8 + 2, 59, 3, 3);
            skirt = Solid("#7dffb0", sk.ToTexture(true));
            skirt.mainTextureScale = new Vector2(5, 1);
            Put(G.Plane(21.4f, 0.82f), skirt, 0, 0.6f, -1.585f, name: "skirt");
            foreach (float y in new[] { 1.22f, 0.06f }) Box(N, "#ffffff", 0, y, -1.56f, 22, 0.07f, 0.09f);
            foreach (int sx in new[] { -1, 1 })
            {
                Put(G.Plane(SD - 0.4f, 0.82f), skirt, sx * 11.015f, 0.6f, SC, 0, sx * PI / 2, name: "skirtSide");
                foreach (float y in new[] { 1.22f, 0.06f }) Box(N, "#ffffff", sx * 11.04f, y, SC, 0.09f, 0.07f, SD);
            }
            foreach (float sx in new[] { -8.2f, 8.2f })
                for (int k = 0; k < 3; k++)
                {
                    Box(B, "#161a24", sx, 0.2f * (k + 1), -1.6f + 0.55f * (2 - k) + 0.28f, 2.2f, 0.4f * (k + 1), 0.55f);
                    Box(N2, "#ffffff", sx, 0.4f * (k + 1) + 0.01f, -1.6f + 0.55f * (2 - k) + 0.55f, 2.1f, 0.03f, 0.05f);
                }

            // raised dance floor: black platform with two-step stairs on three sides
            {
                const string black = "#0b0c11";
                float R = RISE, X = DX, Z0 = DZ0, Z1 = DZ1, W = STAIR;
                Box(B, black, 0, R / 2, (Z0 + Z1) / 2, X * 2, R, Z1 - Z0);
                foreach (var (top, off) in new[] { (R * 2 / 3, W / 4), (R / 3, W * 3 / 4) })
                {
                    Box(B, black, 0, top / 2, Z1 + off, (X + off + W / 4) * 2, top, W / 2);
                    Box(N2, "#ffffff", 0, top + 0.005f, Z1 + off + W / 4 - 0.03f, (X + off + W / 4) * 2, 0.03f, 0.05f);
                    foreach (int sx in new[] { -1, 1 })
                    {
                        Box(B, black, sx * (X + off), top / 2, (Z0 + Z1 + off) / 2, W / 2, top, Z1 + off - Z0);
                        Box(N2, "#ffffff", sx * (X + off + W / 4 - 0.03f), top + 0.005f, (Z0 + Z1 + off) / 2, 0.05f, 0.03f, Z1 + off - Z0);
                    }
                }
                Box(N, "#ffffff", 0, R + 0.005f, Z1 - 0.03f, X * 2, 0.04f, 0.06f);
                foreach (int sx in new[] { -1, 1 }) Box(N, "#ffffff", sx * (X - 0.03f), R + 0.005f, (Z0 + Z1) / 2, 0.06f, 0.04f, Z1 - Z0);
            }
            // checker tiles + their additive glow panels + neon grid lines
            tilesGlow = new Parts();
            var grid = new MeshBuild();
            var plate = G.Plane(1.02f, 1.02f);
            for (int j = 0; j < TROWS; j++)
                for (int i = 0; i < TCOLS; i++)
                {
                    float x = (i - (TCOLS - 1) / 2f) * 1.2f, z = -0.6f + j * 1.2f + 0.6f;
                    B.Add(G.Box, (i + j) % 2 == 0 ? "#3b4766" : "#232b40", x, RISE + 0.03f, z, 0, 0, 0, 1.14f, 0.06f, 1.14f, 0);
                    tilesGlow.Add(plate, x, RISE + 0.065f, z, 1, 1, 1, -PI / 2);
                }
            float gx0 = -TCOLS * 0.6f, gz0 = -0.6f, gz1 = -0.6f + TROWS * 1.2f;
            for (int i = 0; i <= TCOLS; i++) grid.Add(G.Box, "#ffffff", gx0 + i * 1.2f, RISE + 0.07f, (gz0 + gz1) / 2, 0, 0, 0, 0.035f, 0.01f, gz1 - gz0, 0);
            for (int j = 0; j <= TROWS; j++) grid.Add(G.Box, "#ffffff", 0, RISE + 0.07f, gz0 + j * 1.2f, 0, 0, 0, TCOLS * 1.2f, 0.01f, 0.035f, 0);
            Put(tilesGlow.Build("tileGlow"), Glow("#ffffff"), name: "tileGlow");
            gridMat = Glow("#7dffb0", null, 0.5f);
            Put(grid.ToMesh("grid"), gridMat, name: "grid");

            // crowd barricade in front of the stage
            foreach (int sx in new[] { -1, 1 })
            {
                float x0 = sx * 1.2f, x1 = sx * 7.4f, w = Mathf.Abs(x1 - x0);
                foreach (float y in new[] { 0.82f, 0.15f }) B.Add(G.Cylinder(1, 1, 1, 8), "#8d97aa", (x0 + x1) / 2, RISE + y, -0.95f, 0, 0, PI / 2, 0.035f, w, 0.035f, 0);
                for (float x = x0; Mathf.Abs(x) <= Mathf.Abs(x1) + 0.01f; x += sx * 0.22f) B.Add(G.Cyl6, "#8d97aa", x, RISE + 0.485f, -0.95f, 0, 0, 0, 0.015f, 0.67f, 0.015f, 0);
                foreach (float fx in new[] { x0, x1 }) Box(B, "#8d97aa", fx, RISE + 0.03f, -0.95f, 0.08f, 0.05f, 0.6f);
                SolidB(x0, -1.05f, x1, -0.85f);
            }

            // the DJ wall: glow screen behind the voxel EQ, LED pillars at the sides
            bgTex = new Texture2D(16, 256, TextureFormat.RGBA32, false, false) { wrapMode = TextureWrapMode.Clamp };
            Put(G.Plane(34, 17), Solid("#ffffff", bgTex), 0, 8.5f, -13, name: "glowWall");
            eq = new Parts();
            for (int col = 0; col < EQ_COLS; col++)
                for (int r = 0; r < EQ_ROWS; r++)
                    eq.Add(G.Box, (col - (EQ_COLS - 1) / 2f) * 0.98f, 1.2f + 0.45f + r * 0.98f, -10.5f, 0.8f, 0.8f, 0.8f);
            Put(eq.Build("eq"), Solid("#ffffff"), name: "eqWall");
            {
                float W = EQ_COLS * 0.98f + 0.5f, H = EQ_ROWS * 0.98f + 0.6f, z = -10.5f;
                Box(B, "#0b0c11", 0, 1.2f + H / 2, z - 0.6f, W, H, 0.3f);
                foreach (int sx in new[] { -1, 1 })
                {
                    Box(B, "#0b0c11", sx * (W / 2 - 0.05f), 1.2f + H / 2, z - 0.15f, 0.35f, H, 1.1f);
                    Box(N2, "#ffffff", sx * (W / 2 - 0.22f), 1.2f + H / 2, z + 0.42f, 0.05f, H, 0.05f);
                }
                Box(B, "#0b0c11", 0, 1.2f + H, z - 0.15f, W, 0.35f, 1.1f);
                Box(N2, "#ffffff", 0, 1.2f + H - 0.2f, z + 0.42f, W - 0.4f, 0.05f, 0.05f);
            }
            pillarTex = new Texture2D(8, 64, TextureFormat.RGBA32, false, false) { filterMode = FilterMode.Point, wrapMode = TextureWrapMode.Clamp };
            var pm = Solid("#ffffff", pillarTex);
            foreach (float x in new[] { -10.8f, 10.8f }) Put(G.MakeBox(1.1f, 12, 1.1f), pm, x, 6.4f, -7.5f, name: "pillar");
        }
    }
}
