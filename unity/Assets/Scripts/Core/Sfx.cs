using System;
using System.Collections.Generic;
using UnityEngine;

namespace Zuvo
{
    /// Small synthesised UI and farm sounds (no audio files): each one is built once into an AudioClip.
    public static class Sfx
    {
        const int SR = 44100;
        static AudioSource src;
        static readonly Dictionary<string, AudioClip> clips = new Dictionary<string, AudioClip>();
        public static float Volume = 0.8f;

        static AudioSource Src
        {
            get
            {
                if (src) return src;
                var go = new GameObject("Sfx");
                UnityEngine.Object.DontDestroyOnLoad(go);
                src = go.AddComponent<AudioSource>();
                src.playOnAwake = false;
                return src;
            }
        }

        public static void Play(string name)
        {
            if (string.IsNullOrEmpty(name) || name == "none") return;
            if (!clips.TryGetValue(name, out var c)) clips[name] = c = Make(name);
            if (c) Src.PlayOneShot(c, Volume);
        }

        // ---- building blocks
        class Buf
        {
            public readonly float[] d;
            public Buf(float sec) { d = new float[(int)(sec * SR)]; }
            /// A tone at t0 (s): frequency glides f0 → f1, attack/decay envelope, wave 0 sine, 1 triangle, 2 square-ish.
            public Buf Tone(float t0, float dur, float f0, float f1, float vol, int wave = 0, float attack = 0.005f)
            {
                int a = (int)(t0 * SR), n = (int)(dur * SR);
                double ph = 0;
                for (int i = 0; i < n && a + i < d.Length; i++)
                {
                    float u = (float)i / n, f = f0 * Mathf.Pow(f1 / f0, u);
                    ph += 2 * Math.PI * f / SR;
                    float s = wave == 0 ? (float)Math.Sin(ph) : wave == 1 ? (float)(2 / Math.PI * Math.Asin(Math.Sin(ph))) : Mathf.Clamp((float)Math.Sin(ph) * 3, -1, 1) * 0.6f;
                    float t = (float)i / SR, env = t < attack ? t / attack : Mathf.Pow(1 - u, 2.2f);
                    d[a + i] += s * env * vol;
                }
                return this;
            }
            /// Filtered noise burst (lp 0..1: lower = darker).
            public Buf Noise(float t0, float dur, float vol, float lp = 0.3f)
            {
                int a = (int)(t0 * SR), n = (int)(dur * SR);
                var r = new System.Random(a + n); float y = 0;
                for (int i = 0; i < n && a + i < d.Length; i++)
                {
                    float x = (float)(r.NextDouble() * 2 - 1); y += lp * (x - y);
                    float u = (float)i / n, env = Mathf.Min(1, i / (0.004f * SR)) * Mathf.Pow(1 - u, 2);
                    d[a + i] += y * env * vol;
                }
                return this;
            }
            public AudioClip Clip(string name)
            {
                var c = AudioClip.Create(name, d.Length, 1, SR, false);
                for (int i = 0; i < d.Length; i++) d[i] = Mathf.Clamp(d[i], -1, 1);
                c.SetData(d, 0);
                return c;
            }
        }

        static AudioClip Make(string n)
        {
            switch (n)
            {
                case "tap": return new Buf(0.08f).Tone(0, 0.06f, 900, 700, 0.3f).Clip(n);
                case "open": return new Buf(0.18f).Tone(0, 0.14f, 420, 760, 0.3f, 1).Clip(n);
                case "close": return new Buf(0.18f).Tone(0, 0.14f, 700, 380, 0.28f, 1).Clip(n);
                case "tab": return new Buf(0.08f).Tone(0, 0.06f, 1200, 1000, 0.22f, 1).Clip(n);
                case "error": return new Buf(0.3f).Tone(0, 0.12f, 220, 200, 0.3f, 2).Tone(0.13f, 0.14f, 180, 160, 0.3f, 2).Clip(n);
                case "plant": return new Buf(0.3f).Noise(0, 0.16f, 0.5f, 0.15f).Tone(0.05f, 0.18f, 300, 520, 0.25f, 1).Clip(n);
                case "harvest": return new Buf(0.4f).Noise(0, 0.12f, 0.35f, 0.5f).Tone(0.02f, 0.12f, 660, 990, 0.25f).Tone(0.12f, 0.2f, 880, 1320, 0.25f).Clip(n);
                case "coin": return new Buf(0.35f).Tone(0, 0.08f, 1568, 1568, 0.22f).Tone(0.07f, 0.26f, 2093, 2093, 0.22f).Clip(n);
                case "sell": return new Buf(0.5f).Tone(0, 0.1f, 1318, 1318, 0.22f).Tone(0.08f, 0.1f, 1568, 1568, 0.22f).Tone(0.16f, 0.3f, 2093, 2093, 0.24f).Noise(0, 0.08f, 0.15f, 0.8f).Clip(n);
                case "buy": return new Buf(0.35f).Tone(0, 0.1f, 660, 660, 0.25f, 1).Tone(0.09f, 0.22f, 990, 990, 0.25f, 1).Clip(n);
                case "crystal": return new Buf(0.8f).Tone(0, 0.5f, 1760, 1760, 0.16f).Tone(0.06f, 0.5f, 2217, 2217, 0.14f).Tone(0.12f, 0.6f, 2637, 2637, 0.14f).Tone(0.18f, 0.6f, 3520, 3520, 0.08f).Clip(n);
                case "levelUp": return new Buf(0.9f).Tone(0, 0.15f, 523, 523, 0.22f, 1).Tone(0.12f, 0.15f, 659, 659, 0.22f, 1).Tone(0.24f, 0.15f, 784, 784, 0.22f, 1).Tone(0.36f, 0.5f, 1047, 1047, 0.26f, 1).Clip(n);
                case "cluck": return new Buf(0.35f).Tone(0, 0.07f, 900, 600, 0.3f, 2).Tone(0.1f, 0.06f, 1000, 650, 0.28f, 2).Tone(0.19f, 0.1f, 1100, 700, 0.28f, 2).Clip(n);
                case "moo": return new Buf(0.9f).Tone(0, 0.85f, 140, 110, 0.4f, 2, 0.12f).Tone(0, 0.85f, 280, 220, 0.12f, 1, 0.12f).Clip(n);
                case "baa": return BaaLike(n, 330, 0.55f);
                case "oink": return new Buf(0.4f).Tone(0, 0.14f, 260, 180, 0.35f, 2).Noise(0, 0.14f, 0.2f, 0.2f).Tone(0.18f, 0.14f, 280, 190, 0.35f, 2).Noise(0.18f, 0.14f, 0.2f, 0.2f).Clip(n);
                default: return null;
            }
        }

        // a bleating voice: a tone with a fast wobble
        static AudioClip BaaLike(string n, float f, float dur)
        {
            var b = new Buf(dur + 0.05f);
            int len = (int)(dur * SR); double ph = 0;
            for (int i = 0; i < len; i++)
            {
                float t = (float)i / SR, u = (float)i / len;
                float fr = f * (1 + 0.06f * Mathf.Sin(t * 2 * Mathf.PI * 22)) * (1 - 0.15f * u);
                ph += 2 * Math.PI * fr / SR;
                float s = (float)(Math.Sin(ph) + 0.5 * Math.Sin(ph * 2) + 0.25 * Math.Sin(ph * 3));
                b.d[i] = s * 0.22f * Mathf.Min(1, t / 0.04f) * Mathf.Pow(1 - u, 1.5f);
            }
            return b.Clip(n);
        }
    }
}
