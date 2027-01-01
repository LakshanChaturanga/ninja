import * as THREE from 'three';

const _reflectorWorldPos = new THREE.Vector3();
const _cameraWorldPos = new THREE.Vector3();
const _rotationMatrix = new THREE.Matrix4();
const _lookAtPos = new THREE.Vector3();
const _target = new THREE.Vector3();
const _view = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _normal = new THREE.Vector3(0, 1, 0);
const _reflectorPlane = new THREE.Plane();
const _clipPlane = new THREE.Vector4();
const _q = new THREE.Vector4();
const _textureMatrix = new THREE.Matrix4();
const _biasMatrix = new THREE.Matrix4().set(
  0.5, 0.0, 0.0, 0.5,
  0.0, 0.5, 0.0, 0.5,
  0.0, 0.0, 0.5, 0.5,
  0.0, 0.0, 0.0, 1.0
);

const GLSL_NOISE_AND_RIPPLES = /* glsl */ `
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise2D(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm2(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    v += a * noise2D(p);
    p = p * 2.07 + vec2(17.1, 31.7);
    a *= 0.5;
  }
  return v;
}

// Procedural expanding concentric raindrop impact ripples in world XZ
vec2 rainRippleGrad(vec2 wp, float time, float scale) {
  vec2 total = vec2(0.0);
  for (int layer = 0; layer < 2; layer++) {
    float fLayer = float(layer);
    vec2 uv = wp * (scale + fLayer * 0.45) + vec2(fLayer * 19.3, fLayer * 7.7);
    vec2 cell = floor(uv);
    vec2 loc = fract(uv) - 0.5;

    for (int ox = -1; ox <= 1; ox++) {
      for (int oy = -1; oy <= 1; oy++) {
        vec2 neighbor = vec2(float(ox), float(oy));
        vec2 id = cell + neighbor;
        float h1 = hash21(id + fLayer * 41.0);
        float h2 = hash21(id * 1.37 + 9.2);
        float cycle = fract(time * (0.95 + h2 * 0.55) + h1 * 13.7);
        vec2 center = neighbor + (vec2(h1, h2) - 0.5) * 0.65 - loc;
        float dist = length(center);
        float radius = cycle * 0.62;
        float delta = dist - radius;
        float ring = exp(-delta * delta * 140.0) * sin(delta * 42.0);
        float fade = (1.0 - cycle) * smoothstep(0.0, 0.08, cycle);
        if (dist > 0.0005) {
          total += normalize(center) * (ring * fade);
        }
      }
    }
  }
  return total;
}
`;

export interface PlanarReflectSharedUniforms {
  tReflect: { value: THREE.Texture };
  uReflectMatrix: { value: THREE.Matrix4 };
  uTime: { value: number };
  uMoonDir: { value: THREE.Vector3 };
}

export class PlanarReflectorRig {
  public readonly renderTarget: THREE.WebGLRenderTarget;
  public readonly virtualCamera = new THREE.PerspectiveCamera();
  public readonly shared: PlanarReflectSharedUniforms;
  private createdMaterials: THREE.ShaderMaterial[] = [];

  constructor(renderer: THREE.WebGLRenderer, isSoftwareGl: boolean) {
    const texSize = isSoftwareGl ? 256 : 512;
    const useHalfFloat = !isSoftwareGl && renderer.capabilities.isWebGL2;

    this.renderTarget = new THREE.WebGLRenderTarget(texSize, texSize, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      type: useHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType,
      depthBuffer: true,
    });

    this.shared = {
      tReflect: { value: this.renderTarget.texture },
      uReflectMatrix: { value: new THREE.Matrix4() },
      uTime: { value: 0 },
      uMoonDir: { value: new THREE.Vector3(0.45, 0.36, -0.82).normalize() },
    };
  }

  public updateReflection(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    mainCam: THREE.PerspectiveCamera,
    planeY: number,
    reflectiveGroup: THREE.Object3D,
    skyMesh: THREE.Mesh,
    time: number
  ): void {
    this.shared.uTime.value = time;

    _reflectorWorldPos.set(0, planeY, 0);
    _normal.set(0, 1, 0);
    _cameraWorldPos.setFromMatrixPosition(mainCam.matrixWorld);

    // Ensure camera sits above mirror plane
    if (_cameraWorldPos.y <= planeY + 0.05) {
      return;
    }

    _view.subVectors(_reflectorWorldPos, _cameraWorldPos);
    _view.reflect(_normal).negate();
    _view.add(_reflectorWorldPos);

    _rotationMatrix.extractRotation(mainCam.matrixWorld);
    _lookAtPos.set(0, 0, -1).applyMatrix4(_rotationMatrix).add(_cameraWorldPos);

    _target.subVectors(_reflectorWorldPos, _lookAtPos);
    _target.reflect(_normal).negate();
    _target.add(_reflectorWorldPos);

    _up.set(0, 1, 0).applyMatrix4(_rotationMatrix).reflect(_normal);

    const vCam = this.virtualCamera;
    vCam.position.copy(_view);
    vCam.up.copy(_up);
    vCam.lookAt(_target);
    vCam.far = mainCam.far;
    vCam.near = mainCam.near;
    vCam.fov = mainCam.fov;
    vCam.aspect = mainCam.aspect;
    vCam.updateMatrixWorld();
    vCam.projectionMatrix.copy(mainCam.projectionMatrix);

    // Compute world-space projective reflection matrix (excluding per-mesh modelMatrix)
    _textureMatrix.copy(_biasMatrix);
    _textureMatrix.multiply(vCam.projectionMatrix);
    _textureMatrix.multiply(vCam.matrixWorldInverse);
    this.shared.uReflectMatrix.value.copy(_textureMatrix);

    // Oblique near-plane clipping (Lengyel) so submerged/below-plane geometry cannot bleed into reflections
    _reflectorPlane.setFromNormalAndCoplanarPoint(_normal, _reflectorWorldPos);
    _reflectorPlane.applyMatrix4(vCam.matrixWorldInverse);
    _clipPlane.set(
      _reflectorPlane.normal.x,
      _reflectorPlane.normal.y,
      _reflectorPlane.normal.z,
      _reflectorPlane.constant
    );

    const proj = vCam.projectionMatrix;
    _q.x = (Math.sign(_clipPlane.x) + proj.elements[8]) / proj.elements[0];
    _q.y = (Math.sign(_clipPlane.y) + proj.elements[9]) / proj.elements[5];
    _q.z = -1.0;
    _q.w = (1.0 + proj.elements[10]) / proj.elements[14];

    _clipPlane.multiplyScalar(2.0 / _clipPlane.dot(_q));
    proj.elements[2] = _clipPlane.x;
    proj.elements[6] = _clipPlane.y;
    proj.elements[10] = _clipPlane.z + 1.0 - 0.0025;
    proj.elements[14] = _clipPlane.w;

    // Render mirror scene once into shared renderTarget
    const prevTarget = renderer.getRenderTarget();
    const prevXr = renderer.xr.enabled;
    const prevShadowAuto = renderer.shadowMap.autoUpdate;
    const prevReflectVisible = reflectiveGroup.visible;

    const prevSkyX = skyMesh.position.x;
    const prevSkyY = skyMesh.position.y;
    const prevSkyZ = skyMesh.position.z;

    reflectiveGroup.visible = false;
    skyMesh.position.copy(vCam.position);
    renderer.xr.enabled = false;
    renderer.shadowMap.autoUpdate = false;

    renderer.setRenderTarget(this.renderTarget);
    renderer.state.buffers.depth.setMask(true);
    if (!renderer.autoClear) renderer.clear();
    renderer.render(scene, vCam);

    // Restore state cleanly
    skyMesh.position.set(prevSkyX, prevSkyY, prevSkyZ);
    reflectiveGroup.visible = prevReflectVisible;
    renderer.xr.enabled = prevXr;
    renderer.shadowMap.autoUpdate = prevShadowAuto;
    renderer.setRenderTarget(prevTarget);
  }

  public createRiverReflectMaterial(riverStartX: number, riverEndX: number): THREE.ShaderMaterial {
    const mat = new THREE.ShaderMaterial({
      fog: true,
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        {
          tReflect: this.shared.tReflect,
          uReflectMatrix: this.shared.uReflectMatrix,
          uTime: this.shared.uTime,
          uMoonDir: this.shared.uMoonDir,
          uRiverBounds: { value: new THREE.Vector2(riverStartX, riverEndX) },
        },
      ]),
      vertexShader: /* glsl */ `
        uniform mat4 uReflectMatrix;
        varying vec4 vReflectCoord;
        varying vec3 vWorldPos;
        #include <fog_pars_vertex>

        void main() {
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldPos = worldPos.xyz;
          vReflectCoord = uReflectMatrix * worldPos;
          vec4 mvPosition = viewMatrix * worldPos;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tReflect;
        uniform float uTime;
        uniform vec3 uMoonDir;
        uniform vec2 uRiverBounds;
        varying vec4 vReflectCoord;
        varying vec3 vWorldPos;
        #include <fog_pars_fragment>

        ${GLSL_NOISE_AND_RIPPLES}

        void main() {
          vec2 wp = vWorldPos.xz;
          // Traveling river current + wind chop
          vec2 flow1 = vec2(uTime * 0.42, -uTime * 0.16);
          vec2 flow2 = vec2(-uTime * 0.28, uTime * 0.24);
          float w1 = noise2D(wp * 0.95 + flow1) - 0.5;
          float w2 = noise2D(wp * 2.15 + flow2) - 0.5;
          float w3 = sin(wp.x * 2.6 + uTime * 2.8) * 0.08 + cos(wp.y * 3.1 - uTime * 2.2) * 0.06;

          // Expanding planar raindrop ripple rings across the water
          vec2 dropGrad = rainRippleGrad(wp, uTime, 0.85);

          vec2 slope = vec2(w1 * 0.34 + w2 * 0.2 + w3, w2 * 0.32 - w1 * 0.18) + dropGrad * 0.26;
          vec3 N = normalize(vec3(-slope.x, 1.0, -slope.y));
          vec3 V = normalize(cameraPosition - vWorldPos);

          // Sample true planar reflection with ripple warp
          vec2 projUv = vReflectCoord.xy / max(0.0001, vReflectCoord.w);
          vec2 warp = slope.xy * (0.045 + 0.03 * length(dropGrad));
          vec2 reflUv = clamp(projUv + warp, 0.003, 0.997);
          vec3 reflCol = texture2D(tReflect, reflUv).rgb;

          // Fresnel blend: crisp mirror reflection at grazing viewing angles + rich dark indigo water depth
          float ndotv = clamp(dot(N, V), 0.0, 1.0);
          float fresnel = 0.22 + 0.76 * pow(max(0.0, 1.0 - ndotv), 2.8);
          vec3 deepWater = vec3(0.022, 0.072, 0.115) + vec3(0.015, 0.04, 0.065) * max(0.0, w1);

          vec3 col = mix(deepWater, reflCol * 1.06, fresnel);

          // Crisp moonlight specular glints on ripples & raindrop rings
          vec3 H = normalize(uMoonDir + V);
          float spec = pow(max(dot(N, H), 0.0), 110.0) * 1.35;
          float rippleGlint = clamp(length(dropGrad) * 0.55, 0.0, 0.8) * pow(max(dot(N, H), 0.0), 18.0);
          col += vec3(0.78, 0.9, 1.0) * (spec + rippleGlint);

          // Subtle frothy waterfall & shoreline foam near canyon walls
          float nearWaterfall = 1.0 - smoothstep(0.0, 2.4, abs(vWorldPos.x - (uRiverBounds.x + 0.6)));
          float nearShore = 1.0 - smoothstep(0.0, 1.4, abs(vWorldPos.x - (uRiverBounds.y - 3.6)));
          float foamNoise = smoothstep(0.42, 0.78, noise2D(wp * 2.5 + flow1 * 2.2));
          float foam = clamp(nearWaterfall * (0.45 + 0.55 * foamNoise) + nearShore * 0.45 * foamNoise, 0.0, 0.85);
          col = mix(col, vec3(0.76, 0.91, 1.0), foam * 0.65);

          gl_FragColor = vec4(col, 1.0);
          #include <fog_fragment>
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    this.createdMaterials.push(mat);
    return mat;
  }

  public createWetRoofMaterial(isPuddle: boolean): THREE.ShaderMaterial {
    const mat = new THREE.ShaderMaterial({
      fog: true,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        {
          tReflect: this.shared.tReflect,
          uReflectMatrix: this.shared.uReflectMatrix,
          uTime: this.shared.uTime,
          uMoonDir: this.shared.uMoonDir,
          uIsPuddle: { value: isPuddle ? 1.0 : 0.0 },
        },
      ]),
      vertexShader: /* glsl */ `
        uniform mat4 uReflectMatrix;
        varying vec4 vReflectCoord;
        varying vec3 vWorldPos;
        varying vec2 vUv;
        #include <fog_pars_vertex>

        void main() {
          vUv = uv;
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldPos = worldPos.xyz;
          vReflectCoord = uReflectMatrix * worldPos;
          vec4 mvPosition = viewMatrix * worldPos;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tReflect;
        uniform float uTime;
        uniform vec3 uMoonDir;
        uniform float uIsPuddle;
        varying vec4 vReflectCoord;
        varying vec3 vWorldPos;
        varying vec2 vUv;
        #include <fog_pars_fragment>

        ${GLSL_NOISE_AND_RIPPLES}

        void main() {
          vec2 wp = vWorldPos.xz;
          float puddleAlpha = 1.0;

          if (uIsPuddle > 0.5) {
            // Organic puddle silhouette with feathered wet shoreline
            vec2 centered = (vUv - 0.5) * vec2(2.05, 2.05);
            float warpEdge = (fbm2(wp * 1.45) - 0.5) * 0.36;
            float dist = length(centered) + warpEdge;
            puddleAlpha = 1.0 - smoothstep(0.68, 0.96, dist);
            if (puddleAlpha < 0.01) discard;
          } else {
            // Rain-slicked wet areas across building roofs & palace stones
            float wetPatch = fbm2(wp * 0.42 + vec2(3.1, 7.4));
            float dampEdgeFade = smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.92, vUv.y)
                               * smoothstep(0.0, 0.03, vUv.x) * smoothstep(1.0, 0.97, vUv.x);
            puddleAlpha = smoothstep(0.32, 0.68, wetPatch) * dampEdgeFade * 0.62;
            if (puddleAlpha < 0.01) discard;
          }

          // Concentric raindrop ripples + slight breeze micro-wave
          vec2 dropGrad = rainRippleGrad(wp, uTime, uIsPuddle > 0.5 ? 1.15 : 0.95);
          float breeze = (noise2D(wp * 3.2 + vec2(uTime * 0.4, -uTime * 0.25)) - 0.5) * 0.14;
          vec2 slope = dropGrad * (uIsPuddle > 0.5 ? 0.32 : 0.22) + vec2(breeze, -breeze * 0.7);
          vec3 N = normalize(vec3(-slope.x, 1.0, -slope.y));
          vec3 V = normalize(cameraPosition - vWorldPos);

          vec2 projUv = vReflectCoord.xy / max(0.0001, vReflectCoord.w);
          vec2 reflUv = clamp(projUv + slope.xy * 0.038, 0.003, 0.997);
          vec3 reflCol = texture2D(tReflect, reflUv).rgb;

          float ndotv = clamp(dot(N, V), 0.0, 1.0);
          float invNdotV = max(0.0, 1.0 - ndotv);
          float fresnel = uIsPuddle > 0.5
            ? (0.48 + 0.5 * pow(invNdotV, 2.2))
            : (0.28 + 0.65 * pow(invNdotV, 2.4));

          vec3 baseFilm = uIsPuddle > 0.5 ? vec3(0.025, 0.04, 0.068) : vec3(0.02, 0.032, 0.052);
          vec3 col = mix(baseFilm, reflCol * 1.15, fresnel);

          // Moon & ripple highlight catch
          vec3 H = normalize(uMoonDir + V);
          float spec = pow(max(dot(N, H), 0.0), 72.0) * (uIsPuddle > 0.5 ? 1.1 : 0.75);
          float ringSparkle = clamp(length(dropGrad) * 0.45, 0.0, 0.65);
          col += vec3(0.75, 0.88, 1.0) * (spec + ringSparkle * 0.45);

          float outAlpha = uIsPuddle > 0.5
            ? clamp(puddleAlpha * (0.72 + fresnel * 0.24), 0.0, 0.95)
            : clamp(puddleAlpha * (0.55 + fresnel * 0.45), 0.0, 0.82);

          gl_FragColor = vec4(col, outAlpha);
          #include <fog_fragment>
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    this.createdMaterials.push(mat);
    return mat;
  }

  public createRainSplashRingMaterial(): THREE.ShaderMaterial {
    const mat = new THREE.ShaderMaterial({
      fog: true,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      blending: THREE.NormalBlending,
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        {
          tReflect: this.shared.tReflect,
          uReflectMatrix: this.shared.uReflectMatrix,
        },
      ]),
      vertexShader: /* glsl */ `
        attribute float aAge;
        uniform mat4 uReflectMatrix;
        varying vec4 vReflectCoord;
        varying vec2 vUv;
        varying float vAge;
        #include <fog_pars_vertex>

        void main() {
          vUv = uv;
          vAge = aAge;
          vec4 localPos = vec4(position, 1.0);
          #ifdef USE_INSTANCING
            localPos = instanceMatrix * localPos;
          #endif
          vec4 worldPos = modelMatrix * localPos;
          vReflectCoord = uReflectMatrix * worldPos;
          vec4 mvPosition = viewMatrix * worldPos;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tReflect;
        varying vec4 vReflectCoord;
        varying vec2 vUv;
        varying float vAge;
        #include <fog_pars_fragment>

        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          if (r > 1.0) discard;

          float rad1 = 0.14 + vAge * 0.82;
          float rad2 = max(0.05, rad1 - 0.24);
          float d1 = (r - rad1) * 14.0;
          float d2 = (r - rad2) * 16.0;
          float ring1 = exp(-(d1 * d1));
          float ring2 = exp(-(d2 * d2)) * 0.55;
          float intensity = (ring1 + ring2) * (1.0 - smoothstep(0.55, 1.0, vAge));
          if (intensity < 0.02) discard;

          vec2 radialDir = r > 0.001 ? p / r : vec2(0.0);
          vec2 projUv = vReflectCoord.xy / max(0.0001, vReflectCoord.w);
          vec2 reflUv = clamp(projUv + radialDir * intensity * 0.028, 0.003, 0.997);
          vec3 reflCol = texture2D(tReflect, reflUv).rgb;

          vec3 col = mix(vec3(0.75, 0.88, 1.0), reflCol * 1.4 + vec3(0.32, 0.44, 0.58), 0.72);
          gl_FragColor = vec4(col, clamp(intensity * 0.78, 0.0, 0.85));
          #include <fog_fragment>
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    this.createdMaterials.push(mat);
    return mat;
  }

  public createReflectiveRainMaterial(): THREE.ShaderMaterial {
    const mat = new THREE.ShaderMaterial({
      fog: true,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        {
          tReflect: this.shared.tReflect,
          uReflectMatrix: this.shared.uReflectMatrix,
        },
      ]),
      vertexShader: /* glsl */ `
        uniform mat4 uReflectMatrix;
        varying vec4 vReflectCoord;
        varying vec2 vUv;
        #include <fog_pars_vertex>

        void main() {
          vUv = uv;
          vec4 localPos = vec4(position, 1.0);
          #ifdef USE_INSTANCING
            localPos = instanceMatrix * localPos;
          #endif
          vec4 worldPos = modelMatrix * localPos;
          vReflectCoord = uReflectMatrix * worldPos;
          vec4 mvPosition = viewMatrix * worldPos;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tReflect;
        varying vec4 vReflectCoord;
        varying vec2 vUv;
        #include <fog_pars_fragment>

        void main() {
          // Soft tapered raindrop body with cylindrical refractive curve across X
          float xShape = max(0.0, 1.0 - abs(vUv.x * 2.0 - 1.0));
          float yShape = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.15, vUv.y);
          float dropMask = pow(xShape, 1.4) * yShape;
          if (dropMask < 0.03) discard;

          // Refract & reflect scene planar buffer through the falling droplet lens
          float lensBend = (vUv.x * 2.0 - 1.0) * 0.024;
          vec2 projUv = vReflectCoord.xy / max(0.0001, vReflectCoord.w);
          vec2 reflUv = clamp(projUv + vec2(lensBend, -0.02), 0.003, 0.997);
          vec3 sceneRefl = texture2D(tReflect, reflUv).rgb;

          // Mix reflected lantern/moonlight color with crisp silver rain highlight
          vec3 coreSpec = vec3(0.76, 0.89, 1.0) * (0.28 + 0.55 * pow(xShape, 3.0));
          vec3 col = sceneRefl * 1.15 + coreSpec;

          gl_FragColor = vec4(col, clamp(dropMask * 0.58, 0.0, 0.72));
          #include <fog_fragment>
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    this.createdMaterials.push(mat);
    return mat;
  }

  public dispose(): void {
    this.renderTarget.dispose();
    for (const m of this.createdMaterials) {
      m.dispose();
    }
    this.createdMaterials = [];
  }
}
