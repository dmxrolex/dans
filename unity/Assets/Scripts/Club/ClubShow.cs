// The club's light show every frame (stage3d.js draw/updateTiles/updateEq/updateBeams/
// updateLasers/updateScenery + venue.js update): all driven by the shared beat.
using UnityEngine;
using static Zuvo.Club.Kit;

namespace Zuvo.Club
{
    public partial class ClubWorld
    {
        static Color H(float h, float s, float l) => Col.Hsl(h, s, l);
        static Color Mul(Color c, float k) => new Color(c.r * k, c.g * k, c.b * k, c.a);

        public void Show(double serverMs, float t, float dt)
        {
            var tl = Now = Beat.At(serverMs);
            float e = tl.energy, kick = tl.kick;
            int beat = Mathf.FloorToInt(tl.beatF);
            bool drop = tl.isDrop, brk = tl.section.name == "break";
            float hue = tl.track.hue + (drop ? Mathf.Floor(tl.beatF / 8) * 40 : 0);
            var cam = Cam;
            if (cam) disco.Update(tl, hue, t, dt, cam);
            float dark = disco.Dark;

            Color night = Col.Hex(NIGHT);
            Color fogCol = H(hue, 0.45f, (brk ? 0.35f : 0.62f + 0.08f * kick * e) * (1 - 0.7f * dark));
            RenderSettings.fogColor = Mul(Color.Lerp(night, fogCol, 0.18f), 1 - 0.5f * dark);
            sun.intensity = 0.75f * (1 - 0.8f * dark);
            RenderSettings.ambientIntensity = 1 - 0.72f * dark;
            PaintBackdrop(hue, e * (1 - dark), kick, brk || dark > 0.5f);
            neon.color = H(hue + 60, 1, 0.6f + 0.2f * kick);
            Color gc = H(hue + 30, 0.8f, 0.8f); gc.a = 0.5f; glowMat.color = gc;

            Tiles(tl, hue);
            Eq(tl, hue, t);
            Beams(tl, hue, t);
            Lasers(tl, hue, t);
            Scenery(tl, hue, t);
            Venue(tl, hue, t, dt, beat, drop);
            UpdateIsland(t);
            UpdateProps(tl, t);
        }

        void PaintBackdrop(float hue, float e, float kick, bool brk)
        {
            string key = Mathf.Round(hue) + "|" + Mathf.Round(e * 20) + "|" + Mathf.Round(kick * 8) + "|" + brk;
            if (key == bgKey) return;
            bgKey = key;
            float L = brk ? 0.5f : 1;
            // three.js canvas y=0 is the top; the texture's row 0 is the bottom
            Color c0 = H(hue + 180, 0.45f, 0.07f * L), c1 = H(hue + 190, 0.5f, (0.14f + 0.08f * e) * L),
                  c2 = H(hue + 40, 0.7f, (0.40f + 0.14f * kick * e) * L), c3 = H(hue + 40, 0.6f, 0.45f * L);
            var px = new Color32[16 * 256];
            for (int y = 0; y < 256; y++)
            {
                float v = 1 - y / 255f; // 0 = top
                Color c = v < 0.45f ? Color.Lerp(c0, c1, v / 0.45f) : v < 0.7f ? Color.Lerp(c1, c2, (v - 0.45f) / 0.25f) : Color.Lerp(c2, c3, (v - 0.7f) / 0.3f);
                Color32 c32 = c;
                for (int x = 0; x < 16; x++) px[y * 16 + x] = c32;
            }
            bgTex.SetPixels32(px); bgTex.Apply(false);
        }

        void Tiles(Tl tl, float hue)
        {
            int beat = Mathf.FloorToInt(tl.beatF), bar = Mathf.FloorToInt(tl.beatF / 4);
            int mode = tl.section.name == "break" ? 3 : bar % 3;
            Color lit = H(hue, 0.9f, 0.62f), lit2 = H(hue + 120, 0.9f, 0.62f);
            float amt = (0.35f + 0.65f * tl.energy) * (0.55f + 0.45f * tl.kick);
            int k = 0;
            for (int j = 0; j < TROWS; j++)
                for (int i = 0; i < TCOLS; i++)
                {
                    bool on;
                    if (mode == 0) on = (i + j + beat) % 2 == 0;
                    else if (mode == 1) on = (i + j) % 4 == beat % 4;
                    else if (mode == 2) { float d = Mathf.Abs(i - (TCOLS - 1) / 2f) + j * 0.6f; on = Mathf.FloorToInt(d / 1.6f) == beat % 5; }
                    else on = (i * 7 + j * 3 + beat) % 9 == 0;
                    tilesGlow.Set(k++, on ? Mul((i + j) % 2 == 1 ? lit : lit2, amt) : Mul(lit, 0.05f));
                }
            tilesGlow.Apply();
            Color g = H(hue + 60, 1, 0.6f); g.a = 0.05f + 0.5f * tl.kick * tl.kick * tl.energy;
            gridMat.color = g;
        }

        void Eq(Tl tl, float hue, float t)
        {
            Color off = Col.Hex("#06070c");
            float kickL = tl.kick * tl.kick * (0.35f + 0.65f * tl.energy);
            Color lo = H(hue + 40, 0.9f, 0.04f + 0.14f * kickL), hi = H(hue + 80, 0.9f, 0.09f + 0.3f * kickL);
            Color tip = Mul(H(hue + 60, 0.85f, 0.62f), 1.15f + 0.7f * kickL);
            for (int col = 0; col < EQ_COLS; col++)
            {
                float mir = Mathf.Abs(col - (EQ_COLS - 1) / 2f) / (EQ_COLS / 2f);
                float wob = 0.5f + 0.5f * Mathf.Sin(t * 2.3f + col * 0.9f) * Mathf.Sin(t * 1.1f + col * 0.37f);
                float v = 0.08f + (tl.kick * (1 - mir * 0.7f) * 0.6f + wob * wob * 0.5f) * (0.45f + 0.55f * tl.energy);
                if (Spec != null)
                {
                    int bin = Mathf.Min(Spec.Length - 2, Mathf.FloorToInt(1 + Mathf.Pow(mir, 1.6f) * 70));
                    float sv = (Spec[bin] + Spec[bin + 1]) / 510f;
                    ref Vector2 G = ref eqGain[col];
                    G.x = sv < G.x ? Mathf.Lerp(G.x, sv, 0.25f) : Mathf.Lerp(G.x, sv, 0.01f);
                    G.y = sv > G.y ? Mathf.Lerp(G.y, sv, 0.5f) : Mathf.Lerp(G.y, sv, 0.006f);
                    float n = Mathf.Clamp01((sv - G.x) / Mathf.Max(0.08f, G.y - G.x));
                    v = 0.08f + Mathf.Pow(n, 1.3f) * (0.7f + 0.25f * tl.energy) + tl.kick * 0.12f * (1 - mir);
                }
                float target = Mathf.Clamp(v, 0.05f, 1) * EQ_ROWS;
                eqH[col] = target > eqH[col] ? Mathf.Lerp(eqH[col], target, 0.55f) : Mathf.Lerp(eqH[col], target, 0.12f);
                int rows = Mathf.Max(1, Mathf.RoundToInt(eqH[col]));
                for (int r = 0; r < EQ_ROWS; r++)
                    eq.Set(col * EQ_ROWS + r, r < rows ? (r == rows - 1 ? tip : Color.Lerp(lo, hi, (float)r / EQ_ROWS)) : off);
            }
            eq.Apply();
        }
        readonly Vector2[] eqGain = NewGain();
        static Vector2[] NewGain() { var g = new Vector2[EQ_COLS]; for (int i = 0; i < g.Length; i++) g[i] = new Vector2(0.5f, 0.6f); return g; }

        void Beams(Tl tl, float hue, float t)
        {
            float speed = tl.isDrop ? 1.5f : tl.section.name == "build" ? 0.9f : 0.45f;
            bool brk = tl.section.name == "break";
            for (int i = 0; i < beams.Count; i++)
            {
                var b = beams[i];
                b.g.localRotation = Conv.Rot(-0.35f + Mathf.Sin(t * speed * 0.7f + i) * 0.25f, 0, Mathf.Sin(t * speed + i * 1.3f) * 0.55f);
                Color c = H(hue + (i % 3) * 60, 0.7f, 0.75f);
                Tint.Set(b.beam, c, (brk ? 0.12f : 0.18f + 0.22f * tl.energy) * (0.75f + 0.35f * tl.kick));
                Tint.Set(b.head, c);
            }
            float fast = tl.isDrop ? 2.6f : tl.section.name == "build" ? 1.6f : 0.6f;
            bool strobe = tl.isDrop && tl.beatPhase < 0.12f;
            for (int i = 0; i < sharp.Count; i++)
            {
                sharp[i].g.localRotation = Conv.Rot(-0.75f + Mathf.Sin(t * fast + i * 0.8f) * 0.35f, 0, Mathf.Sin(t * fast * 0.8f + i * 1.7f) * 0.6f);
                Tint.Set(sharp[i].r, strobe ? Color.white : H(hue + 120 + (i % 2) * 60, 0.9f, 0.7f),
                    tl.isDrop ? 0.55f + 0.45f * tl.kick : tl.section.name == "build" ? 0.35f : 0.12f);
            }
        }

        void Lasers(Tl tl, float hue, float t)
        {
            float target = tl.isDrop ? 0.55f + 0.4f * tl.kick : 0;
            for (int i = 0; i < lasers.Count; i++)
            {
                laserA[i] = Mathf.Lerp(laserA[i], target, 0.2f);
                var l = lasers[i];
                l.enabled = laserA[i] > 0.01f;
                if (!l.enabled) continue;
                l.transform.localRotation = Conv.Rot(-0.12f - 0.1f * Mathf.Sin(t * 2.3f + i * 0.5f), (i - 3.5f) * 0.16f + Mathf.Sin(t * 1.7f + i) * 0.1f, 0);
                Color c = H(hue + (i % 2) * 120, 1, 0.6f); c.a = laserA[i];
                Tint.Set(l, c);
            }
        }

        void Scenery(Tl tl, float hue, float t)
        {
            if (frame % 3 != 0) return;
            float lvl = Spec != null ? Spec[6] / 255f : tl.kick * tl.energy;
            int n = Mathf.RoundToInt((0.25f + 0.75f * lvl) * 16);
            var px = new Color32[8 * 64];
            Color32 bg = Col.Hex("#07060d"), dim = new Color32(22, 22, 28, 255);
            for (int i = 0; i < px.Length; i++) px[i] = bg;
            for (int i = 0; i < 16; i++)
            {
                Color32 c = i < n ? (Color32)H(hue + i * 8, 1, 0.55f + i * 0.02f) : dim;
                int y0 = i * 4 + 1; // row 0 = bottom
                for (int y = y0; y < y0 + 3; y++) for (int x = 1; x < 7; x++) px[y * 8 + x] = c;
            }
            pillarTex.SetPixels32(px); pillarTex.Apply(false);
        }

        void Venue(Tl tl, float hue, float t, float dt, int beat, bool drop)
        {
            frame++;
            float e = tl.energy, kick = tl.kick;
            foreach (var (i, k) in ringIdx) rings.Set(i, H(hue + k * 30, 1, k == beat % 4 ? 0.65f : 0.2f + 0.25f * kick * e));
            rings.Apply();
            foreach (var (i, k) in parIdx) pars.Set(i, H(hue + 180 + k * 20, 1, 0.35f + 0.45f * ((k + beat) % 3 == 0 ? kick : 0.2f)));
            pars.Apply();
            var off = skirt.mainTextureOffset; off.x -= dt * (drop ? 1.2f : 0.35f) * tl.track.bpm / 120; skirt.mainTextureOffset = off;
            skirt.color = H(hue + 60, 1, 0.45f + 0.35f * kick * e);
            neon2.color = H(hue + 200, 1, 0.55f + 0.25f * kick);
            trussLed.color = H(hue + 300 + (drop ? beat * 40 : 0), 1, 0.42f + 0.3f * kick * e);
            foreach (var c in cones) c.localScale = new Vector3(1, 1 + 0.9f * kick * e, 1);
            foreach (var (i, k, side) in spkIdx)
            {
                float lit = drop ? 0.35f + 0.55f * kick : (k + beat) % 4 == 0 ? 0.3f + 0.5f * kick : 0.18f + 0.2f * kick * e;
                spk.Set(i, H(hue + 40 + side * 120 + k * 15, 1, lit));
            }
            spk.Apply();
            // desk LED strips: a chase with the beat (both ways on drops), bars, VU, pads
            float head = tl.beatF * 8 % 56;
            for (int i = 0; i < 112; i++)
            {
                int j = i % 56, row = i < 56 ? 0 : 1;
                int pos = row == 1 && drop ? 55 - j : j;
                float d = Mathf.Abs(pos - head); d = Mathf.Min(d, 56 - d);
                float l = Mathf.Max(0.1f, 0.65f - d * 0.06f) + 0.2f * kick * e;
                desk.Set(deskLed0 + i, H(hue + j * 4 + row * 140, 1, Mathf.Min(0.75f, l)));
            }
            for (int i = 0; i < 12; i++) { int b = i % 6; desk.Set(sideBar0 + i, H(hue + 200 + b * 12, 1, (b + beat) % 3 == 0 ? 0.55f + 0.25f * kick : 0.15f)); }
            for (int ch = 0; ch < 2; ch++)
            {
                float lv = Spec != null ? Mathf.Min(1, Spec[4 + ch * 20] / 230f) : Mathf.Min(1, 0.25f + 0.75f * kick * e * (0.8f + 0.2f * ch));
                for (int i = 0; i < 10; i++)
                {
                    Color b = Col.Hex(i > 7 ? "#ff3d3d" : i > 5 ? "#ffd23d" : "#3dff7a");
                    desk.Set(vu0 + ch * 10 + i, i / 10f < lv ? b : Mul(b, 0.12f));
                }
            }
            for (int i = 0; i < 16; i++)
            {
                int deck = i / 8, k = i % 8;
                bool on = drop ? (k + beat) % 2 == 0 : k == beat % 8;
                desk.Set(pad0 + i, H(hue + 300 + k * 20 + deck * 60, 1, on ? 0.6f : 0.1f));
            }
            desk.Apply();
            foreach (var j in jogs) j.localRotation *= Quaternion.Euler(0, dt * tl.track.bpm / 60 * 1.6f * Mathf.Rad2Deg, 0);
            for (int i = 0; i < faders.Count; i++)
            {
                var p = faders[i].localPosition;
                p.z = -(faderZ[i] + 0.12f * BOOTH * Mathf.Sin(tl.beatF * PI / 4 + i * 1.3f) * (drop ? 1 : 0.5f));
                faders[i].localPosition = p;
            }
            float bs = Random.value < 0.02f ? 0.3f : 0.9f + 0.2f * kick;
            barSign.color = new Color(bs, bs, bs, 0.95f);
            if (frame % 6 == 0) DrawFront(tl, hue);
        }

        void DrawFront(Tl tl, float hue)
        {
            var x = new Canvas(512, 128).Fill("#05060b").Rect(0, 0, 512, 128);
            for (int i = 0; i < 28; i++)
            {
                float v = Spec != null ? Spec[3 + i * 2] / 255f : Mathf.Min(1, tl.kick * (1 - i / 28f) * tl.energy + 0.15f + 0.1f * Mathf.Sin(tl.beatF * 3 + i));
                int bh = Mathf.RoundToInt(v * 10) * 9;
                x.Fill(Hsl(hue + i * 4, 1, 0.6f));
                for (int y = 0; y < bh; y += 9) x.Rect(260 + i * 9, 128 - 14 - y - 7, 7, 7);
            }
            const string F = "\"Lilita One\", Rubik, sans-serif";
            string tt = (tl.track.title ?? "").ToUpperInvariant();
            if (tt.Length > 14) tt = tt.Substring(0, 13) + "…";
            float p = (float)(1 - tl.timeLeft / tl.track.dur);
            x.Font("700 18px " + F).Fill(Hsl(hue + 60, 1, 0.7f)).Text("NOW PLAYING", 14, 26)
             .Font("700 30px " + F).Fill("#ffffff").Text(tt, 14, 60)
             .Font("700 18px " + F).Fill("#9aa3b5").Text(Mathf.RoundToInt(tl.track.bpm) + " BPM · " + tl.section.name.ToUpperInvariant(), 14, 88)
             .Fill("rgba(255,255,255,0.15)").Rect(14, 104, 230, 6).Fill(Hsl(hue, 1, 0.6f)).Rect(14, 104, 230 * p, 6);
            for (int i = 0; i < 4; i++) x.Fill(i == Mathf.FloorToInt(tl.beatInBar) ? "#ffffff" : "rgba(255,255,255,0.2)").Rect(200 + i * 12, 16, 8, 8);
            x.Into(frontTex);
        }
    }
}
