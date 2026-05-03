#define M_PI 3.1415926535897932384626433832795

uniform vec3 uSunPosition;
uniform float uSize;
uniform float uBrightness;
uniform float uHeightFragments;
uniform float uTime;

attribute float aSize;
attribute vec3 aColor;
attribute vec2 aTwinkle; // x = phase, y = frequency

varying vec3 vColor;
varying float vTwinkle;

void main()
{
    // Vertex position
    vec4 modelPosition = modelMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * viewMatrix * modelPosition;

    // Sun size multiplier
    vec3 normalizedPosition = normalize(modelPosition.xyz);
    float sunSizeMultiplier = 1.0 - (dot(normalize(uSunPosition), normalizedPosition) * 0.5 + 0.5);

    // Twinkle: gentle sinusoidal pulse per-star, never goes fully dark
    float t = sin(uTime * aTwinkle.y + aTwinkle.x);
    float twinkle = 0.55 + 0.45 * (t * 0.5 + 0.5);
    vTwinkle = twinkle;

    gl_PointSize = aSize * uSize * sunSizeMultiplier * uHeightFragments * twinkle;

    // Clip out if too small
    if(gl_PointSize < 0.5)
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);

    vColor = mix(aColor, vec3(1.0), uBrightness);
}