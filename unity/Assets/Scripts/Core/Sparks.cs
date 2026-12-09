using UnityEngine;

namespace Zuvo
{
    /// Bursts of little glowing dots (port of the three.js sparks.emit), one shared particle system.
    public class Sparks : MonoBehaviour
    {
        public static Sparks I;
        ParticleSystem ps;

        public static Sparks Create()
        {
            var go = new GameObject("Sparks");
            I = go.AddComponent<Sparks>();
            var ps = I.ps = go.AddComponent<ParticleSystem>();
            ps.Stop(true, ParticleSystemStopBehavior.StopEmittingAndClear);
            var main = ps.main;
            main.playOnAwake = false;
            main.loop = false;
            main.maxParticles = 1500;
            main.simulationSpace = ParticleSystemSimulationSpace.World;
            main.startSpeed = 0;
            var em = ps.emission; em.enabled = false;
            var sh = ps.shape; sh.enabled = false;
            var sz = ps.sizeOverLifetime; sz.enabled = true;
            sz.size = new ParticleSystem.MinMaxCurve(1, new AnimationCurve(new Keyframe(0, 1), new Keyframe(0.7f, 0.8f), new Keyframe(1, 0)));
            var r = go.GetComponent<ParticleSystemRenderer>();
            var dot = new Canvas(64, 64).FillRadial(32, 32, 0, 32, 32, 32, 0f, "rgba(255,255,255,1)", 0.35f, "rgba(255,255,255,0.9)", 1f, "rgba(255,255,255,0)")
                                        .Rect(0, 0, 64, 64).ToTexture();
            r.sharedMaterial = Mat.Unlit("#ffffff", dot, fog: false);
            r.renderMode = ParticleSystemRenderMode.Billboard;
            r.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            ps.Play();
            return I;
        }

        /// x, y, z in three.js world coords. speed = sideways speed, up = upward speed, grav = gravity (negative pulls down).
        /// flat keeps the spread low and wide (dirt).
        public void Emit(float x, float y, float z, int n, string[] colors, float speed = 2, float up = 2, float size = 0.15f, float life = 0.7f, float grav = -6, bool flat = false)
        {
            var main = ps.main;
            main.gravityModifier = -grav / 9.81f;
            var p = new ParticleSystem.EmitParams { applyShapeToPosition = false };
            Vector3 at = Conv.P(x, y, z);
            for (int i = 0; i < n; i++)
            {
                float a = Random.value * Mathf.PI * 2, s = speed * (0.4f + Random.value * 0.6f);
                p.position = at + new Vector3((Random.value - 0.5f) * 0.2f, 0, (Random.value - 0.5f) * 0.2f);
                p.velocity = new Vector3(Mathf.Cos(a) * s, up * (flat ? 0.3f + Random.value * 0.7f : 0.5f + Random.value), Mathf.Sin(a) * s);
                p.startSize = size * (0.6f + Random.value * 0.8f) * 2;
                p.startLifetime = life * (0.6f + Random.value * 0.6f);
                p.startColor = Col.Hex(colors[Random.Range(0, colors.Length)]).linear;
                ps.Emit(p, 1);
            }
        }
    }
}
