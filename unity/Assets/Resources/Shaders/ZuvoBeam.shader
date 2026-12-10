// Light beams (moving heads, sharp beams): additive, bright at the source (uv.y = 1)
// fading along the cone, and soft at the silhouette edges (rim = view . normal).
Shader "Zuvo/Beam"
{
    Properties
    {
        _Color ("Color", Color) = (1,1,1,1)
        _Opacity ("Opacity", Float) = 0.3
    }
    SubShader
    {
        Tags { "Queue"="Transparent+10" "RenderType"="Transparent" "IgnoreProjector"="True" }
        Blend SrcAlpha One
        ZWrite Off
        Cull Off
        Pass
        {
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "UnityCG.cginc"
            fixed4 _Color;
            float _Opacity;
            struct appdata { float4 vertex : POSITION; float3 normal : NORMAL; float2 uv : TEXCOORD0; };
            struct v2f { float4 pos : SV_POSITION; float2 uv : TEXCOORD0; float3 n : TEXCOORD1; float3 v : TEXCOORD2; };
            v2f vert (appdata i)
            {
                v2f o;
                o.pos = UnityObjectToClipPos(i.vertex);
                o.uv = i.uv;
                o.n = UnityObjectToWorldNormal(i.normal);
                o.v = normalize(_WorldSpaceCameraPos - mul(unity_ObjectToWorld, i.vertex).xyz);
                return o;
            }
            fixed4 frag (v2f i) : SV_Target
            {
                float along = pow(saturate(i.uv.y), 1.4);
                float rim = pow(abs(dot(normalize(i.n), normalize(i.v))), 1.6);
                return fixed4(_Color.rgb, _Opacity * along * rim);
            }
            ENDCG
        }
    }
}
