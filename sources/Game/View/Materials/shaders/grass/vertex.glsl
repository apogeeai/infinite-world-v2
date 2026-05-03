#define M_PI 3.1415926535897932384626433832795

uniform float uTime;
uniform float uGrassDistance;
uniform vec3 uPlayerPosition;
uniform vec3 uPlayerVelocity;
uniform float uTerrainSize;
uniform float uTerrainTextureSize;
uniform sampler2D uTerrainATexture;
uniform vec2 uTerrainAOffset;
uniform sampler2D uTerrainBTexture;
uniform vec2 uTerrainBOffset;
uniform sampler2D uTerrainCTexture;
uniform vec2 uTerrainCOffset;
uniform sampler2D uTerrainDTexture;
uniform vec2 uTerrainDOffset;
uniform sampler2D uNoiseTexture;
uniform float uFresnelOffset;
uniform float uFresnelScale;
uniform float uFresnelPower;
uniform vec3 uSunPosition;

attribute vec2 center;
// attribute float tipness;

varying vec3 vColor;

#include ../partials/inverseLerp.glsl
#include ../partials/remap.glsl
#include ../partials/getSunShade.glsl;
#include ../partials/getSunShadeColor.glsl;
#include ../partials/getSunReflection.glsl;
#include ../partials/getSunReflectionColor.glsl;
#include ../partials/getGrassAttenuation.glsl;
#include ../partials/getRotatePivot2d.glsl;

void main()
{
    // Recalculate center and keep around player
    vec2 newCenter = center;
    newCenter -= uPlayerPosition.xz;
    float halfSize = uGrassDistance * 0.5;
    newCenter.x = mod(newCenter.x + halfSize, uGrassDistance) - halfSize;
    newCenter.y = mod(newCenter.y + halfSize, uGrassDistance) - halfSize; // Y considered as Z
    vec4 modelCenter = modelMatrix * vec4(newCenter.x, 0.0, newCenter.y, 1.0);

    // Move grass to center
    vec4 modelPosition = modelMatrix * vec4(position, 1.0);
    modelPosition.xz += newCenter; // Y considered as Z

    // Rotate blade to face camera
    float angleToCamera = atan(modelCenter.x - cameraPosition.x, modelCenter.z - cameraPosition.z);
    modelPosition.xz = getRotatePivot2d(modelPosition.xz, angleToCamera, modelCenter.xz);

    // Terrains data
    vec2 terrainAUv = (modelPosition.xz - uTerrainAOffset.xy) / uTerrainSize;
    vec2 terrainBUv = (modelPosition.xz - uTerrainBOffset.xy) / uTerrainSize;
    vec2 terrainCUv = (modelPosition.xz - uTerrainCOffset.xy) / uTerrainSize;
    vec2 terrainDUv = (modelPosition.xz - uTerrainDOffset.xy) / uTerrainSize;

    float fragmentSize = 1.0 / uTerrainTextureSize;
    vec4 terrainAColor = texture2D(uTerrainATexture, terrainAUv * (1.0 - fragmentSize) + fragmentSize * 0.5);
    vec4 terrainBColor = texture2D(uTerrainBTexture, terrainBUv * (1.0 - fragmentSize) + fragmentSize * 0.5);
    vec4 terrainCColor = texture2D(uTerrainCTexture, terrainCUv * (1.0 - fragmentSize) + fragmentSize * 0.5);
    vec4 terrainDColor = texture2D(uTerrainDTexture, terrainDUv * (1.0 - fragmentSize) + fragmentSize * 0.5);

    vec4 terrainData = vec4(0);
    terrainData += step(0.0, terrainAUv.x) * step(terrainAUv.x, 1.0) * step(0.0, terrainAUv.y) * step(terrainAUv.y, 1.0) * terrainAColor;
    terrainData += step(0.0, terrainBUv.x) * step(terrainBUv.x, 1.0) * step(0.0, terrainBUv.y) * step(terrainBUv.y, 1.0) * terrainBColor;
    terrainData += step(0.0, terrainCUv.x) * step(terrainCUv.x, 1.0) * step(0.0, terrainCUv.y) * step(terrainCUv.y, 1.0) * terrainCColor;
    terrainData += step(0.0, terrainDUv.x) * step(terrainDUv.x, 1.0) * step(0.0, terrainDUv.y) * step(terrainDUv.y, 1.0) * terrainDColor;

    vec3 normal = terrainData.rgb;

    modelPosition.y += terrainData.a;
    modelCenter.y += terrainData.a;

    // Slope
    float slope = 1.0 - abs(dot(vec3(0.0, 1.0, 0.0), normal));

    // Attenuation
    float distanceScale = getGrassAttenuation(modelCenter.xz);
    float slopeScale = smoothstep(remap(slope, 0.4, 0.5, 1.0, 0.0), 0.0, 1.0);
    float scale = distanceScale * slopeScale;
    modelPosition.xyz = mix(modelCenter.xyz, modelPosition.xyz, scale);

    // Tipness
    float tipness = step(2.0, mod(float(gl_VertexID) + 1.0, 3.0));

    // Wind — multi-octave for fluid, breathing motion
    vec2 baseUv = modelPosition.xz * 0.018;
    // Slow large gust
    vec2 noiseUv1 = baseUv + uTime * 0.085;
    vec4 noiseColor1 = texture2D(uNoiseTexture, noiseUv1);
    // Faster ripple at finer scale
    vec2 noiseUv2 = baseUv * 3.7 + uTime * 0.22;
    vec4 noiseColor2 = texture2D(uNoiseTexture, noiseUv2);

    // Combined sway (large gust dominates, ripple adds fluttery detail)
    float swayX = (noiseColor1.x - 0.5) * 1.7 + (noiseColor2.x - 0.5) * 0.6;
    float swayZ = (noiseColor1.y - 0.5) * 1.7 + (noiseColor2.y - 0.5) * 0.6;

    // Sinusoidal global rolling wave so the field breathes together
    float wave = sin(uTime * 1.2 + modelPosition.x * 0.18 + modelPosition.z * 0.14) * 0.18;

    modelPosition.x += (swayX + wave) * tipness * scale;
    modelPosition.z += (swayZ + wave * 0.7) * tipness * scale;
    // Slight vertical bob so tips lift on the gust
    modelPosition.y += abs(noiseColor1.x - 0.5) * tipness * scale * 0.12;

    // Breeze player reaction: bend blades hard around player along travel direction
    vec2 toPlayer = modelCenter.xz - uPlayerPosition.xz;
    float distToPlayer = length(toPlayer);
    float breezeRadius = 8.0;
    float breezeFalloff = 1.0 - smoothstep(0.0, breezeRadius, distToPlayer);
    vec2 awayDir = normalize(toPlayer + vec2(0.0001));
    float velLen = length(uPlayerVelocity.xz);
    vec2 pushDir = velLen > 0.001 ? normalize(uPlayerVelocity.xz) : awayDir;
    // Stronger bend in direction of travel
    float bend = breezeFalloff * tipness * scale * (1.4 + velLen * 22.0);
    modelPosition.x += pushDir.x * bend;
    modelPosition.z += pushDir.y * bend;
    // Stronger radial outward push (presence)
    modelPosition.x += awayDir.x * breezeFalloff * tipness * scale * 0.45;
    modelPosition.z += awayDir.y * breezeFalloff * tipness * scale * 0.45;
    // Tips lift more, base presses gently
    modelPosition.y += breezeFalloff * tipness * scale * 0.18;

    // Final position
    vec4 viewPosition = viewMatrix * modelPosition;
    gl_Position = projectionMatrix * viewPosition;
    
    vec3 viewDirection = normalize(modelPosition.xyz - cameraPosition);
    // vec3 normal = vec3(0.0, 1.0, 0.0);
    vec3 worldNormal = normalize(mat3(modelMatrix[0].xyz, modelMatrix[1].xyz, modelMatrix[2].xyz) * normal);
    vec3 viewNormal = normalize(normalMatrix * normal);

    // Grass color (Wii-resort palette: lime tips, saturated mid, deep dark base)
    vec3 uGrassLightColor   = vec3(0.486, 1.000, 0.227); // #7CFF3A
    vec3 uGrassDefaultColor = vec3(0.157, 0.831, 0.278); // #28D447
    vec3 uGrassShadedColor  = vec3(0.082, 0.569, 0.227); // #15913A
    vec3 lowColor = mix(uGrassShadedColor, uGrassDefaultColor, 1.0 - scale);
    // Tips lean toward bright lime
    vec3 tipColor = mix(uGrassDefaultColor, uGrassLightColor, 0.6);
    vec3 color = mix(lowColor, tipColor, tipness);

    // Brighten grass near the breeze (lime pop) — extra glow on tips
    vec3 popColor = vec3(0.74, 1.00, 0.42);
    color = mix(color, popColor, breezeFalloff * (0.55 + tipness * 0.35));
    // Soft halo ring just inside the breeze radius
    float halo = smoothstep(0.55, 1.0, breezeFalloff);
    color += vec3(0.20, 0.35, 0.10) * halo * tipness;

    // Sun shade
    float sunShade = getSunShade(normal);
    color = getSunShadeColor(color, sunShade);

    // Sun reflection
    float sunReflection = getSunReflection(viewDirection, worldNormal, viewNormal);
    color = getSunReflectionColor(color, sunReflection);

    vColor = color;
    // vColor = vec3(slope);
}