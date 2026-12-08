// The club's "camera look": bloom + long horizontal light streaks + a lime/white
// haze, so lights blow out like a phone filming a real stage.
//
//   scene -> HDR target (MSAA) -> bright pass (1/4 res) -> blur H/V
//                                                       -> long horizontal streak
//   composite: scene + bloom + streak, then haze lift -> screen
//
// All passes after the scene run at quarter resolution (a few cheap full-screen
// triangles), so phones keep their frame rate. post.bloom / post.streak / post.haze
// are set every frame from the music (stage3d.js).

import * as THREE from '../vendor/three.module.min.js';

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

const BRIGHT = `
uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uThr, uKnee;
varying vec2 vUv;
void main() {
  vec3 s = texture2D(tSrc, vUv + uTexel * vec2(-1.0, -1.0)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1.0, -1.0)).rgb
         + texture2D(tSrc, vUv + uTexel * vec2(-1.0, 1.0)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1.0, 1.0)).rgb;
  s *= 0.25;
  // A NaN/Inf pixel in the scene (a degenerate normal, a half-float overflow) would be
  // smeared by the blur and the long streak into big white blocks: drop it here.
  if (any(isnan(s)) || any(isinf(s))) s = vec3(0.0);
  s = clamp(s, 0.0, 32.0);
  float l = max(max(s.r, s.g), s.b);
  float w = clamp((l - uThr) / uKnee, 0.0, 1.0);
  gl_FragColor = vec4(s * w * w, 1.0);
}`;

// 9-tap gaussian in 5 fetches (linear filtering does the in-between taps)
const BLUR = `
uniform sampler2D tSrc; uniform vec2 uDir;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tSrc, vUv).rgb * 0.2270270;
  c += (texture2D(tSrc, vUv + uDir * 1.3846154).rgb + texture2D(tSrc, vUv - uDir * 1.3846154).rgb) * 0.3162162;
  c += (texture2D(tSrc, vUv + uDir * 3.2307692).rgb + texture2D(tSrc, vUv - uDir * 3.2307692).rgb) * 0.0702703;
  gl_FragColor = vec4(c, 1.0);
}`;

// horizontal smear with an exponential falloff (run twice with a bigger step)
const STREAK = `
uniform sampler2D tSrc; uniform vec2 uStep; uniform float uFall;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tSrc, vUv).rgb;
  float wsum = 1.0, w = 1.0;
  for (int i = 1; i <= 7; i++) {
    w *= uFall;
    float o = float(i);
    c += (texture2D(tSrc, vUv + uStep * o).rgb + texture2D(tSrc, vUv - uStep * o).rgb) * w;
    wsum += 2.0 * w;
  }
  gl_FragColor = vec4(c / wsum, 1.0);
}`;

const COMPOSITE = `
uniform sampler2D tBase, tBloom, tStreak;
uniform float uBloom, uStreak, uHaze;
uniform vec3 uStreakCol, uHazeCol;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tBase, vUv).rgb;
  if (any(isnan(c)) || any(isinf(c))) c = vec3(0.0);
  c += texture2D(tBloom, vUv).rgb * uBloom;
  c += texture2D(tStreak, vUv).rgb * uStreakCol * uStreak;
  // haze: lifts the darks toward a lime/white glow (smoke lit by the stage)
  c += uHazeCol * uHaze * (1.0 - clamp(c, 0.0, 1.0));
  gl_FragColor = vec4(min(c, vec3(1.0)), 1.0);
  #include <colorspace_fragment>
}`;

export function makePost(renderer) {
  const gl2 = renderer.capabilities.isWebGL2;
  const type = gl2 && (renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'))
    ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const opts = { type, depthBuffer: false, stencilBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
  const main = new THREE.WebGLRenderTarget(4, 4, { ...opts, depthBuffer: true, samples: gl2 ? 4 : 0 });
  const a = new THREE.WebGLRenderTarget(4, 4, opts);
  const b = new THREE.WebGLRenderTarget(4, 4, opts);
  const s1 = new THREE.WebGLRenderTarget(4, 4, opts);
  const s2 = new THREE.WebGLRenderTarget(4, 4, opts);

  const mat = (frag, uniforms) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });
  const bright = mat(BRIGHT, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uThr: { value: 0.8 }, uKnee: { value: 0.5 } });
  const blur = mat(BLUR, { tSrc: { value: null }, uDir: { value: new THREE.Vector2() } });
  const streak = mat(STREAK, { tSrc: { value: null }, uStep: { value: new THREE.Vector2() }, uFall: { value: 0.86 } });
  const comp = mat(COMPOSITE, {
    tBase: { value: main.texture }, tBloom: { value: a.texture }, tStreak: { value: s2.texture },
    uBloom: { value: 1 }, uStreak: { value: 1 }, uHaze: { value: 0 },
    uStreakCol: { value: new THREE.Color(0.85, 1.0, 0.8) }, uHazeCol: { value: new THREE.Color(0.55, 0.85, 0.5) },
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bright);
  quad.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(quad);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  let qw = 4, qh = 4;

  const pass = (r, m, target) => { quad.material = m; r.setRenderTarget(target); r.render(scene, cam); };

  const post = {
    enabled: true,
    targets: { main, a, s2 }, // dev checks
    bloom: 1.1, streak: 0.9, haze: 0.08,
    tint(haze, streak) { comp.uniforms.uHazeCol.value.copy(haze); comp.uniforms.uStreakCol.value.copy(streak); },
    setSize(w, h) { // drawing-buffer pixels
      main.setSize(w, h);
      qw = Math.max(16, Math.round(Math.min(w / 4, 480)));
      qh = Math.max(16, Math.round(qw * h / w));
      a.setSize(qw, qh); b.setSize(qw, qh);
      s1.setSize(qw, Math.round(qh / 2)); s2.setSize(qw, Math.round(qh / 2));
      bright.uniforms.uTexel.value.set(1 / w, 1 / h);
    },
    // Draw the scene through the effect. `clip` = clipping planes for the scene only.
    render(r, sceneIn, camera, clip) {
      r.setRenderTarget(main);
      r.clippingPlanes = clip;
      r.render(sceneIn, camera);
      r.clippingPlanes = [];
      bright.uniforms.tSrc.value = main.texture;
      pass(r, bright, a);
      // bloom: two blur rounds (tight + wide)
      for (const sp of [1, 2.2]) {
        blur.uniforms.tSrc.value = a.texture; blur.uniforms.uDir.value.set(sp / qw, 0); pass(r, blur, b);
        blur.uniforms.tSrc.value = b.texture; blur.uniforms.uDir.value.set(0, sp / qh); pass(r, blur, a);
      }
      // streaks from the blurred highlights: short smear, then a long one
      streak.uniforms.tSrc.value = a.texture; streak.uniforms.uStep.value.set(1.5 / qw, 0); pass(r, streak, s1);
      streak.uniforms.tSrc.value = s1.texture; streak.uniforms.uStep.value.set(9 / qw, 0); pass(r, streak, s2);
      comp.uniforms.uBloom.value = post.bloom;
      comp.uniforms.uStreak.value = post.streak;
      comp.uniforms.uHaze.value = post.haze;
      pass(r, comp, null);
    },
  };
  return post;
}
