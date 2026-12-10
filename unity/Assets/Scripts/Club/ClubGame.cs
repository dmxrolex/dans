// Club mode: walk round the island deck (joystick on the left, drag on the right to look,
// WASD on a computer), the shared music set playing in sync, and the teleport button to
// the farm. Crowd, DJ character, chat and the shop come in later phases.
using System;
using System.Runtime.InteropServices;
using UnityEngine;
using UnityEngine.UIElements;

namespace Zuvo.Club
{
    public class ClubGame : MonoBehaviour
    {
#if UNITY_WEBGL && !UNITY_EDITOR
        [DllImport("__Internal")] static extern void ZV_Music(string url, double pos, int muted);
        [DllImport("__Internal")] static extern int ZV_Spectrum(byte[] buf, int n);
#else
        static void ZV_Music(string url, double pos, int muted) { }
        static int ZV_Spectrum(byte[] buf, int n) => 0;
#endif
        const float SPEED = 5.2f, AV_R = 0.35f;
        static readonly Vector4 WALK = new Vector4(-32.6f, -12.2f, 32.6f, 42.8f);
        public Camera Cam;
        ClubWorld world;
        Transform me, meBody;
        float px = 0, pz = 18, ry = Mathf.PI, walkT, yaw, pitch = 0.42f;
        Vector2 stick;
        bool keysOk = true, muted;
        readonly byte[] spec = new byte[128];
        string baseUrl;
        Label nowL, creditL; VisualElement muteBtn;

        public static ClubGame Create(Camera cam)
        {
            var go = new GameObject("Club");
            var g = go.AddComponent<ClubGame>();
            g.Cam = cam;
            g.world = go.AddComponent<ClubWorld>();
            return g;
        }

        void Start()
        {
            Cam.farClipPlane = 620;
            Cam.backgroundColor = Col.Hex(ClubWorld.NIGHT);
            world.Build();
            me = Obj.Group(transform, 0, 0, 0, "me").transform;
            meBody = Obj.Mesh(me, Zuvo.Farm.FarmArt.Slime(), Mat.Lit(), name: "slime").transform;
            muted = PlayerPrefs.GetInt("cl.muted", 0) == 1;
            string page = Application.absoluteURL ?? "";
            int q = page.IndexOfAny(new[] { '?', '#' }); if (q >= 0) page = page.Substring(0, q);
            page = page.Substring(0, page.LastIndexOf('/') + 1);              // .../u/
            baseUrl = page.EndsWith("/u/") ? page.Substring(0, page.Length - 2) : page;
            if (baseUrl.Length > 0) StartCoroutine(Beat.LoadPlaylist(baseUrl));
            BuildHud();
            InvokeRepeating(nameof(SyncMusic), 0.5f, 1);
        }

        double Now() => Bridge.NowMs;

        // ================================================================== music
        void SyncMusic()
        {
            var (T, pos, _) = Beat.Locate(Now());
            string url = T.isFile && baseUrl.Length > 0 ? baseUrl + "music/" + T.file : "";
            ZV_Music(url, pos / 1000.0, muted ? 1 : 0);
            nowL.text = "♪ " + T.title;
            creditL.text = T.credit;
            UI.Show(creditL, T.credit.Length > 0);
        }

        // ================================================================== hud
        void BuildHud()
        {
            var R = UI.I.Root;
            var touch = UI.El("fm-touch", R, true);
            var joy = UI.El("fm-joy hidden", R); var knob = UI.El("fm-joy-knob", joy);
            int stickId = -1, lookId = -1; Vector2 at = default, last = default;
            touch.RegisterCallback<PointerDownEvent>(e =>
            {
                Vector2 p = e.position;
                if (p.x < touch.layout.width * 0.45f && stickId < 0)
                {
                    stickId = e.pointerId; at = p;
                    joy.style.left = p.x - 60; joy.style.top = p.y - 60; UI.Show(joy, true);
                    knob.style.translate = new Translate(0, 0);
                }
                else if (lookId < 0) { lookId = e.pointerId; last = p; }
                touch.CapturePointer(e.pointerId);
            });
            touch.RegisterCallback<PointerMoveEvent>(e =>
            {
                Vector2 p = e.position;
                if (e.pointerId == stickId)
                {
                    Vector2 d = Vector2.ClampMagnitude(p - at, 46);
                    knob.style.translate = new Translate(d.x, d.y);
                    stick = new Vector2(d.x, -d.y) / 46f;
                }
                else if (e.pointerId == lookId) { Look(p - last); last = p; }
            });
            void Up(int id)
            {
                if (id == stickId) { stickId = -1; stick = Vector2.zero; UI.Show(joy, false); }
                if (id == lookId) lookId = -1;
            }
            touch.RegisterCallback<PointerUpEvent>(e => { Up(e.pointerId); touch.ReleasePointer(e.pointerId); });
            touch.RegisterCallback<PointerCancelEvent>(e => Up(e.pointerId));

            var now = UI.El("cl-now", R);
            nowL = UI.Txt("♪", "t", now);
            creditL = UI.Txt("", "c hidden", now);
            muteBtn = UI.Btn("cl-mute", R, () =>
            {
                muted = !muted; PlayerPrefs.SetInt("cl.muted", muted ? 1 : 0);
                UI.SetIcon(muteBtn.Q(className: "ic"), muted ? "🔇" : "🔊");
                SyncMusic();
            });
            UI.Icon(muted ? "🔇" : "🔊", "ic", muteBtn);
            Boot.TeleportButton("🌾", "Farm", () => Boot.Go(Boot.Mode.Farm));
        }

        void Look(Vector2 d)
        {
            yaw -= d.x * 0.0062f;
            pitch = Mathf.Clamp(pitch + d.y * 0.0045f, -0.55f, 1.0f);
        }

        Vector2 MoveInput()
        {
            Vector2 k = Vector2.zero;
            if (keysOk)
            {
                try
                {
                    if (Input.GetKey(KeyCode.W) || Input.GetKey(KeyCode.UpArrow)) k.y += 1;
                    if (Input.GetKey(KeyCode.S) || Input.GetKey(KeyCode.DownArrow)) k.y -= 1;
                    if (Input.GetKey(KeyCode.D) || Input.GetKey(KeyCode.RightArrow)) k.x += 1;
                    if (Input.GetKey(KeyCode.A) || Input.GetKey(KeyCode.LeftArrow)) k.x -= 1;
                }
                catch (InvalidOperationException) { keysOk = false; }
            }
            return k.sqrMagnitude > 0 ? k.normalized : stick;
        }

        // ================================================================== every frame
        void Update()
        {
            float dt = Mathf.Min(Time.deltaTime, 0.05f), t = Time.time;
            Vector2 mv = MoveInput();
            bool walking = mv.sqrMagnitude > 0.0025f;
            if (walking)
            {
                float sy = Mathf.Sin(yaw), cy = Mathf.Cos(yaw);
                Vector2 d = new Vector2(cy, -sy) * mv.x + new Vector2(-sy, -cy) * mv.y;
                if (d.magnitude > 1) d.Normalize();
                var p = Collide(new Vector2(px + d.x * SPEED * dt, pz + d.y * SPEED * dt));
                px = p.x; pz = p.y;
                ry = Mathf.LerpAngle(ry * Mathf.Rad2Deg, Mathf.Atan2(d.x, d.y) * Mathf.Rad2Deg, 1 - Mathf.Exp(-14 * dt)) * Mathf.Deg2Rad;
                walkT += dt;
            }
            // me: bounce to the beat while standing, squash while walking
            var tl = world.Now;
            float y = ClubWorld.GroundAt(px, pz);
            me.localPosition = Conv.P(px, y, pz);
            me.localRotation = Conv.Yaw(ry);
            float sq = walking ? Mathf.Abs(Mathf.Sin(walkT * 9)) : tl.track != null ? tl.kick : 0.5f;
            float k = walking ? 0.14f : 0.09f;
            meBody.localScale = new Vector3(1 + sq * k * 0.6f, 1 - sq * k, 1 + sq * k * 0.6f);
            meBody.localPosition = new Vector3(0, walking ? Mathf.Abs(Mathf.Sin(walkT * 9)) * 0.12f : 0, 0);

            CameraFollow(dt, y);
            world.Spec = ZV_Spectrum(spec, spec.Length) == 1 ? spec : null;
            world.Show(Now(), t, dt);
        }

        Vector2 Collide(Vector2 p)
        {
            p.x = Mathf.Clamp(p.x, WALK.x, WALK.z); p.y = Mathf.Clamp(p.y, WALK.y, WALK.w);
            foreach (var b in world.Boxes)
            {
                float x0 = b.x - AV_R, z0 = b.y - AV_R, x1 = b.z + AV_R, z1 = b.w + AV_R;
                if (p.x <= x0 || p.x >= x1 || p.y <= z0 || p.y >= z1) continue;
                float l = p.x - x0, r = x1 - p.x, d = p.y - z0, u = z1 - p.y, m = Mathf.Min(Mathf.Min(l, r), Mathf.Min(d, u));
                if (m == l) p.x = x0; else if (m == r) p.x = x1; else if (m == d) p.y = z0; else p.y = z1;
            }
            foreach (var c in world.Circles)
            {
                Vector2 o = p - new Vector2(c.x, c.y); float rr = c.z + AV_R;
                if (o.sqrMagnitude < rr * rr && o.sqrMagnitude > 1e-6f) p = new Vector2(c.x, c.y) + o.normalized * rr;
            }
            return p;
        }

        // same walking camera as the old game (stage3d.js TOPDOWN + LOOK) and the farm
        const float CAM_FOV = 44, CAM_D = 10.5f, AHEAD = 2.2f, LOOK_Y = 1.5f, LOW_ORBIT = 0.1f;
        Vector3 focus; bool firstCam = true;
        void CameraFollow(float dt, float ground)
        {
            if (Cam.fieldOfView != CAM_FOV) Cam.fieldOfView = CAM_FOV;
            float orbit = Mathf.Max(pitch, LOW_ORBIT), up = Mathf.Max(0, LOW_ORBIT - pitch);
            float dist = CAM_D * (1 - 0.4f * Mathf.Min(1, up / 0.5f));
            float fx = -Mathf.Sin(yaw), fz = -Mathf.Cos(yaw);
            var goal = new Vector3(px + fx * AHEAD, LOOK_Y + ground, pz + fz * AHEAD);
            focus = firstCam ? goal : Vector3.Lerp(focus, goal, 1 - Mathf.Exp(-dt * 8)); firstCam = false;
            float back = Mathf.Cos(orbit) * dist; var t = Cam.transform;
            t.position = Conv.P(focus.x - fx * back, focus.y + Mathf.Sin(orbit) * dist, focus.z - fz * back);
            world.CamFocus = focus;
            t.LookAt(Conv.P(focus.x, focus.y, focus.z));
            if (up > 0) t.Rotate(-up * Mathf.Rad2Deg, 0, 0, Space.Self);
        }

        void OnDestroy() { ZV_Music("", 0, 1); }
    }
}
