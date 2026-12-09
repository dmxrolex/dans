// Crop plants per growth stage and the four farm animals, built from primitive shapes.
// Ported 1:1 from farmworld.js (plantsFor / sprout / plant / animalGeo).
using System;
using System.Collections.Generic;
using UnityEngine;
using G = Zuvo.Shapes;

namespace Zuvo.Farm
{
    public static class FarmArt
    {
        const float TAU = Mathf.PI * 2, PI = Mathf.PI;

        static readonly float[][] SPOTS6 = { new[] { -0.55f, -0.62f }, new[] { 0.55f, -0.62f }, new[] { -0.55f, 0f }, new[] { 0.55f, 0f }, new[] { -0.55f, 0.62f }, new[] { 0.55f, 0.62f } };
        static readonly float[][] SPOTS4 = { new[] { -0.5f, -0.5f }, new[] { 0.5f, -0.5f }, new[] { -0.5f, 0.5f }, new[] { 0.5f, 0.5f } };
        static readonly float[][] SPOTS2 = { new[] { -0.45f, -0.3f }, new[] { 0.45f, 0.35f } };
        static float[][] SpotsOf(string id) => id == "pumpkin" || id == "starfruit" ? SPOTS2 : id == "sunflower" || id == "corn" ? SPOTS4 : SPOTS6;

        static Func<float> Seeded(int i)
        {
            long s = (i + 1) * 9301L + 49297;
            return () => { s = (s * 9301 + 49297) % 233280; return s / 233280f; };
        }

        /// (plants, glow) meshes for one bed; glow is null when there is nothing glowing.
        public static (Mesh, Mesh) Plants(string id, string col, int stage, int plotIndex)
        {
            var B = new MeshBuild(); var L = new MeshBuild();
            var r = Seeded(plotIndex * 7 + id.Length);
            bool ripe = stage == 3;
            foreach (var sp in SpotsOf(id))
            {
                float s = stage == 2 ? 0.66f : 1;
                B.At(sp[0] + (r() - 0.5f) * 0.1f, 0, sp[1] + (r() - 0.5f) * 0.1f, r() * TAU, s);
                L.Base = B.Base;
                if (stage == 1) Sprout(B, id, r);
                else Plant(B, L, id, col, ripe, r);
            }
            return (B.ToMesh("crop"), L.Empty ? null : L.ToMesh("crop glow"));
        }

        static void Sprout(MeshBuild B, string id, Func<float> r)
        {
            bool big = id == "pumpkin" || id == "starfruit";
            B.Add(G.LowBall, "#6b4526", 0, 0.02f, 0, 0, 0, 0, 0.14f, 0.05f, 0.14f, 0);
            for (int k = 0; k < (big ? 3 : 2); k++)
                B.Add(G.Leaf, k % 2 == 1 ? "#6fdc5c" : "#58c84a", 0, 0.1f + k * 0.03f, 0, 0.5f + r() * 0.3f, k * 2.2f, 0, big ? 0.14f : 0.1f, 1, big ? 0.26f : 0.2f);
            B.Add(G.Cyl6, "#58b848", 0, 0.06f, 0, 0, 0, 0, 0.012f, 0.12f, 0.012f, 0);
        }

        static void Plant(MeshBuild B, MeshBuild L, string id, string col, bool ripe, Func<float> r)
        {
            const string green = "#4caf50", dark = "#2f8a3a", light = "#7ccf5a";
            string fruit = ripe ? col : "#9ccc65";
            switch (id)
            {
                case "wheat":
                {
                    string stalk = ripe ? "#d9b34a" : "#9ccc65", ear = ripe ? "#f2c94c" : "#b5dc7a";
                    for (int k = 0; k < 7; k++)
                    {
                        float a = k / 7f * TAU + r(), d = 0.03f + r() * 0.09f, x = Mathf.Cos(a) * d, z = Mathf.Sin(a) * d, lean = (r() - 0.5f) * 0.35f, h = 0.7f + r() * 0.25f;
                        B.Add(G.Cyl6, stalk, x, h / 2, z, lean * 0.6f, 0, lean, 0.012f, h, 0.012f, 0);
                        B.Add(G.LowBall, ear, x + lean * h * -0.9f, h + 0.08f, z + lean * h * 0.5f, lean * 0.6f, 0, lean, 0.035f, 0.12f, 0.035f);
                        if (k % 2 == 1) B.Add(G.Blade, stalk, x, 0.05f, z, 0, a, lean * 2, 0.06f, 0.35f, 1, 0);
                    }
                    break;
                }
                case "carrot":
                {
                    B.Add(G.LowBall, "#5a3519", 0, 0.02f, 0, 0, 0, 0, 0.13f, 0.05f, 0.13f, 0);
                    B.Add(G.Cone, fruit, 0, 0, 0, PI, 0, 0, 0.08f, 0.3f, 0.08f, 0).Add(G.Cyl, fruit, 0, 0.06f, 0, 0, 0, 0, 0.08f, 0.06f, 0.08f, 0);
                    for (int k = 0; k < 6; k++)
                    {
                        float a = k / 6f * TAU;
                        B.Add(G.Leaf, k % 2 == 1 ? green : light, Mathf.Cos(a) * 0.04f, 0.18f, Mathf.Sin(a) * 0.04f, -0.9f, a + PI / 2, 0, 0.06f, 1, 0.24f);
                        B.Add(G.Cyl6, green, Mathf.Cos(a) * 0.02f, 0.12f, Mathf.Sin(a) * 0.02f, Mathf.Sin(a) * 0.4f, 0, -Mathf.Cos(a) * 0.4f, 0.01f, 0.2f, 0.01f, 0);
                    }
                    break;
                }
                case "corn":
                {
                    B.Add(G.Cyl6, green, 0, 0.75f, 0, 0, 0, 0, 0.045f, 1.5f, 0.045f);
                    for (int k = 0; k < 5; k++) { float a = k * 2.4f; B.Add(G.Leaf, k % 2 == 1 ? dark : green, Mathf.Cos(a) * 0.05f, 0.35f + k * 0.22f, Mathf.Sin(a) * 0.05f, -0.4f, a + PI / 2, 0, 0.07f, 1, 0.42f); }
                    foreach (int s in new[] { -1, 1 })
                    {
                        B.Add(G.LowBall, ripe ? "#ffd23a" : "#b5dc7a", s * 0.1f, 0.9f + s * 0.12f, 0, 0, 0, s * -0.35f, 0.065f, 0.2f, 0.065f);
                        B.Add(G.Leaf, light, s * 0.1f, 0.85f + s * 0.12f, 0, 0, 0, s * -0.35f - 1.57f * s, 0.08f, 1, 0.16f, 0);
                    }
                    B.Add(G.Cone, ripe ? "#e0b95a" : "#9ccc65", 0, 1.58f, 0, 0, 0, 0, 0.06f, 0.2f, 0.06f);
                    break;
                }
                case "tomato":
                {
                    B.Add(G.Cyl6, "#a77b4f", 0, 0.45f, 0, 0, 0, 0, 0.018f, 0.9f, 0.018f, 0);
                    for (int k = 0; k < 3; k++) B.Add(G.Ico, k > 0 ? green : dark, (r() - 0.5f) * 0.12f, 0.28f + k * 0.17f, (r() - 0.5f) * 0.12f, 0, r() * 3, 0, 0.2f - k * 0.03f, 0.17f, 0.2f - k * 0.03f);
                    for (int k = 0; k < 5; k++)
                    {
                        float a = k * 1.3f + r(), y = 0.22f + (k % 3) * 0.15f;
                        B.Add(G.Ball, fruit, Mathf.Cos(a) * 0.19f, y, Mathf.Sin(a) * 0.19f, 0, 0, 0, ripe ? 0.07f : 0.05f);
                        B.Add(G.Cone4, dark, Mathf.Cos(a) * 0.19f, y + (ripe ? 0.07f : 0.05f), Mathf.Sin(a) * 0.19f, 0, 0, 0, 0.03f, 0.03f, 0.03f, 0);
                    }
                    break;
                }
                case "strawberry":
                {
                    for (int k = 0; k < 5; k++) { float a = k / 5f * TAU; B.Add(G.Leaf, k % 2 == 1 ? green : dark, Mathf.Cos(a) * 0.1f, 0.1f, Mathf.Sin(a) * 0.1f, -0.25f, a + PI / 2, 0, 0.09f, 1, 0.12f); }
                    for (int k = 0; k < 3; k++)
                    {
                        float a = k * 2.1f + r(), x = Mathf.Cos(a) * 0.16f, z = Mathf.Sin(a) * 0.16f;
                        B.Add(G.Cone, fruit, x, 0.1f, z, PI, 0, 0, ripe ? 0.06f : 0.045f, ripe ? 0.12f : 0.09f, ripe ? 0.06f : 0.045f).Add(G.Cone4, green, x, 0.17f, z, 0, 0, 0, 0.05f, 0.03f, 0.05f, 0);
                    }
                    if (!ripe) B.Add(G.Ball, "#ffffff", 0, 0.18f, 0, 0, 0, 0, 0.04f, 0.02f, 0.04f, 0);
                    break;
                }
                case "pumpkin":
                {
                    for (int k = 0; k < 3; k++)
                    {
                        float a = k * 2.1f + r();
                        B.Add(G.Cyl6, dark, Mathf.Cos(a) * 0.3f, 0.04f, Mathf.Sin(a) * 0.3f, 0, -a, PI / 2, 0.02f, 0.6f, 0.02f, 0);
                        B.Add(G.Leaf, k % 2 == 1 ? green : dark, Mathf.Cos(a) * 0.5f, 0.06f, Mathf.Sin(a) * 0.5f, 0, a, 0, 0.22f, 1, 0.22f);
                    }
                    float R = ripe ? 0.34f : 0.22f;
                    for (int k = 0; k < 8; k++) { float a = k / 8f * TAU; B.Add(G.Ball, fruit, Mathf.Cos(a) * R * 0.42f, R * 0.78f, Mathf.Sin(a) * R * 0.42f, 0, -a, 0, R * 0.62f, R * 0.72f, R * 0.62f); }
                    B.Add(G.Cyl6, "#6d4c2f", 0, R * 1.5f, 0, 0.2f, 0, 0.1f, 0.035f, 0.18f, 0.035f, 0).Add(G.Leaf, green, 0.08f, R * 1.4f, 0, 0, 0.5f, 0, 0.12f, 1, 0.12f);
                    break;
                }
                case "sunflower":
                {
                    B.Add(G.Cyl6, green, 0, 0.85f, 0, 0, 0, 0, 0.035f, 1.7f, 0.035f);
                    for (int k = 0; k < 4; k++) { float a = k * 1.9f; B.Add(G.Leaf, k % 2 == 1 ? dark : green, Mathf.Cos(a) * 0.08f, 0.4f + k * 0.28f, Mathf.Sin(a) * 0.08f, -0.5f, a + PI / 2, 0, 0.15f, 1, 0.2f); }
                    float hy = 1.72f; string petal = ripe ? "#ffcc00" : "#c5e1a5";
                    B.Add(G.Cyl, "#5d3a1a", 0, hy, 0.06f, PI / 2 - 0.35f, 0, 0, ripe ? 0.17f : 0.1f, 0.06f, ripe ? 0.17f : 0.1f);
                    for (int k = 0; k < 14; k++) { float a = k / 14f * TAU; B.Add(G.Petal, petal, 0, hy, 0.05f, PI / 2 - 0.35f, a, 0, ripe ? 0.2f : 0.11f); }
                    break;
                }
                case "frostberry":
                {
                    for (int k = 0; k < 3; k++) B.Add(G.Ico, k > 0 ? "#8fe0dc" : "#6cc8c8", (r() - 0.5f) * 0.14f, 0.2f + k * 0.1f, (r() - 0.5f) * 0.14f, 0, r() * 3, 0, 0.2f - k * 0.04f, 0.17f, 0.2f - k * 0.04f);
                    for (int k = 0; k < 3; k++) B.Add(G.Octa, "#e6fbff", (r() - 0.5f) * 0.3f, 0.42f, (r() - 0.5f) * 0.3f, 0, r() * 3, (r() - 0.5f) * 0.4f, 0.04f, 0.14f, 0.04f);
                    for (int k = 0; k < 6; k++) { float a = k * 1.05f + r(); (ripe ? L : B).Add(G.Ball, ripe ? "#7fe3ff" : "#c7e8e6", Mathf.Cos(a) * 0.2f, 0.2f + (k % 3) * 0.1f, Mathf.Sin(a) * 0.2f, 0, 0, 0, 0.055f); }
                    break;
                }
                case "starfruit":
                {
                    B.Add(G.Cyl6, "#8a5a32", 0, 0.45f, 0, 0, 0, 0.05f, 0.05f, 0.9f, 0.06f);
                    for (int k = 0; k < 4; k++) B.Add(G.Ico, k % 2 == 1 ? green : dark, (r() - 0.5f) * 0.3f, 1.0f + (r() - 0.5f) * 0.2f, (r() - 0.5f) * 0.3f, 0, r() * 3, 0, 0.32f, 0.26f, 0.32f);
                    for (int k = 0; k < 4; k++) { float a = k * 1.57f + r(); (ripe ? L : B).Add(G.Star, ripe ? "#ffe680" : "#cfe39a", Mathf.Cos(a) * 0.38f, 0.78f + (k % 2) * 0.22f, Mathf.Sin(a) * 0.38f, 0, a, 0, ripe ? 0.1f : 0.06f); }
                    break;
                }
                default: // moonflower
                {
                    for (int k = 0; k < 3; k++)
                    {
                        float a = k * 2.1f + r(), x = Mathf.Cos(a) * 0.1f, z = Mathf.Sin(a) * 0.1f, h = 0.55f + k * 0.12f;
                        B.Add(G.Cyl6, "#3f7a4a", x, h / 2, z, 0, 0, 0, 0.014f, h, 0.014f, 0).Add(G.Leaf, dark, x, 0.2f, z, -0.6f, a, 0, 0.08f, 1, 0.16f);
                        for (int j = 0; j < 5; j++) (ripe ? L : B).Add(G.Petal, ripe ? "#d9a6ff" : "#b7c9a8", x, h + 0.02f, z, -0.9f, j / 5f * TAU, 0, ripe ? 0.13f : 0.08f);
                        (ripe ? L : B).Add(G.Ball, "#fff6d0", x, h + 0.04f, z, 0, 0, 0, 0.035f);
                    }
                    if (ripe) for (int k = 0; k < 3; k++) L.Add(G.Ball, "#e9d4ff", (r() - 0.5f) * 0.6f, 0.9f + r() * 0.4f, (r() - 0.5f) * 0.6f, 0, 0, 0, 0.03f);
                    break;
                }
            }
        }

        // ---------------------------------------------------------------- animals
        public static readonly Dictionary<string, float> AnimalH = new Dictionary<string, float> { ["chicken"] = 0.75f, ["cow"] = 1.45f, ["sheep"] = 1.05f, ["pig"] = 0.95f };
        public static readonly Dictionary<string, float> AnimalSpeed = new Dictionary<string, float> { ["chicken"] = 0.9f, ["cow"] = 0.5f, ["sheep"] = 0.6f, ["pig"] = 0.7f };
        public static readonly Dictionary<string, string> FeedCol = new Dictionary<string, string> { ["chicken"] = "#e8c15a", ["cow"] = "#ffd23a", ["sheep"] = "#ff8a2a", ["pig"] = "#ff3b30" };
        static readonly Dictionary<string, Mesh> animalCache = new Dictionary<string, Mesh>();

        public static Mesh Animal(string id)
        {
            if (animalCache.TryGetValue(id, out Mesh m)) return m;
            var b = new MeshBuild();
            int[] sides = { -1, 1 };
            if (id == "chicken")
            {
                b.Add(G.Ball, "#ffffff", 0, 0.32f, 0, 0, 0, 0, 0.22f, 0.2f, 0.28f).Add(G.Ball, "#ffffff", 0, 0.52f, 0.18f, 0, 0, 0, 0.12f)
                 .Add(G.Cone4, "#ffb020", 0, 0.5f, 0.31f, PI / 2, 0, 0, 0.035f, 0.1f, 0.035f, 0).Add(G.Box, "#ff3b30", 0, 0.66f, 0.17f, 0, 0, 0, 0.04f, 0.08f, 0.12f, 0)
                 .Add(G.Ball, "#ff3b30", 0, 0.43f, 0.27f, 0, 0, 0, 0.03f, 0.05f, 0.03f, 0).Add(G.Cone, "#f2f2f2", 0, 0.42f, -0.27f, -0.9f, 0, 0, 0.12f, 0.22f, 0.08f)
                 .Add(G.Ball, "#1a1a1a", 0.075f, 0.55f, 0.26f, 0, 0, 0, 0.018f, 0.018f, 0.018f, 0).Add(G.Ball, "#1a1a1a", -0.075f, 0.55f, 0.26f, 0, 0, 0, 0.018f, 0.018f, 0.018f, 0);
                foreach (int s in sides) b.Add(G.Cyl, "#ffb020", s * 0.08f, 0.08f, 0, 0, 0, 0, 0.02f, 0.16f, 0.02f, 0).Add(G.Leaf, "#f4f4f4", s * 0.2f, 0.34f, -0.02f, 0, 0, s * 1.3f, 0.14f, 1, 0.2f, 0);
            }
            else if (id == "cow")
            {
                b.Add(G.Ball, "#ffffff", 0, 0.82f, 0, 0, 0, 0, 0.4f, 0.36f, 0.62f);
                foreach (var q in new[] { new[] { 0.33f, 0.9f, 0.15f, 0.2f }, new[] { -0.32f, 0.8f, -0.2f, 0.22f }, new[] { 0.25f, 1.05f, -0.3f, 0.16f }, new[] { -0.2f, 1.08f, 0.25f, 0.14f } })
                    b.Add(G.Ball, "#2a2a2a", q[0], q[1], q[2], 0, 0, 0, Mathf.Abs(q[0]) > 0.3f ? 0.08f : q[3], q[3], q[3], 0);
                b.Add(G.Ball, "#ffffff", 0, 1.05f, 0.62f, 0, 0, 0, 0.22f, 0.22f, 0.26f).Add(G.Ball, "#ffb3b3", 0, 0.95f, 0.84f, 0, 0, 0, 0.17f, 0.12f, 0.1f, 0)
                 .Add(G.Ball, "#5a2a2a", 0.06f, 0.96f, 0.93f, 0, 0, 0, 0.025f, 0.025f, 0.02f, 0).Add(G.Ball, "#5a2a2a", -0.06f, 0.96f, 0.93f, 0, 0, 0, 0.025f, 0.025f, 0.02f, 0)
                 .Add(G.Ball, "#1a1a1a", 0.1f, 1.13f, 0.8f, 0, 0, 0, 0.03f, 0.03f, 0.02f, 0).Add(G.Ball, "#1a1a1a", -0.1f, 1.13f, 0.8f, 0, 0, 0, 0.03f, 0.03f, 0.02f, 0)
                 .Add(G.Ball, "#ffb3b3", 0, 0.5f, -0.12f, 0, 0, 0, 0.12f, 0.08f, 0.12f, 0);
                foreach (int s in sides)
                {
                    b.Add(G.Cone, "#f2e6c8", s * 0.14f, 1.3f, 0.58f, 0, 0, s * -0.5f, 0.04f, 0.16f, 0.04f, 0).Add(G.Leaf, "#2a2a2a", s * 0.24f, 1.15f, 0.56f, 0, 0, s * 1.2f, 0.1f, 1, 0.07f, 0);
                    foreach (float z in new[] { -0.38f, 0.38f }) b.Add(G.Cyl, "#ffffff", s * 0.22f, 0.27f, z, 0, 0, 0, 0.07f, 0.54f, 0.07f).Add(G.Cyl, "#3a2a20", s * 0.22f, 0.04f, z, 0, 0, 0, 0.075f, 0.08f, 0.075f, 0);
                }
                b.Add(G.Cyl6, "#2a2a2a", 0, 0.7f, -0.62f, 0.35f, 0, 0, 0.02f, 0.5f, 0.02f, 0);
            }
            else if (id == "sheep")
            {
                foreach (var q in new[] { new[] { 0f, 0.62f, 0f, 0.3f }, new[] { 0.17f, 0.64f, 0.17f, 0.22f }, new[] { -0.17f, 0.64f, 0.17f, 0.22f }, new[] { 0.17f, 0.64f, -0.2f, 0.22f }, new[] { -0.17f, 0.64f, -0.2f, 0.22f }, new[] { 0f, 0.8f, 0f, 0.24f }, new[] { 0f, 0.66f, -0.3f, 0.2f }, new[] { 0f, 0.7f, 0.28f, 0.2f } })
                    b.Add(G.Ico, "#fbf8f0", q[0], q[1], q[2], 0, q[0] * 9, 0, q[3]);
                b.Add(G.Ball, "#3a3030", 0, 0.74f, 0.43f, 0, 0, 0, 0.14f, 0.16f, 0.18f).Add(G.Ico, "#fbf8f0", 0, 0.88f, 0.4f, 0, 0, 0, 0.11f)
                 .Add(G.Ball, "#ffffff", 0.06f, 0.78f, 0.58f, 0, 0, 0, 0.03f, 0.03f, 0.02f, 0).Add(G.Ball, "#ffffff", -0.06f, 0.78f, 0.58f, 0, 0, 0, 0.03f, 0.03f, 0.02f, 0);
                foreach (int s in sides)
                {
                    b.Add(G.Leaf, "#3a3030", s * 0.15f, 0.78f, 0.4f, 0, 0, s * 1.4f, 0.08f, 1, 0.05f, 0);
                    foreach (float z in new[] { -0.2f, 0.2f }) b.Add(G.Cyl, "#3a3030", s * 0.13f, 0.2f, z, 0, 0, 0, 0.045f, 0.4f, 0.045f);
                }
            }
            else // pig
            {
                b.Add(G.Ball, "#ffb3c1", 0, 0.48f, 0, 0, 0, 0, 0.34f, 0.3f, 0.46f).Add(G.Ball, "#ffb3c1", 0, 0.58f, 0.4f, 0, 0, 0, 0.22f)
                 .Add(G.Cyl, "#ff8fa6", 0, 0.54f, 0.62f, PI / 2, 0, 0, 0.1f, 0.08f, 0.08f).Add(G.Ball, "#c25a72", 0.04f, 0.54f, 0.665f, 0, 0, 0, 0.02f, 0.025f, 0.01f, 0).Add(G.Ball, "#c25a72", -0.04f, 0.54f, 0.665f, 0, 0, 0, 0.02f, 0.025f, 0.01f, 0)
                 .Add(G.Ball, "#1a1a1a", 0.09f, 0.66f, 0.56f, 0, 0, 0, 0.025f, 0.025f, 0.02f, 0).Add(G.Ball, "#1a1a1a", -0.09f, 0.66f, 0.56f, 0, 0, 0, 0.025f, 0.025f, 0.02f, 0)
                 .Add(G.Ball, "#ff8fa6", 0, 0.55f, -0.46f, 0, 0, 0, 0.05f, 0.05f, 0.05f, 0);
                foreach (int s in sides)
                {
                    b.Add(G.Cone, "#ff9fb4", s * 0.13f, 0.8f, 0.38f, 0.5f, 0, s * -0.3f, 0.07f, 0.13f, 0.04f, 0);
                    foreach (float z in new[] { -0.25f, 0.25f }) b.Add(G.Cyl, "#ffa3b6", s * 0.18f, 0.12f, z, 0, 0, 0, 0.06f, 0.24f, 0.06f);
                }
            }
            return animalCache[id] = b.ToMesh("animal " + id);
        }

        /// A round, bouncy slime (Gloop, the free starter character) until the pixel
        /// characters are ported: body, shine, eyes, mouth.
        public static Mesh Slime()
        {
            var b = new MeshBuild();
            b.Add(G.Ball, "#ff7ac8", 0, 0.42f, 0, 0, 0, 0, 0.42f, 0.4f, 0.42f, 0)
             .Add(G.Ball, "#ff9bd8", 0, 0.12f, 0, 0, 0, 0, 0.5f, 0.14f, 0.5f, 0)
             .Add(G.Ball, "#ffffff", -0.16f, 0.66f, 0.26f, 0, 0, 0, 0.07f, 0.05f, 0.04f, 0)
             .Add(G.Ball, "#ffffff", 0.12f, 0.5f, 0.36f, 0, 0, 0, 0.075f, 0.09f, 0.05f, 0)
             .Add(G.Ball, "#ffffff", -0.12f, 0.5f, 0.36f, 0, 0, 0, 0.075f, 0.09f, 0.05f, 0)
             .Add(G.Ball, "#2a1430", 0.12f, 0.5f, 0.4f, 0, 0, 0, 0.042f, 0.055f, 0.03f, 0)
             .Add(G.Ball, "#2a1430", -0.12f, 0.5f, 0.4f, 0, 0, 0, 0.042f, 0.055f, 0.03f, 0)
             .Add(G.Ball, "#ffffff", 0.135f, 0.52f, 0.425f, 0, 0, 0, 0.014f, 0.014f, 0.01f, 0)
             .Add(G.Ball, "#ffffff", -0.105f, 0.52f, 0.425f, 0, 0, 0, 0.014f, 0.014f, 0.01f, 0)
             .Add(G.Ball, "#c2185b", 0, 0.38f, 0.39f, 0, 0, 0, 0.05f, 0.025f, 0.03f, 0)
             .Add(G.Ball, "#ff4f9a", 0.25f, 0.42f, 0.3f, 0, 0, 0, 0.05f, 0.03f, 0.02f, 0)
             .Add(G.Ball, "#ff4f9a", -0.25f, 0.42f, 0.3f, 0, 0, 0, 0.05f, 0.03f, 0.02f, 0);
            return b.ToMesh("slime");
        }
    }
}
