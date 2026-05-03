uniform float uTime;
uniform vec3 uVelocity;

varying vec3 vGameNormal;
varying vec3 vViewDir;
varying vec3 vLocalPos;

void main()
{
    vec3 pos = position;

    // Swirl distortion: twist around Y based on height + time
    float swirl = sin(pos.y * 3.0 + uTime * 2.0) * 0.15;
    float c = cos(swirl);
    float s = sin(swirl);
    pos.xz = mat2(c, -s, s, c) * pos.xz;

    // Pulse a touch
    pos += normal * sin(uTime * 1.6 + pos.y * 4.0) * 0.05;

    // Stretch slightly along velocity (breeze trail)
    float speed = length(uVelocity.xz);
    pos.xz += uVelocity.xz * 0.4 * smoothstep(0.0, 0.05, speed) * (pos.y * 0.5 + 0.5);

    vec4 modelPosition = modelMatrix * vec4(pos, 1.0);
    vec4 viewPosition = viewMatrix * modelPosition;
    gl_Position = projectionMatrix * viewPosition;

    vec3 worldNormal = normalize(mat3(modelMatrix[0].xyz, modelMatrix[1].xyz, modelMatrix[2].xyz) * normal);
    vGameNormal = worldNormal;
    vViewDir = normalize(cameraPosition - modelPosition.xyz);
    vLocalPos = pos;
}
