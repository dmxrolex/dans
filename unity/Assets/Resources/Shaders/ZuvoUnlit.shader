// Unlit, vertex coloured, with selectable blending (alpha / additive), depth write, cull,
// fog on/off and the same wind sway as Zuvo/Lit. Used for glows, sprites, sky, FX.
Shader "Zuvo/Unlit"
{
    Properties
    {
        _Color ("Color", Color) = (1,1,1,1)
        _MainTex ("Texture", 2D) = "white" {}
        _Wind ("Wind sway", Float) = 0
        _UseFog ("Use fog", Float) = 1
        [Enum(UnityEngine.Rendering.BlendMode)] _Src ("Src", Float) = 5
        [Enum(UnityEngine.Rendering.BlendMode)] _Dst ("Dst", Float) = 10
        [Enum(Off,0,On,1)] _ZWrite ("ZWrite", Float) = 0
        [Enum(UnityEngine.Rendering.CompareFunction)] _ZTest ("ZTest", Float) = 4
        [Enum(UnityEngine.Rendering.CullMode)] _Cull ("Cull", Float) = 0
        _Offset ("Depth offset", Float) = 0
    }
    SubShader
    {
        Tags { "Queue"="Transparent" "RenderType"="Transparent" "IgnoreProjector"="True" }
        Blend [_Src] [_Dst]
        ZWrite [_ZWrite]
        ZTest [_ZTest]
        Cull [_Cull]
        Offset [_Offset], [_Offset]
        Pass
        {
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma multi_compile_fog
            #include "UnityCG.cginc"
            sampler2D _MainTex;
            float4 _MainTex_ST;
            fixed4 _Color;
            float _Wind;
            float _ZWind;
            float _UseFog;
            struct appdata { float4 vertex : POSITION; float2 uv : TEXCOORD0; fixed4 color : COLOR; };
            struct v2f { float4 pos : SV_POSITION; float2 uv : TEXCOORD0; fixed4 color : COLOR; UNITY_FOG_COORDS(1) };
            v2f vert (appdata v)
            {
                float4 wp = mul(unity_ObjectToWorld, v.vertex);
                float hh = max(0.0, v.vertex.y);
                float sw = sin(_ZWind * 1.6 + wp.x * 0.55 - wp.z * 0.35) + 0.45 * sin(_ZWind * 2.9 + wp.x * 1.7 + wp.z * 0.9);
                v.vertex.x += sw * _Wind * hh * hh;
                v.vertex.z -= sw * _Wind * 0.45 * hh * hh;
                v2f o;
                o.pos = UnityObjectToClipPos(v.vertex);
                o.uv = TRANSFORM_TEX(v.uv, _MainTex);
                o.color = v.color * _Color;
                UNITY_TRANSFER_FOG(o, o.pos);
                return o;
            }
            fixed4 frag (v2f i) : SV_Target
            {
                fixed4 c = tex2D(_MainTex, i.uv) * i.color;
                if (_UseFog > 0.5) { UNITY_APPLY_FOG(i.fogCoord, c); }
                return c;
            }
            ENDCG
        }
    }
}
