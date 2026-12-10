// The club's shared music clock (port of web/js/music.js timeline()). The set is a fixed
// loop that started at EPOCH, so any client that knows the server time knows which track,
// bar and beat is playing: everyone sees the same drop at the same moment.
// Tracks come from web/music/tracks.json (CC BY files, analysed by dev/analyze-tracks.mjs);
// until it loads, the four built-in synth track timings drive the visuals.
using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Networking;

namespace Zuvo.Club
{
    public class Track
    {
        public int index;
        public string title, file, credit = "";
        public bool isFile;
        public float bpm, hue;
        public double beatMs, barMs, dur, offset;
        public List<double[]> drops = new List<double[]>();
        public float[] energyBars;
        public List<(string name, int a, int b)> sections;
    }

    public struct Section { public string name; public float start, end; }

    public struct Tl
    {
        public Track track;
        public double pos, trackStart, timeLeft;
        public float beatF, barF, beatInBar, beatPhase, sectionProgress, energy, kick;
        public int bar;
        public Section section;
        public bool kickOn, isDrop;
    }

    public static class Beat
    {
        public static readonly double EPOCH = new DateTime(2026, 12, 1, 0, 0, 0, DateTimeKind.Utc).Subtract(new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc)).TotalMilliseconds;
        public const string DJ_NAME = "DJ Neko";

        static readonly Section[] FORM =
        {
            new Section { name = "intro", start = 0, end = 4 }, new Section { name = "groove", start = 4, end = 12 },
            new Section { name = "build", start = 12, end = 16 }, new Section { name = "drop", start = 16, end = 32 },
            new Section { name = "break", start = 32, end = 36 }, new Section { name = "build", start = 36, end = 40 },
            new Section { name = "drop", start = 40, end = 60 }, new Section { name = "groove", start = 60, end = 68 },
            new Section { name = "build", start = 68, end = 72 }, new Section { name = "drop", start = 72, end = 92 },
            new Section { name = "outro", start = 92, end = 96 },
        };
        const int BARS = 96;

        public static List<Track> Tracks = Synth();
        static double cycle = Cycle();
        public static bool FilesLoaded;

        static List<Track> Synth()
        {
            var defs = new (string t, float bpm)[] { ("Neon Pulse", 124), ("Gift Rush", 118), ("Star Drop", 134), ("Night Shift", 128) };
            float[] hues = { 300, 35, 190, 265 };
            var l = new List<Track>();
            for (int i = 0; i < defs.Length; i++)
            {
                double bar = 240000.0 / defs[i].bpm;
                l.Add(new Track { index = i, title = defs[i].t, bpm = defs[i].bpm, barMs = bar, beatMs = bar / 4, dur = BARS * bar, hue = hues[i] });
            }
            return l;
        }
        static double Cycle() { double s = 0; foreach (var t in Tracks) s += t.dur; return s; }

        /// Loads music/tracks.json next to the game (the /u/ build sits one folder down).
        public static System.Collections.IEnumerator LoadPlaylist(string baseUrl)
        {
            using (var req = UnityWebRequest.Get(baseUrl + "music/tracks.json"))
            {
                yield return req.SendWebRequest();
                if (req.result != UnityWebRequest.Result.Success) { Debug.Log("[Zuvo] playlist: " + req.error); yield break; }
                J list;
                try { list = J.Of(req.downloadHandler.text); } catch { yield break; }
                float[] hues = { 150, 300, 190, 35, 265, 100 };
                var tracks = new List<Track>();
                foreach (var t in list.Items)
                {
                    if (!t.Has("file") || t["bpm"].Float <= 0 || t["duration"].Float <= 10) continue;
                    double beat = 60000.0 / t["bpm"].Float;
                    var tr = new Track
                    {
                        isFile = true, index = tracks.Count, title = t.Has("title") ? t["title"].Str : t["file"].Str, file = t["file"].Str,
                        credit = t.Has("credit") ? t["credit"].Str : "", bpm = t["bpm"].Float, beatMs = beat, barMs = beat * 4,
                        dur = t["duration"].Float * 1000.0, offset = (t.Has("offset") ? t["offset"].Float : 0) * 1000.0,
                        hue = hues[tracks.Count % hues.Length],
                    };
                    if (t.Has("drops")) foreach (var d in t["drops"].Items) tr.drops.Add(new[] { d[0].Float * 1000.0, d[1].Float * 1000.0 });
                    if (t.Has("energy")) { var e = new List<float>(); foreach (var v in t["energy"].Items) e.Add(v.Float); tr.energyBars = e.ToArray(); }
                    if (t.Has("sections"))
                    {
                        tr.sections = new List<(string, int, int)>();
                        foreach (var s in t["sections"].Items) tr.sections.Add((s[0].Str, s[1].Int, s[2].Int));
                    }
                    tracks.Add(tr);
                }
                if (tracks.Count == 0) yield break;
                Tracks = tracks; cycle = Cycle(); FilesLoaded = true;
            }
        }

        static Section SectionAt(int bar)
        {
            foreach (var s in FORM) if (bar < s.end) return s;
            return FORM[FORM.Length - 1];
        }

        static float SectionEnergy(Section s, float barF)
        {
            float p = Mathf.Clamp01((barF - s.start) / (s.end - s.start));
            switch (s.name)
            {
                case "intro": return 0.5f + 0.1f * p;
                case "groove": return 0.72f;
                case "build": return 0.65f + 0.33f * p;
                case "drop": return 1;
                case "break": return 0.4f;
                default: return 0.6f - 0.2f * p;
            }
        }

        public static (Track T, double pos, double start) Locate(double serverMs)
        {
            double p = ((serverMs - EPOCH) % cycle + cycle) % cycle;
            foreach (var T in Tracks)
            {
                if (p < T.dur) return (T, p, serverMs - p);
                p -= T.dur;
            }
            return (Tracks[0], 0, serverMs);
        }

        /// Everything the visuals need at a moment; a pure function of server time.
        public static Tl At(double serverMs)
        {
            var (T, pos, start) = Locate(serverMs);
            if (T.isFile) return FileAt(T, pos, start);
            float beatF = (float)(pos / T.beatMs), barF = beatF / 4;
            int bar = Mathf.FloorToInt(barF);
            var sec = SectionAt(bar);
            bool kickOn = sec.name != "break" && !(sec.name == "build" && sec.end - bar <= 1);
            float ph = beatF - Mathf.Floor(beatF);
            return new Tl
            {
                track = T, pos = pos, trackStart = start, timeLeft = T.dur - pos, beatF = beatF, barF = barF, bar = bar,
                beatInBar = beatF - bar * 4, beatPhase = ph, section = sec, sectionProgress = (barF - sec.start) / (sec.end - sec.start),
                energy = SectionEnergy(sec, barF), kickOn = kickOn, kick = kickOn ? Mathf.Exp(-ph * 5) : 0, isDrop = sec.name == "drop",
            };
        }

        static Tl FileAt(Track T, double pos, double start)
        {
            float beatF = Mathf.Max(0, (float)((pos - T.offset) / T.beatMs));
            int bar = Mathf.FloorToInt(beatF / 4);
            Section section; float energy;
            if (T.sections != null && T.sections.Count > 0)
            {
                var sec = T.sections[T.sections.Count - 1];
                foreach (var x in T.sections) if (bar >= x.a && bar < x.b) { sec = x; break; }
                section = new Section { name = sec.name, start = sec.a, end = sec.b };
                var eb = T.energyBars ?? new float[] { 0.7f };
                float e0 = eb[Mathf.Min(bar, eb.Length - 1)], e1 = eb[Mathf.Min(bar + 1, eb.Length - 1)];
                float f = beatF / 4 - bar;
                energy = 0.3f + 0.7f * (e0 + (e1 - e0) * f);
                if (section.name == "drop") energy = Mathf.Max(energy, 0.9f);
            }
            else
            {
                double[] drop = null;
                foreach (var d in T.drops) if (pos >= d[0] && pos < d[1]) { drop = d; break; }
                section = drop != null
                    ? new Section { name = "drop", start = (float)Math.Floor((drop[0] - T.offset) / T.barMs), end = (float)Math.Floor((drop[1] - T.offset) / T.barMs) }
                    : new Section { name = "groove", start = 0, end = (float)Math.Ceiling(T.dur / T.barMs) };
                energy = drop != null ? 1 : 0.7f;
            }
            float ph = beatF - Mathf.Floor(beatF);
            bool kickOn = section.name != "break";
            return new Tl
            {
                track = T, pos = pos, trackStart = start, timeLeft = T.dur - pos, beatF = beatF, barF = beatF / 4, bar = bar,
                beatInBar = beatF - bar * 4, beatPhase = ph, section = section,
                sectionProgress = (beatF / 4 - section.start) / Mathf.Max(1, section.end - section.start),
                energy = energy, kickOn = kickOn, kick = kickOn ? Mathf.Exp(-ph * 5) : 0.3f * Mathf.Exp(-ph * 5), isDrop = section.name == "drop",
            };
        }
    }
}
