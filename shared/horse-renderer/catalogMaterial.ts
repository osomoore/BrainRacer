/** Packed per-instance catalog material. The cached baked pose atlas remains shared. */
export interface CatalogMaterial {
  tail: number;
  maneAccent: number;
  tailAccent: number;
  feather: number;
  patternColor: number;
  markingColor: number;
  pattern: number;
  variant: number;
  face: number;
  legs: number;
  finish: number;
  maneStyle: number;
  tailStyle: number;
  feathers: number;
  neck: number;
}

export const catalogVertexVariables = /* glsl */ `
  uniform highp sampler2D catalogLooks;
  varying vec3 restPosition;
  varying vec4 patternData;
  varying vec4 markingData;
  varying float coatSurface;
`;

export const catalogVertex = /* glsl */ `
  vec4 tail = texelFetch(catalogLooks, ivec2(0, gl_InstanceID), 0);
  restPosition = position;
  patternData = vec4(0.0);
  markingData = vec4(0.0);
  coatSurface = 0.0;
  if (tail.a > 0.0 && !referenceLook) {
    vec4 maneAccent = texelFetch(catalogLooks, ivec2(1, gl_InstanceID), 0);
    vec4 tailAccent = texelFetch(catalogLooks, ivec2(2, gl_InstanceID), 0);
    vec4 feather = texelFetch(catalogLooks, ivec2(3, gl_InstanceID), 0);
    patternData = texelFetch(catalogLooks, ivec2(4, gl_InstanceID), 0);
    markingData = texelFetch(catalogLooks, ivec2(5, gl_InstanceID), 0);
    vec4 style = texelFetch(catalogLooks, ivec2(6, gl_InstanceID), 0);
    float shade = vendor ? 0.75 + 0.42 * max(color.r, max(color.g, color.b)) : max(0.74, color.r);
    if (dye < 0.5 || (dye > 1.5 && dye < 2.5)) {
      albedo = coatTint * shade;
      coatSurface = 1.0;
      if (position.y < 0.065) {
        albedo *= 0.48;
        coatSurface = 0.0;
      } else if (feather.a > 0.0 && position.y < 0.225 && abs(position.z) > 0.15) {
        float edge = 1.0 - smoothstep(0.10, 0.225, position.y);
        float legCenter = sign(position.x) * 0.092;
        posed.x += (position.x - legCenter) * edge * feather.a * 0.9;
        posed.z -= edge * feather.a * 0.008;
        albedo = mix(albedo, feather.rgb * shade, edge);
      }
      float neck = smoothstep(0.51, 0.86, position.y) * smoothstep(0.12, 0.35, position.z);
      posed.y += style.a * neck * 0.09;
      posed.z -= style.a * neck * 0.04;
    } else if (abs(dye - 1.0) < 0.1) {
      bool isTail = position.z < -0.26;
      if (isTail) {
        albedo = mix(tail.rgb, tailAccent.rgb, step(0.0, position.x) * tailAccent.a) * shade;
        float lower = max(0.0, 0.61 - position.y);
        posed.y -= lower * style.y * 0.28;
        posed.z -= lower * style.y * 0.14;
        posed.x *= 1.0 + lower * style.y * 1.7;
      } else {
        albedo = mix(maneTint, maneAccent.rgb, (1.0 - smoothstep(0.008, 0.025, abs(position.x))) * maneAccent.a) * shade;
        float mane = (1.0 - smoothstep(0.30, 0.42, position.z))
          * (1.0 - smoothstep(0.025, 0.072, abs(position.x)));
        if (style.x < -1.0) {
          posed.y += mane * (0.05 + 0.14 * smoothstep(0.09, 0.33, position.z));
          posed.x *= 1.0 - mane * 0.30;
        } else {
          posed.y -= mane * style.x * (0.07 + max(0.0, 0.83 - position.y) * 0.45);
          posed.x += mane * style.x * 0.025;
        }
        posed.y += style.a * smoothstep(0.52, 0.86, position.y) * 0.08;
      }
    }
    if (style.z > 0.0) {
      vec3 worldPosition = (modelMatrix * instanceMatrix * vec4(posed, 1.0)).xyz;
      vec3 viewVector = normalize(cameraPosition - worldPosition);
      vec3 halfway = normalize(normalize(vec3(-0.62, 0.63, 0.52)) + viewVector);
      float sheen = pow(max(0.0, dot(worldNormal, halfway)), mix(19.0, 8.0, step(1.0, style.z)));
      albedo = mix(albedo, vec3(1.0, 0.95, 0.83), sheen * style.z * 0.35);
    }
  }
`;

export const catalogFragment = /* glsl */ `
  float catalogHash(vec3 p) {
    p = fract(p * vec3(0.1031, 0.11369, 0.13787));
    p += dot(p, p.yzx + 19.19);
    return fract((p.x + p.y) * p.z);
  }

  float coatMask(vec3 p, float pattern, float variant) {
    float lower = 1.0 - smoothstep(0.12, 0.43, p.y);
    float rump = 1.0 - smoothstep(-0.21, 0.04, p.z + 0.09 * sin(p.y * 22.0));
    if (pattern < 0.5) return 0.0;
    if (pattern < 1.5) return lower;
    if (pattern < 2.5) {
      float patchMask = sin(13.0 * p.z + 4.0 * p.x + variant) + 0.7 * sin(16.0 * p.y - 18.0 * p.x)
        + 0.38 * sin(30.0 * p.z - 17.0 * p.y);
      if (variant == 1.0) return 1.0 - smoothstep(0.32, 0.39, p.y + 0.038 * patchMask);
      if (variant == 3.0) return max(smoothstep(0.79, 0.91, p.y) * smoothstep(0.29, 0.44, p.z), smoothstep(1.0, 1.15, patchMask));
      if (variant == 9.0) return smoothstep(0.12, 0.19, sin(9.0 * p.z + 16.0 * p.x) + sin(12.0 * p.y));
      return smoothstep(0.36, 0.49, patchMask + (variant == 2.0 ? lower * 0.9 : 0.0));
    }
    if (pattern < 6.5) {
      float scale = pattern > 5.5 ? 118.0 : (variant == 7.0 ? 15.0 : (variant == 4.0 ? 85.0 : (variant == 5.0 ? 40.0 : 24.0)));
      vec3 grid = p * scale;
      vec3 cell = floor(grid);
      float jitter = catalogHash(cell);
      vec3 center = vec3(jitter, fract(jitter * 17.0), fract(jitter * 29.0)) * 0.45 + 0.275;
      float distanceToCenter = length(fract(grid) - center);
      float spot = 1.0 - smoothstep(0.27, 0.39, distanceToCenter);
      if (variant == 6.0) spot *= step(0.82, jitter);
      if (variant == 8.0) spot *= 0.38 + 0.62 * smoothstep(0.13, 0.24, distanceToCenter);
      if (pattern > 5.5) return spot * (1.0 - lower) * 0.65;
      if (pattern > 4.5) return spot * 0.6 * (1.0 - lower);
      if (pattern > 3.5) return rump * (1.0 - spot * 0.92);
      return spot;
    }
    if (pattern < 7.5) return smoothstep(0.69, 0.87, sin(81.0 * p.z + 3.0 * sin(14.0 * p.y + 19.0 * p.x))) * (1.0 - 0.55 * lower);
    if (pattern < 8.5) {
      float dorsal = (1.0 - smoothstep(0.012, 0.03, abs(p.x))) * smoothstep(0.57, 0.65, p.y) * (1.0 - step(0.28, p.z));
      return max(dorsal, lower * smoothstep(0.45, 0.78, sin(p.y * 140.0 + p.z * 21.0)));
    }
    return 0.16 * smoothstep(0.5, 0.88, sin(p.y * 130.0 + sin(p.z * 130.0)) * sin(p.x * 130.0));
  }

  float whiteMark(vec3 p, float packed) {
    float face = mod(packed, 4.0);
    float legData = floor(packed / 4.0);
    float leg = step(0.0, p.x) + 2.0 * (1.0 - step(0.0, p.z));
    float sock = mod(floor(legData / pow(4.0, leg)), 4.0);
    float legMark = step(0.5, sock) * (1.0 - smoothstep(0.12 + (sock - 1.0) * 0.10, 0.15 + (sock - 1.0) * 0.10, p.y))
      * smoothstep(0.14, 0.19, abs(p.z));
    if (face == 0.0) return legMark;
    float z = step(0.30, p.z);
    float x = abs(p.x);
    float head = face == 1.0 ? 1.0 - smoothstep(0.030, 0.043, x + abs(p.y - 0.86))
      : (1.0 - smoothstep(face == 2.0 ? 0.014 : 0.041, face == 2.0 ? 0.022 : 0.054, x))
        * smoothstep(0.64, 0.71, p.y) * (1.0 - smoothstep(0.89, 0.96, p.y));
    return max(z * head, legMark);
  }
`;
