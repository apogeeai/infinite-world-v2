varying vec3 vColor;
varying float vTwinkle;

void main()
{
    // Tight round point with a very faint halo — like a real distant star
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if(d > 0.5) discard;
    float core = smoothstep(0.42, 0.0, d);
    float halo = smoothstep(0.5, 0.32, d) * 0.18;
    float a = clamp(core + halo, 0.0, 1.0) * vTwinkle;
    gl_FragColor = vec4(vColor, a);
}