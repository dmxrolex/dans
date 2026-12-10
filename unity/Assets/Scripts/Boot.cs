using System;
using UnityEngine;
using Zuvo.Club;
using Zuvo.Farm;

namespace Zuvo
{
    /// Starts the game: the scene is empty, everything is built from code.
    /// Opens on the club (lobby); the teleport button switches to the farm and back.
    /// `?mode=farm` in the page URL opens straight on the farm.
    public static class Boot
    {
        public enum Mode { Club, Farm }
        static GameObject current;
        static Camera cam;
        public static Mode Now { get; private set; }

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
        static void Start()
        {
            Application.targetFrameRate = 60;
            QualitySettings.vSyncCount = 0;
            QualitySettings.antiAliasing = 2;
            Bridge.Create();

            cam = Camera.main;
            if (!cam)
            {
                var go = new GameObject("Main Camera") { tag = "MainCamera" };
                cam = go.AddComponent<Camera>();
                go.AddComponent<AudioListener>();
            }
            cam.nearClipPlane = 0.1f;
            cam.clearFlags = CameraClearFlags.SolidColor;
            Billboard.Cam = cam;

            UI.Create("Farm");
            Sparks.Create();
            Go(Bridge.Query("mode") == "farm" ? Mode.Farm : Mode.Club);
        }

        /// Leaves the current place and builds the other one.
        public static void Go(Mode m)
        {
            if (current) UnityEngine.Object.Destroy(current);
            UI.I.Reset();
            Now = m;
            cam.fieldOfView = 55;
            if (m == Mode.Farm)
            {
                cam.farClipPlane = 420;
                cam.backgroundColor = Col.Hex("#bfe3ff");
                current = FarmGame.Create(cam).gameObject;
            }
            else current = ClubGame.Create(cam).gameObject;
            Sfx.Play("open");
        }

        /// The round teleport button at the bottom centre of either HUD.
        public static void TeleportButton(string icon, string label, Action go)
        {
            var b = UI.Btn("zv-tp", UI.I.Root, () => { Bridge.Haptic("medium"); go(); });
            UI.Icon(icon, "ic", UI.El("c", b));
            UI.Txt(label, "lb", b);
        }
    }
}
