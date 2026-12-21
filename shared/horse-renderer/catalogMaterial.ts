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
    // Move the entire poll and face together, including the eyes and forelock.
    // The blend is confined to the neck below them.
    float neck = smoothstep(0.49, 0.67, position.y) * smoothstep(0.12, 0.33, position.z);
    posed.y += style.a * neck * 0.056;
    posed.z -= style.a * neck * 0.022;
    if (dye < 0.5 || (dye > 1.5 && dye < 2.5)) {
      albedo = coatTint * shade;
      coatSurface = 1.0;
      if (position.y < 0.065) {
        albedo *= 0.48;
        coatSurface = 0.0;
      } else if (feather.a > 0.0 && position.y < 0.225 && abs(position.z) > 0.083) {
        float edge = 1.0 - smoothstep(0.10, 0.225, position.y);
        float legCenter = sign(position.x) * mix(0.072, 0.093, step(0.0, -position.z));
        posed.x += (position.x - legCenter) * edge * feather.a * 0.9;
        posed.z -= edge * feather.a * 0.019;
        albedo = mix(albedo, feather.rgb * shade, edge);
      }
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
        float mane = smoothstep(0.095, 0.15, position.z)
          * (1.0 - smoothstep(0.28, 0.35, position.z));
        float crown = 1.0 - smoothstep(0.007, 0.034, abs(position.x));
        if (style.x < -1.0) {
          posed.y += mane * crown * 0.09;
        } else if (style.x < 0.0) {
          posed.y += mane * crown * style.x * 0.032;
        } else {
          float locks = 0.91 + 0.09 * sin(position.z * 117.0 + position.x * 92.0);
          float fringe = smoothstep(-0.008, 0.035, -position.x) * mane * style.x * locks;
          posed.y -= fringe * 0.098;
          posed.x -= fringe * 0.132;
        }
        if (QUATERNIUS) {
          float forelock = smoothstep(0.32, 0.40, position.z);
          posed.y -= forelock * (style.x < -1.0 ? 0.039 : 0.014);
          if (style.x < -1.0 && maneAccent.a > 0.0) {
            albedo = mix(albedo, maneAccent.rgb * shade, mane * smoothstep(0.008, 0.036, crown * 0.04 + 0.01));
          }
        }
      }
    }
    if (PROFILE_DETAIL && dye == 4.0) {
      albedo = mix(albedo, coatTint * 0.59 + vec3(0.043, 0.028, 0.025), 0.62);
    }
    if (style.z > 0.0 && !PROFILE_DETAIL) {
      vec3 worldPosition = (modelMatrix * instanceMatrix * vec4(posed, 1.0)).xyz;
      vec3 viewVector = normalize(cameraPosition - worldPosition);
      vec3 halfway = normalize(normalize(vec3(-0.62, 0.63, 0.52)) + viewVector);
      float sheen = pow(max(0.0, dot(worldNormal, halfway)), mix(19.0, 8.0, step(1.0, style.z)));
      albedo = mix(albedo, vec3(1.0, 0.95, 0.83), sheen * style.z * 0.18);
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
      float distanceToCenter = length((fract(grid) - center) * vec3(1.0, 1.05, 0.91));
      float spot = 1.0 - smoothstep(0.27, 0.39, distanceToCenter);
      if (variant == 6.0) spot *= step(0.82, jitter);
      if (variant == 8.0) spot *= 0.38 + 0.62 * smoothstep(0.13, 0.24, distanceToCenter);
      if (pattern > 5.5) {
        float body = smoothstep(0.31, 0.51, p.y) * (1.0 - smoothstep(0.19, 0.33, p.z));
        return body * (0.12 + spot * 0.4);
      }
      if (pattern > 4.5) {
        float rim = 0.26 + (jitter - .5) * .13;
        float ring = smoothstep(.06, rim, distanceToCenter) * (1.0 - smoothstep(rim, .55, distanceToCenter));
        float body = smoothstep(0.34, 0.5, p.y) * (1.0 - smoothstep(0.15, 0.32, p.z));
        return ring * (0.31 + 0.36 * jitter) * body;
      }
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
      * smoothstep(0.060, 0.091, abs(p.z));
    if (face == 0.0) return legMark;
    float z = smoothstep(0.34, 0.45, p.z);
    float x = abs(p.x);
    float head = face == 1.0 ? 1.0 - smoothstep(0.020, 0.032, x + abs(p.y - 0.775) * 0.65)
      : (1.0 - smoothstep(face == 2.0 ? 0.014 : 0.032, face == 2.0 ? 0.022 : 0.045, x))
        * smoothstep(0.64, 0.71, p.y) * (1.0 - smoothstep(0.89, 0.96, p.y));
    return max(z * head, legMark);
  }
`;


/** A finer coat, gentle anatomical shading, and studio light for close-ups only. */
export const profileFragment = /* glsl */ `
  vec3 finishProfile(vec3 albedo, vec3 p, vec3 surfaceNormal, float surface, float finish) {
    vec3 n = normalize(surfaceNormal);
    vec3 key = normalize(vec3(-0.72, 0.58, 0.48));
    float light = 0.57 + max(dot(n, key), 0.0) * 0.44;
    light += max(n.y, 0.0) * 0.13 + max(dot(n, normalize(vec3(0.25, 0.50, -0.80))), 0.0) * 0.16;
    if (surface > 0.5) {
      float flank = exp(-pow((p.y - 0.48 + p.z * 0.075) * 10.0, 2.0));
      float belly = (1.0 - smoothstep(0.24, 0.42, p.y)) * (1.0 - smoothstep(0.12, 0.26, abs(p.z)));
      float muzzle = smoothstep(0.40, 0.50, p.z) * (1.0 - smoothstep(0.65, 0.71, p.y));
      float thigh = exp(-pow((p.z + 0.255) * 11.0, 2.0) - pow((p.y - 0.47) * 9.0, 2.0));
      float strand = sin(p.z * 903.0 + p.y * 124.0 + 3.0 * sin(p.y * 257.0 + p.x * 497.0));
      float grain = catalogHash(floor(p * vec3(660.0, 290.0, 580.0)));
      albedo *= (0.94 + 0.022 * strand + 0.057 * grain + 0.13 * flank + 0.09 * thigh - 0.13 * belly);
      float cheek = exp(-pow((p.z - 0.355) * 17.0, 2.0) - pow((p.y - 0.68) * 23.0, 2.0));
      float eyelid = exp(-pow((p.z - 0.404) * 52.0, 2.0) - pow((p.y - 0.735) * 65.0, 2.0));
      albedo *= 1.0 + .19 * cheek - .24 * eyelid;
      albedo = mix(albedo, albedo * .50 + vec3(.035, .024, .020), muzzle * .66);
      float sheen = pow(max(0.0, dot(n, normalize(key + vec3(-1.0, 0.10, -0.2)))), 16.0);
      albedo += (albedo * 0.40 + vec3(0.056, 0.044, 0.033)) * sheen * (0.20 + finish);
    } else if (surface < -3.5 && surface > -4.5) {
      // A satin muzzle with darker nostrils toward each side.
      float nostril = exp(-pow((abs(p.x) - .024) * 87.0, 2.0)
        - pow((p.y - .62) * 78.0, 2.0) - pow((p.z - .48) * 53.0, 2.0));
      albedo *= .87 + .16 * catalogHash(floor(p * 685.0)) - .51 * nostril;
    } else if (surface > -2.0 && surface < -0.5) {
      float strands = sin(p.x * 1200.0 + p.z * 150.0 + 3.0 * sin(p.y * 38.0 + p.z * 28.0));
      albedo *= 1.02 + strands * 0.08;
    }
    return albedo * light;
  }
`;
