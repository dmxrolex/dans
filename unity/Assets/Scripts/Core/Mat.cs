// Material and object helpers for the code-built world.
using UnityEngine;
using UnityEngine.Rendering;

namespace Zuvo
{
    public static class Mat
    {
        static Shader lit, fade, unlit;
        static Shader Lit_ => lit ? lit : lit = Shader.Find("Zuvo/Lit");
        static Shader Fade_ => fade ? fade : fade = Shader.Find("Zuvo/LitFade");
        static Shader Unlit_ => unlit ? unlit : unlit = Shader.Find("Zuvo/Unlit");

        /// Global wind clock for every swaying thing.
        public static float WindTime { set => Shader.SetGlobalFloat("_ZWind", value); }

        /// Lambert, vertex colours (MeshLambertMaterial with vertexColors).
        public static Material Lit(string col = "#ffffff", Texture tex = null, float wind = 0, bool twoSided = false,
                                   string emissive = null, Vector2? repeat = null, bool instanced = false)
        {
            var m = new Material(Lit_) { color = Col.Hex(col) };
            if (tex) m.mainTexture = tex;
            if (repeat.HasValue) m.mainTextureScale = repeat.Value;
            m.SetFloat("_Wind", wind);
            m.SetFloat("_Cull", twoSided ? (float)CullMode.Off : (float)CullMode.Back);
            if (emissive != null) m.SetColor("_Emission", Col.Hex(emissive));
            m.enableInstancing = instanced;
            return m;
        }

        /// Lambert with alpha blending and a depth offset (decals: paths, dirt).
        public static Material Fade(string col = "#ffffff", Texture tex = null, float offset = -1, float alpha = 1, Vector2? repeat = null)
        {
            var m = new Material(Fade_);
            Color c = Col.Hex(col); c.a = alpha;
            m.color = c;
            if (tex) m.mainTexture = tex;
            if (repeat.HasValue) m.mainTextureScale = repeat.Value;
            m.SetFloat("_Offset", offset);
            return m;
        }

        /// MeshBasicMaterial: unlit; transparent unless opaque = true.
        public static Material Unlit(string col = "#ffffff", Texture tex = null, bool additive = false, bool zwrite = false,
                                     bool fog = true, bool twoSided = true, float wind = 0, float opacity = 1,
                                     bool opaque = false, int queue = 3000, float offset = 0)
        {
            var m = new Material(Unlit_);
            Color c = Col.Hex(col); c.a = opacity;
            m.color = c;
            if (tex) m.mainTexture = tex;
            if (opaque)
            {
                m.SetFloat("_Src", (float)BlendMode.One); m.SetFloat("_Dst", (float)BlendMode.Zero);
                m.SetFloat("_ZWrite", 1); m.renderQueue = 2000;
            }
            else
            {
                m.SetFloat("_Src", (float)BlendMode.SrcAlpha);
                m.SetFloat("_Dst", additive ? (float)BlendMode.One : (float)BlendMode.OneMinusSrcAlpha);
                m.SetFloat("_ZWrite", zwrite ? 1 : 0);
                m.renderQueue = queue;
            }
            m.SetFloat("_UseFog", fog ? 1 : 0);
            m.SetFloat("_Cull", twoSided ? (float)CullMode.Off : (float)CullMode.Back);
            m.SetFloat("_Wind", wind);
            m.SetFloat("_Offset", offset);
            return m;
        }

        public static void Opacity(Material m, float a) { Color c = m.color; c.a = a; m.color = c; }
    }

    public static class Obj
    {
        /// A mesh object placed in three.js coordinates (position + Euler XYZ, radians).
        public static GameObject Mesh(Transform parent, Mesh mesh, Material mat, float x = 0, float y = 0, float z = 0,
                                      float rx = 0, float ry = 0, float rz = 0, string name = "mesh")
        {
            var go = new GameObject(name);
            go.transform.SetParent(parent, false);
            go.transform.localPosition = Conv.P(x, y, z);
            go.transform.localRotation = Conv.Rot(rx, ry, rz);
            go.AddComponent<MeshFilter>().sharedMesh = mesh;
            var r = go.AddComponent<MeshRenderer>();
            r.sharedMaterial = mat;
            r.shadowCastingMode = ShadowCastingMode.Off;
            r.receiveShadows = false;
            return go;
        }

        public static GameObject Mesh(Transform parent, Geo geo, Material mat, float x = 0, float y = 0, float z = 0,
                                      float rx = 0, float ry = 0, float rz = 0, string name = "mesh")
            => Mesh(parent, MeshBuild.Single(geo), mat, x, y, z, rx, ry, rz, name);

        public static GameObject Group(Transform parent, float x = 0, float y = 0, float z = 0, string name = "group")
        {
            var go = new GameObject(name);
            go.transform.SetParent(parent, false);
            go.transform.localPosition = Conv.P(x, y, z);
            return go;
        }

        static Mesh quad;
        /// A 1 x 1 quad facing the camera's back (for billboards).
        public static Mesh Quad => quad ? quad : quad = MeshBuild.Single(Shapes.Plane(1, 1));
    }

    /// Keeps a quad turned towards the camera (three.js Sprite).
    public class Billboard : MonoBehaviour
    {
        public static Camera Cam;
        void LateUpdate()
        {
            if (!Cam) return;
            transform.rotation = Cam.transform.rotation; // the quad's front faces -z, i.e. the camera
        }
    }
}
