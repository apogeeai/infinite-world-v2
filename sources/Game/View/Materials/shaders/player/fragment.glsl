uniform vec3 uSunPosition;
uniform vec3 uColor;
uniform float uTime;
uniform float uAlpha;

varying vec3 vGameNormal;
varying vec3 vViewDir;
varying vec3 vLocalPos;

void main()
{
    // Fresnel-like edge glow so the spirit feels translucent
    float fresnel = 1.0 - max(dot(vViewDir, vGameNormal), 0.0);
    fresnel = pow(fresnel, 1.6);

    // Soft swirling pattern inside the body
    float swirl = sin(vLocalPos.y * 6.0 - uTime * 2.5 + vLocalPos.x * 3.0) * 0.5 + 0.5;
    swirl *= 0.4;

    vec3 color = uColor + swirl * vec3(0.1, 0.15, 0.2);

    float alpha = (fresnel * 0.85 + swirl * 0.15) * uAlpha;
    alpha = clamp(alpha, 0.0, 1.0);

    gl_FragColor = vec4(color, alpha);
}
