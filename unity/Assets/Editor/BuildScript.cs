// Batch-mode build entry point for CI (GameCI calls BuildWebGL).
// The game builds its whole world from code at start (see Boot.cs), so the only
// scene is an empty one that this script creates when it is missing.
using System;
using System.IO;
using UnityEditor;
using UnityEditor.Build;
using UnityEditor.Build.Reporting;
using UnityEditor.SceneManagement;
using UnityEngine;

namespace Zuvo.EditorTools
{
    public static class BuildScript
    {
        const string ScenePath = "Assets/Scenes/Main.unity";

        [MenuItem("Zuvo/Build WebGL")]
        public static void BuildWebGL()
        {
            string outPath = Arg("-customBuildPath") ?? "build/WebGL/WebGL";
            EnsureScene();
            ApplySettings();

            var opts = new BuildPlayerOptions
            {
                scenes = new[] { ScenePath },
                locationPathName = outPath,
                target = BuildTarget.WebGL,
                options = BuildOptions.None,
            };
            BuildReport report = BuildPipeline.BuildPlayer(opts);
            var s = report.summary;
            Debug.Log($"[Zuvo] Build {s.result}: {s.totalSize / 1024} KB, {s.totalErrors} errors, {s.totalTime}");
            if (s.result != BuildResult.Succeeded && Application.isBatchMode) EditorApplication.Exit(1);
        }

        static void ApplySettings()
        {
            PlayerSettings.companyName = "Zuvo";
            PlayerSettings.productName = "Zuvo";
            PlayerSettings.runInBackground = true;
            PlayerSettings.colorSpace = ColorSpace.Linear;
            PlayerSettings.stripEngineCode = true;
            PlayerSettings.SetManagedStrippingLevel(NamedBuildTarget.WebGL, ManagedStrippingLevel.Low);

            // Telegram's static host can't set Content-Encoding, so the loader unpacks
            // the Brotli files itself (decompression fallback).
            PlayerSettings.WebGL.compressionFormat = WebGLCompressionFormat.Brotli;
            PlayerSettings.WebGL.decompressionFallback = true;
            PlayerSettings.WebGL.nameFilesAsHashes = true;
            PlayerSettings.WebGL.dataCaching = true;
            PlayerSettings.WebGL.exceptionSupport = WebGLExceptionSupport.ExplicitlyThrownExceptionsOnly;
            PlayerSettings.WebGL.template = "PROJECT:Zuvo";
            KeepShaderVariants();
        }

        // The scene is empty at build time, so Unity would strip the shader variants the
        // code-built world needs: instancing (grass tufts, flowers) and linear fog.
        static void KeepShaderVariants()
        {
            var assets = AssetDatabase.LoadAllAssetsAtPath("ProjectSettings/GraphicsSettings.asset");
            if (assets == null || assets.Length == 0) { Debug.LogWarning("[Zuvo] GraphicsSettings not found"); return; }
            var so = new SerializedObject(assets[0]);
            void Set(string name, int v)
            {
                var p = so.FindProperty(name);
                if (p == null) Debug.LogWarning("[Zuvo] no " + name);
                else if (p.propertyType == SerializedPropertyType.Boolean) p.boolValue = v != 0;
                else p.intValue = v;
            }
            Set("m_InstancingStripping", 2); // keep all
            Set("m_FogStripping", 1);        // custom
            Set("m_FogKeepLinear", 1);
            so.ApplyModifiedPropertiesWithoutUndo();
            AssetDatabase.SaveAssets();
        }

        static void EnsureScene()
        {
            if (!File.Exists(ScenePath))
            {
                Directory.CreateDirectory(Path.GetDirectoryName(ScenePath));
                var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
                EditorSceneManager.SaveScene(scene, ScenePath);
                AssetDatabase.Refresh();
            }
            EditorBuildSettings.scenes = new[] { new EditorBuildSettingsScene(ScenePath, true) };
        }

        static string Arg(string name)
        {
            string[] a = Environment.GetCommandLineArgs();
            for (int i = 0; i < a.Length - 1; i++)
                if (a[i] == name) return a[i + 1];
            return null;
        }
    }
}
