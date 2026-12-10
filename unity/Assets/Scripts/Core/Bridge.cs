// C# side of ZuvoBridge.jslib: Telegram WebApp, serverless endpoints, haptics, emoji.
// In the Unity editor the endpoints are called on the local dev server (npm run dev).
using System;
using System.Collections;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using UnityEngine;
using UnityEngine.Networking;

namespace Zuvo
{
    public class ServerError : Exception
    {
        public readonly string Type;
        public ServerError(string msg, string type) : base(msg) { Type = type; }
    }

    public class Bridge : MonoBehaviour
    {
#if UNITY_WEBGL && !UNITY_EDITOR
        [DllImport("__Internal")] static extern void ZV_Init();
        [DllImport("__Internal")] static extern int ZV_InTelegram();
        [DllImport("__Internal")] static extern string ZV_UserJson();
        [DllImport("__Internal")] static extern string ZV_Query(string name);
        [DllImport("__Internal")] static extern double ZV_Now();
        [DllImport("__Internal")] static extern void ZV_Call(string name, string json, int id);
        [DllImport("__Internal")] static extern void ZV_Haptic(string kind);
        [DllImport("__Internal")] static extern int ZV_Emoji(string text, int size, IntPtr buf);
#endif
        public const string DevServer = "http://localhost:8787";

        static Bridge inst;
        static int nextId = 1;
        static readonly Dictionary<int, Action<J, ServerError>> pending = new Dictionary<int, Action<J, ServerError>>();
        static readonly Dictionary<string, Texture2D> emojiCache = new Dictionary<string, Texture2D>();

        public static void Create()
        {
            if (inst) return;
            var go = new GameObject("ZuvoBridge"); // name must match SendMessage in the .jslib
            DontDestroyOnLoad(go);
            inst = go.AddComponent<Bridge>();
#if UNITY_WEBGL && !UNITY_EDITOR
            ZV_Init();
#endif
        }

        public static bool InTelegram
        {
#if UNITY_WEBGL && !UNITY_EDITOR
            get => ZV_InTelegram() == 1;
#else
            get => false;
#endif
        }

        /// The Telegram user ({id, first_name, username, photo_url...}) or a dev user.
        public static J User
        {
            get
            {
#if UNITY_WEBGL && !UNITY_EDITOR
                return J.Of(ZV_UserJson());
#else
                return J.Of("{\"id\":424242,\"first_name\":\"Editor\",\"username\":\"editor_dev\"}");
#endif
            }
        }

        public static string Query(string name)
        {
#if UNITY_WEBGL && !UNITY_EDITOR
            return ZV_Query(name);
#else
            return "";
#endif
        }

        /// Wall-clock milliseconds (like Date.now()).
        public static double NowMs
        {
#if UNITY_WEBGL && !UNITY_EDITOR
            get => ZV_Now();
#else
            get => (DateTime.UtcNow - new DateTime(1970, 1, 1)).TotalMilliseconds;
#endif
        }

        public static void Haptic(string kind = "light")
        {
#if UNITY_WEBGL && !UNITY_EDITOR
            ZV_Haptic(kind);
#endif
        }

        /// Calls tgcloud/endpoints/<name>.js with the given input object.
        public static void Call(string name, object input, Action<J, ServerError> done)
        {
            int id = nextId++;
            pending[id] = done;
            string json = Json.Write(input ?? new Dictionary<string, object>());
#if UNITY_WEBGL && !UNITY_EDITOR
            ZV_Call(name, json, id);
#else
            inst.StartCoroutine(inst.EditorCall(name, json, id));
#endif
        }

        // Called from JavaScript.
        public void OnCall(string msg)
        {
            J m = J.Of(msg);
            int id = m["id"].Int;
            if (!pending.TryGetValue(id, out var cb)) return;
            pending.Remove(id);
            try
            {
                if (m["ok"].Bool) cb(m["result"], null);
                else cb(default, new ServerError(m["error"].Str, m["type"].Str));
            }
            catch (Exception e) { Debug.LogException(e); }
        }

        IEnumerator EditorCall(string name, string json, int id)
        {
            using (var req = new UnityWebRequest(DevServer + "/api/" + name, "POST"))
            {
                req.uploadHandler = new UploadHandlerRaw(System.Text.Encoding.UTF8.GetBytes(json));
                req.downloadHandler = new DownloadHandlerBuffer();
                req.SetRequestHeader("Content-Type", "application/json");
                req.SetRequestHeader("X-Dev-User", Uri.EscapeDataString(User.ToString()));
                yield return req.SendWebRequest();
                J b = J.Of(req.downloadHandler.text);
                var msg = new Dictionary<string, object> { ["id"] = (double)id, ["ok"] = b["ok"].Bool };
                if (b["ok"].Bool) msg["result"] = b["result"].Raw;
                else { msg["error"] = b.Has("description") ? b["description"].Str : req.error ?? "error"; msg["type"] = b["error_type"].Str; }
                OnCall(Json.Write(msg));
            }
        }

        /// An emoji drawn by the browser's emoji font, as a texture (cached).
        public static Texture2D Emoji(string text, int size = 96)
        {
            string key = text + "@" + size;
            if (emojiCache.TryGetValue(key, out var t) && t) return t;
            t = new Texture2D(size, size, TextureFormat.RGBA32, false, false) { wrapMode = TextureWrapMode.Clamp, name = "emoji " + text };
#if UNITY_WEBGL && !UNITY_EDITOR
            var buf = new byte[size * size * 4];
            var h = GCHandle.Alloc(buf, GCHandleType.Pinned);
            try { ZV_Emoji(text, size, h.AddrOfPinnedObject()); }
            finally { h.Free(); }
            t.LoadRawTextureData(buf);
#else
            var px = new Color32[size * size];
            float r = size * 0.4f;
            for (int y = 0; y < size; y++)
                for (int x = 0; x < size; x++)
                {
                    float dx = x - size / 2f, dy = y - size / 2f;
                    px[y * size + x] = dx * dx + dy * dy < r * r ? new Color32(255, 210, 90, 255) : new Color32(0, 0, 0, 0);
                }
            t.SetPixels32(px);
#endif
            t.Apply(false, false);
            emojiCache[key] = t;
            return t;
        }
    }
}
