using UnityEngine;
using Zuvo.Farm;

namespace Zuvo
{
    /// Starts the game: the scene is empty, everything is built from code.
    /// For now the Unity build opens straight on the farm (migration phase 1).
    public static class Boot
    {
        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
        static void Start()
        {
            Application.targetFrameRate = 60;
            QualitySettings.vSyncCount = 0;
            QualitySettings.antiAliasing = 2;
            Bridge.Create();

            var cam = Camera.main;
            if (!cam)
            {
                var go = new GameObject("Main Camera") { tag = "MainCamera" };
                cam = go.AddComponent<Camera>();
                go.AddComponent<AudioListener>();
            }
            cam.fieldOfView = 55;
            cam.nearClipPlane = 0.1f;
            cam.farClipPlane = 420;
            cam.clearFlags = CameraClearFlags.SolidColor;
            cam.backgroundColor = Col.Hex("#bfe3ff");
            Billboard.Cam = cam;

            UI.Create("Farm");
            Sparks.Create();
            FarmGame.Create(cam);
        }
    }
}
