// The disco ball (port of web/js/discoball.js): ~500 mirror tiles on a dark core, lit by
// three coloured pin spots. Each tile's colour is a cheap fake reflection; reflected rays
// fan out and their light spots sweep over the deck as it turns. The show follows the
// music: dark (breaks), slow, fast (builds), drop. `Dark` dims the rest of the club.
using System.Collections.Generic;
using UnityEngine;
using G = Zuvo.Shapes;
using static Zuvo.Club.Kit;

namespace Zuvo.Club
{
    public class DiscoBall
    {
        const float R = 1.25f, TILE = 0.2f;
        const int N_RAYS = 26, N_SPOTS = 70;
        static readonly Vector3 ROOM = new Vector3(16.9f, 16.9f, 0); // x, h
        const float ZB = -12.9f, ZF = 21.9f;

        readonly Vector3 pos;
        readonly Transform spinner;
        readonly Parts tiles = new Parts();
        readonly List<Vector3> normals = new List<Vector3>();
        readonly float[] phase;
        readonly Material haloMat;
        readonly Transform halo;
        class Pin { public Vector3 from, dir, toLight; public float hue; public Color color; public bool on; public Renderer beam; }
        readonly Pin[] pins;
        class Ray { public Transform t; public Renderer r; public Vector3 n; public int pin; public float seed; }
        readonly List<Ray> rays = new List<Ray>();
        readonly Vector3[] spotN; readonly int[] spotPin; readonly float[] spotSeed;
        readonly Mesh spotMesh; readonly Vector3[] spotV; readonly Color[] spotC;
        float spin;
        public string Mode = "slow";
        public float Dark;

        public DiscoBall(Transform root, Vector3 p, float hangY, Texture2D glowTex)
        {
            pos = p;
            var group = Obj.Group(root, p.x, p.y, p.z, "discoBall").transform;
            spinner = Obj.Group(group, 0, 0, 0, "spinner").transform;
            Obj.Mesh(spinner, G.Sphere(R * 0.985f, 24, 16), Mat.Unlit("#0b0c14", null, opaque: true));

            int ringsN = Mathf.RoundToInt(PI * R / TILE);
            for (int i = 1; i < ringsN; i++)
            {
                float phi = (float)i / ringsN * PI;
                int n = Mathf.Max(4, Mathf.RoundToInt(TAU * R * Mathf.Sin(phi) / TILE));
                for (int j = 0; j < n; j++)
                {
                    float th = (j + (i % 2) * 0.5f) / n * TAU;
                    normals.Add(new Vector3(Mathf.Sin(phi) * Mathf.Cos(th), Mathf.Cos(phi), Mathf.Sin(phi) * Mathf.Sin(th)));
                }
            }
            var quad = G.Plane(TILE * 0.9f, TILE * 0.9f);
            foreach (var nv in normals) tiles.Add(quad, Matrix4x4.TRS(nv * R, Quaternion.FromToRotation(Vector3.forward, nv), Vector3.one));
            Obj.Mesh(spinner, tiles.Build("mirrorTiles"), Mat.Unlit("#ffffff", null, opaque: true, fog: false));
            phase = new float[normals.Count];
            for (int k = 0; k < phase.Length; k++) phase[k] = Random.value * TAU;

            Obj.Mesh(group, G.Cylinder(0.14f, 0.2f, 0.22f, 12), Mat.Lit("#2a2d38"), 0, R + 0.05f, 0);
            float len = hangY - p.y - R;
            Obj.Mesh(group, G.Cylinder(0.035f, 0.035f, len, 6), Mat.Lit("#20232c"), 0, R + len / 2, 0);

            haloMat = Mat.Unlit("#ffffff", glowTex, additive: true, fog: false, opacity: 0.5f);
            halo = Obj.Mesh(group, Obj.Quad, haloMat, name: "halo").transform;
            halo.localScale = new Vector3(7, 7, 1);
            halo.gameObject.AddComponent<Billboard>();

            pins = new[]
            {
                new Pin { from = new Vector3(-9, 15.5f, -6), hue = 300 },
                new Pin { from = new Vector3(9, 15.5f, -6), hue = 190 },
                new Pin { from = new Vector3(0, 15.8f, 14), hue = 50 },
            };
            var pinMesh = new MeshBuild().Add(G.Cylinder(0.05f, 0.35f, 1, 10, false, true), "#ffffff", 0, -0.5f, 0, 0, 0, 0, 1, 1, 1, 0).ToMesh("pin");
            var addMat = Mat.Unlit("#ffffff", null, additive: true, fog: false);
            foreach (var pin in pins)
            {
                pin.dir = (pos - pin.from).normalized; pin.toLight = -pin.dir;
                var go = Obj.Mesh(root, pinMesh, addMat, pin.from.x, pin.from.y, pin.from.z, name: "pinSpot");
                go.transform.localRotation = Quaternion.FromToRotation(Vector3.down, Conv.P(pin.dir));
                go.transform.localScale = new Vector3(1, Vector3.Distance(pin.from, pos) - R * 0.6f, 1);
                pin.beam = go.GetComponent<Renderer>();
            }
            var rayMesh = new MeshBuild().Add(G.Cylinder(0.012f, 0.16f, 1, 6, false, true), "#ffffff", 0, 0.5f, 0, 0, 0, 0, 1, 1, 1, 0).ToMesh("ray");
            for (int i = 0; i < N_RAYS; i++)
            {
                var go = Obj.Mesh(root, rayMesh, addMat, p.x, p.y, p.z, name: "ray");
                rays.Add(new Ray { t = go.transform, r = go.GetComponent<Renderer>(), n = normals[Random.Range(0, normals.Count)], pin = i % 3, seed = Random.value * 10 });
            }
            // light spots: one dynamic mesh of camera-facing quads
            spotN = new Vector3[N_SPOTS]; spotPin = new int[N_SPOTS]; spotSeed = new float[N_SPOTS];
            for (int i = 0; i < N_SPOTS; i++) { spotN[i] = normals[Random.Range(0, normals.Count)]; spotPin[i] = i % 3; spotSeed[i] = Random.value * 10; }
            spotMesh = new Mesh { name = "spots" }; spotMesh.MarkDynamic();
            spotV = new Vector3[N_SPOTS * 4]; spotC = new Color[N_SPOTS * 4];
            var uv = new Vector2[N_SPOTS * 4]; var idx = new int[N_SPOTS * 6];
            for (int i = 0; i < N_SPOTS; i++)
            {
                uv[i * 4] = new Vector2(0, 0); uv[i * 4 + 1] = new Vector2(1, 0); uv[i * 4 + 2] = new Vector2(1, 1); uv[i * 4 + 3] = new Vector2(0, 1);
                idx[i * 6] = i * 4; idx[i * 6 + 1] = i * 4 + 2; idx[i * 6 + 2] = i * 4 + 1; idx[i * 6 + 3] = i * 4; idx[i * 6 + 4] = i * 4 + 3; idx[i * 6 + 5] = i * 4 + 2;
            }
            spotMesh.vertices = spotV; spotMesh.uv = uv; spotMesh.colors = spotC; spotMesh.triangles = idx;
            spotMesh.bounds = new Bounds(Vector3.zero, Vector3.one * 200);
            var spotTex = new Canvas(64, 64).FillRadial(32, 32, 0, 32, 32, 32, 0, "rgba(255,255,255,1)", 0.45, "rgba(255,255,255,0.85)", 1, "rgba(255,255,255,0)").Rect(0, 0, 64, 64).ToTexture();
            var sg = new GameObject("discoSpots"); sg.transform.SetParent(root.parent, false);
            sg.AddComponent<MeshFilter>().sharedMesh = spotMesh;
            var sr = sg.AddComponent<MeshRenderer>(); sr.sharedMaterial = Mat.Unlit("#ffffff", spotTex, additive: true, fog: false);
            sr.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
        }

        string PickMode(Tl tl)
        {
            string n = tl.section.name;
            if (n == "break") return "dark";
            if (n == "drop") return "drop";
            if (n == "build") return "fast";
            uint h = (uint)(tl.bar / 2) * 2654435761u + (uint)(tl.track.index * 131);
            h ^= h >> 13;
            if (n == "groove" && h % 7 == 0) return "dark";
            if (n == "groove" && h % 5 == 0) return "fast";
            return "slow";
        }

        static Vector3 RotY(Vector3 v, float a) { float c = Mathf.Cos(a), s = Mathf.Sin(a); return new Vector3(v.x * c + v.z * s, v.y, -v.x * s + v.z * c); }

        static float HitRoom(Vector3 o, Vector3 d, out Vector3 hit)
        {
            float best = float.MaxValue;
            void Test(float tt) { if (tt > 0.01f && tt < best) best = tt; }
            if (d.y < 0) Test((0.06f - o.y) / d.y);
            if (d.y > 0) Test((ROOM.y - o.y) / d.y);
            if (d.x > 0) Test((ROOM.x - o.x) / d.x);
            if (d.x < 0) Test((-ROOM.x - o.x) / d.x);
            if (d.z < 0) Test((ZB - o.z) / d.z);
            if (d.z > 0) Test((ZF - o.z) / d.z);
            hit = o + d * best;
            return best;
        }

        public void Update(Tl tl, float hue, float t, float dt, Transform cam)
        {
            string mode = Mode = PickMode(tl);
            float kick = tl.kick, e = tl.energy;
            bool beatHit = tl.beatPhase < 0.1f;
            float darkT = mode == "dark" ? 0.8f : mode == "drop" && beatHit && Mathf.FloorToInt(tl.beatF) % 8 == 7 ? 0.65f : 0;
            Dark += (darkT - Dark) * Mathf.Min(1, dt * (darkT > Dark ? 6 : 2.5f));

            float speed = mode == "dark" ? 0.18f : mode == "slow" ? 0.35f : mode == "fast" ? 0.8f + 0.6f * tl.sectionProgress : 1.25f;
            spin += dt * speed;
            spinner.localRotation = Conv.Yaw(spin);

            for (int i = 0; i < 3; i++)
            {
                var pin = pins[i];
                pin.on = mode != "dark" || i == 0;
                float h = mode == "drop" ? hue + i * 120 + Mathf.Floor(tl.beatF / 2) * 45 : mode == "slow" ? hue + i * 50 : hue + i * 90;
                pin.color = Col.Hsl(h, mode == "dark" ? 0.2f : 0.95f, 0.62f);
                Color bc = pin.color; bc.a = pin.on ? (mode == "drop" ? 0.18f + 0.25f * kick : 0.14f) : 0;
                Tint.Set(pin.beam, bc);
            }

            // tiles: fake glass reflection (three.js coordinates)
            Vector3 view = (Conv.P(cam.position) - pos).normalized;
            float sharp = mode == "drop" ? 18 : 30, sparkle = mode == "drop" ? 0.9f : mode == "fast" ? 0.6f : 0.3f;
            for (int k = 0; k < normals.Count; k++)
            {
                Vector3 nv = RotY(normals[k], spin);
                float vn = Vector3.Dot(view, nv);
                Vector3 r = nv * (2 * vn) - view;
                float amb = (0.12f + 0.36f * (r.y * 0.5f + 0.5f)) * (1 - Dark * 0.55f) * (vn > 0 ? 1 : 0.4f);
                Color c = Col.Hsl(hue + r.x * 140 + r.z * 90 + phase[k] * 12 + t * 20, 0.9f, amb);
                foreach (var pin in pins)
                {
                    if (!pin.on) continue;
                    float d = Vector3.Dot(r, pin.toLight);
                    if (d > 0.6f) { float g = Mathf.Pow(d, sharp) * 2.4f; c.r += pin.color.r * g; c.g += pin.color.g * g; c.b += pin.color.b * g; }
                }
                float tw = Mathf.Pow(Mathf.Max(0, Mathf.Sin(t * 9 + phase[k] * 7)), 24) * sparkle * (vn > 0.2f ? 1 : 0);
                c.r += tw; c.g += tw; c.b += tw;
                tiles.Set(k, c);
            }
            tiles.Apply();

            Color hc = Col.Hsl(hue + 30 * Mathf.Sin(t * 0.5f), 0.7f, 0.75f);
            hc.a = (mode == "dark" ? 0.18f : 0.28f) + 0.35f * kick * e;
            haloMat.color = hc;
            float hs = 6 + 2 * kick * e; halo.localScale = new Vector3(hs, hs, 1);

            float rayOn = mode == "dark" ? 0.12f : mode == "slow" ? 0.16f : mode == "fast" ? (beatHit ? 0.5f : 0.18f) : 0.25f + 0.45f * kick;
            foreach (var ray in rays)
            {
                var pin = pins[ray.pin];
                Vector3 nv = RotY(ray.n, spin);
                if (!pin.on || Vector3.Dot(pin.dir, nv) > 0) { Tint.Set(ray.r, Color.clear); continue; }
                Vector3 r = pin.dir - nv * (2 * Vector3.Dot(pin.dir, nv));
                float dist = HitRoom(pos, r, out _);
                ray.t.localRotation = Quaternion.FromToRotation(Vector3.up, Conv.P(r));
                ray.t.localScale = new Vector3(1, Mathf.Min(dist, 40), 1);
                Color rc = pin.color; rc.a = rayOn * (0.6f + 0.4f * Mathf.Sin(t * 3 + ray.seed));
                Tint.Set(ray.r, rc);
            }

            float spotOn = mode == "dark" ? 0.5f : mode == "slow" ? 0.55f : mode == "fast" ? (beatHit ? 1 : 0.6f) : 0.55f + 0.45f * kick;
            int shown = 0, limit = mode == "dark" ? 26 : N_SPOTS;
            Vector3 right = cam.right, up = cam.up;
            for (int i = 0; i < N_SPOTS; i++)
            {
                var pin = pins[spotPin[i]];
                Vector3 nv = RotY(spotN[i], spin);
                int v = i * 4;
                if (!pin.on || Vector3.Dot(pin.dir, nv) > 0 || shown >= limit)
                {
                    spotC[v] = spotC[v + 1] = spotC[v + 2] = spotC[v + 3] = Color.clear;
                    continue;
                }
                shown++;
                Vector3 r = pin.dir - nv * (2 * Vector3.Dot(pin.dir, nv));
                float dist = HitRoom(pos, r, out Vector3 hit);
                float size = (0.3f + dist * 0.035f) / 2;
                Vector3 w = Conv.P(hit);
                spotV[v] = w - right * size - up * size; spotV[v + 1] = w + right * size - up * size;
                spotV[v + 2] = w + right * size + up * size; spotV[v + 3] = w - right * size + up * size;
                Color sc = Color.Lerp(pin.color, Color.white, 0.35f).linear;
                sc.a = spotOn * (0.7f + 0.3f * Mathf.Sin(t * 6 + spotSeed[i]));
                spotC[v] = spotC[v + 1] = spotC[v + 2] = spotC[v + 3] = sc;
            }
            spotMesh.vertices = spotV; spotMesh.colors = spotC;
        }
    }
}
