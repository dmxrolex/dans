// Lambert lighting with vertex colours, an optional texture, emission and wind sway
// (the same sway the three.js version did in its vertex shader).
Shader "Zuvo/Lit"
{
    Properties
    {
        _Color ("Color", Color) = (1,1,1,1)
        _MainTex ("Texture", 2D) = "white" {}
        _Emission ("Emission", Color) = (0,0,0,0)
        _Wind ("Wind sway", Float) = 0
        _Tint ("Instance tint", Color) = (1,1,1,1)
        [Enum(UnityEngine.Rendering.CullMode)] _Cull ("Cull", Float) = 2
    }
    SubShader
    {
        Tags { "RenderType"="Opaque" }
        Cull [_Cull]
        CGPROGRAM
        #pragma surface surf Lambert vertex:vert
        #pragma multi_compile_instancing
        #pragma target 3.0
        sampler2D _MainTex;
        fixed4 _Color;
        fixed4 _Emission;
        float _Wind;
        float _ZWind;
        UNITY_INSTANCING_BUFFER_START(Props)
            UNITY_DEFINE_INSTANCED_PROP(fixed4, _Tint)
        UNITY_INSTANCING_BUFFER_END(Props)
        struct Input { float2 uv_MainTex; float4 color : COLOR; };
        void vert (inout appdata_full v)
        {
            float4 wp = mul(unity_ObjectToWorld, v.vertex);
            float hh = max(0.0, v.vertex.y);
            float sw = sin(_ZWind * 1.6 + wp.x * 0.55 - wp.z * 0.35) + 0.45 * sin(_ZWind * 2.9 + wp.x * 1.7 + wp.z * 0.9);
            v.vertex.x += sw * _Wind * hh * hh;
            v.vertex.z -= sw * _Wind * 0.45 * hh * hh;
        }
        void surf (Input IN, inout SurfaceOutput o)
        {
            fixed4 c = tex2D(_MainTex, IN.uv_MainTex) * _Color * IN.color * UNITY_ACCESS_INSTANCED_PROP(Props, _Tint);
            o.Albedo = c.rgb;
            o.Emission = _Emission.rgb;
            o.Alpha = c.a;
        }
        ENDCG
    }
    Fallback "Diffuse"
}
