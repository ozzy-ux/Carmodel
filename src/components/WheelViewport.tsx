import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import {
  CAR_CAMERA_PRESETS,
  CAR_PAINTS,
  computeCarDimensions,
  type CarCameraPresetId,
  type CarConfig,
  type ViewMode,
} from '../utils/carMath';
import {
  CAMERA_PRESETS,
  computeAngularVelocityRadPerSec,
  computeBlurFactor,
  computeExplodedOffsets,
  computeWheelDimensions,
  type CameraPresetId,
  type WheelConfig,
} from '../utils/wheelMath';
import { createStudioFloorTexture } from '../three/tireTextures';
import { buildWheelAssembly, type WheelAssemblyRefs } from '../three/wheelBuilder';
import { buildCarAssembly, type CarAssemblyRefs } from '../three/carBuilder';

export type AnyCameraPresetId = CameraPresetId | CarCameraPresetId;

interface WheelViewportProps {
  viewMode: ViewMode;
  wheelConfig: WheelConfig;
  carConfig: CarConfig;
  cameraRequest: { id: AnyCameraPresetId; seq: number };
}

function detectSoftwareGl(): boolean {
  const probe = document.createElement('canvas');
  const gl = probe.getContext('webgl2') || probe.getContext('webgl');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const rendererStr = String(gl.getParameter(param) || '');
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
}

const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();

function wheelStructKeyOf(cfg: WheelConfig): string {
  return [
    cfg.tread,
    cfg.compound,
    cfg.rimStyle,
    cfg.rimFinish,
    cfg.caliperColor,
    cfg.widthMm,
    cfg.aspectRatio,
    cfg.rimInches,
    Math.round(cfg.wear * 20),
    Math.round(cfg.dirt * 20),
  ].join('|');
}

function carStructKeyOf(carCfg: CarConfig, wheelCfg: WheelConfig): string {
  return [
    wheelStructKeyOf(wheelCfg),
    carCfg.bodyStyle,
    carCfg.wheelbaseM,
    carCfg.trackWidthM,
    carCfg.rideHeightM,
    carCfg.fenderFlare,
    wheelCfg.camberDeg,
  ].join('||');
}

function resolvePreset(id: AnyCameraPresetId): {
  position: [number, number, number];
  target: [number, number, number];
} {
  if (id in CAR_CAMERA_PRESETS) {
    return CAR_CAMERA_PRESETS[id as CarCameraPresetId];
  }
  return CAMERA_PRESETS[id as CameraPresetId];
}

export default function WheelViewport({
  viewMode,
  wheelConfig,
  carConfig,
  cameraRequest,
}: WheelViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef({ viewMode, wheelConfig, carConfig });
  const [webglError, setWebglError] = useState<string | null>(null);

  const controllerRef = useRef<{
    syncState: (mode: ViewMode, wCfg: WheelConfig, cCfg: CarConfig) => void;
    requestCamera: (presetId: AnyCameraPresetId) => void;
  } | null>(null);

  useEffect(() => {
    stateRef.current = { viewMode, wheelConfig, carConfig };
    controllerRef.current?.syncState(viewMode, wheelConfig, carConfig);
  }, [viewMode, wheelConfig, carConfig]);

  useEffect(() => {
    if (!controllerRef.current || cameraRequest.seq === 0) return;
    controllerRef.current.requestCamera(cameraRequest.id);
  }, [cameraRequest]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('امکان راه‌اندازی WebGL در این مرورگر وجود ندارد.');
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.setAttribute('data-testid', 'studio-canvas');
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('ارتباط گرافیکی WebGL قطع شد. صفحه را بازنشانی کنید.');
    };
    const onContextRestored = () => setWebglError(null);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xdde3ea);
    scene.fog = new THREE.Fog(0xdde3ea, 7.5, 22);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const camera = new THREE.PerspectiveCamera(35, width / height, 0.08, 60);

    const initialMode = stateRef.current.viewMode;
    const initPreset =
      initialMode === 'car' ? CAR_CAMERA_PRESETS['car-hero'] : CAMERA_PRESETS.hero;
    camera.position.set(...initPreset.position);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...initPreset.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.maxPolarAngle = Math.PI * 0.492;
    controls.minPolarAngle = 0.12;
    controls.minDistance = initialMode === 'car' ? 2.2 : 0.72;
    controls.maxDistance = initialMode === 'car' ? 9.5 : 3.8;
    controls.update();

    // Three-point studio lighting rig
    const hemiLight = new THREE.HemisphereLight(0xeef6ff, 0x6c7a8d, 0.95);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff5e6, 2.35);
    keyLight.position.set(4.5, 6.2, 4.0);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 20;
    const shadowBound = initialMode === 'car' ? 3.5 : 1.6;
    keyLight.shadow.camera.left = -shadowBound;
    keyLight.shadow.camera.right = shadowBound;
    keyLight.shadow.camera.top = shadowBound;
    keyLight.shadow.camera.bottom = -shadowBound;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xdbeafe, 1.2);
    rimLight.position.set(-4.2, 3.0, -3.8);
    scene.add(rimLight);

    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const softbox = new THREE.RectAreaLight(0xffffff, 2.4, 5.2, 2.2);
      softbox.position.set(0.6, 4.2, 0.4);
      softbox.lookAt(0, 0.5, 0);
      scene.add(softbox);
    }

    // Studio floor + turntable + contact shadow
    const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const floorTextures = createStudioFloorTexture(maxAnisotropy);

    const farFloorGeo = new THREE.CircleGeometry(24, 48);
    farFloorGeo.rotateX(-Math.PI / 2);
    const farFloorMat = new THREE.MeshStandardMaterial({
      color: 0xcbd3de,
      roughness: 0.92,
      metalness: 0.0,
    });
    const farFloor = new THREE.Mesh(farFloorGeo, farFloorMat);
    farFloor.position.y = -0.004;
    farFloor.receiveShadow = true;
    scene.add(farFloor);

    const turntableGeo = new THREE.CircleGeometry(1.75, 64);
    turntableGeo.rotateX(-Math.PI / 2);
    const turntableMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: floorTextures.map,
      roughness: 0.78,
      metalness: 0.05,
    });
    const turntable = new THREE.Mesh(turntableGeo, turntableMat);
    turntable.receiveShadow = true;
    scene.add(turntable);

    const contactGeo = new THREE.PlaneGeometry(1, 1);
    contactGeo.rotateX(-Math.PI / 2);
    const contactMat = new THREE.MeshBasicMaterial({
      map: floorTextures.contactShadow,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    const contactShadow = new THREE.Mesh(contactGeo, contactMat);
    contactShadow.position.y = 0.008;
    scene.add(contactShadow);

    // Mount active subject (only keep active mode in scene for clean draw calls)
    let activeMode: ViewMode = initialMode;
    let wheelKey = wheelStructKeyOf(stateRef.current.wheelConfig);
    let carKey = carStructKeyOf(stateRef.current.carConfig, stateRef.current.wheelConfig);

    let singleWheel: WheelAssemblyRefs | null = null;
    let carAssembly: CarAssemblyRefs | null = null;

    function ensureActiveModel(mode: ViewMode, wCfg: WheelConfig, cCfg: CarConfig) {
      if (mode === 'wheel') {
        if (carAssembly) {
          scene.remove(carAssembly.root);
          carAssembly.dispose();
          carAssembly = null;
        }
        const nextWK = wheelStructKeyOf(wCfg);
        if (!singleWheel || nextWK !== wheelKey) {
          if (singleWheel) {
            scene.remove(singleWheel.root);
            singleWheel.dispose();
          }
          wheelKey = nextWK;
          singleWheel = buildWheelAssembly(wCfg, maxAnisotropy, 'showroom');
          scene.add(singleWheel.root);
        }
        turntable.scale.setScalar(1.0);
        scene.fog = new THREE.Fog(0xdde3ea, 4.2, 13.5);
        controls.minDistance = 0.72;
        controls.maxDistance = 3.8;
        if (!isSoftwareGl) {
          keyLight.shadow.camera.left = -1.6;
          keyLight.shadow.camera.right = 1.6;
          keyLight.shadow.camera.top = 1.6;
          keyLight.shadow.camera.bottom = -1.6;
          keyLight.shadow.camera.updateProjectionMatrix();
        }
      } else {
        if (singleWheel) {
          scene.remove(singleWheel.root);
          singleWheel.dispose();
          singleWheel = null;
        }
        const nextCK = carStructKeyOf(cCfg, wCfg);
        if (!carAssembly || nextCK !== carKey) {
          if (carAssembly) {
            scene.remove(carAssembly.root);
            carAssembly.dispose();
          }
          carKey = nextCK;
          carAssembly = buildCarAssembly(cCfg, wCfg, maxAnisotropy);
          scene.add(carAssembly.root);
        } else {
          // Live lightweight updates (paint color, shell transparency, steering angle)
          const p = CAR_PAINTS[cCfg.paint];
          carAssembly.paintMaterial.color.set(p.color);
          carAssembly.paintMaterial.metalness = p.metalness;
          carAssembly.paintMaterial.roughness = p.roughness;
          carAssembly.applyShellMode(cCfg.shellMode);
        }
        turntable.scale.setScalar(2.4);
        scene.fog = new THREE.Fog(0xdde3ea, 8.0, 24.0);
        controls.minDistance = 2.2;
        controls.maxDistance = 9.5;
        if (!isSoftwareGl) {
          keyLight.shadow.camera.left = -3.6;
          keyLight.shadow.camera.right = 3.6;
          keyLight.shadow.camera.top = 3.6;
          keyLight.shadow.camera.bottom = -3.6;
          keyLight.shadow.camera.updateProjectionMatrix();
        }
      }
    }

    ensureActiveModel(activeMode, stateRef.current.wheelConfig, stateRef.current.carConfig);

    // Kinematic animation states
    let animExploded = stateRef.current.wheelConfig.exploded;
    let animLoad = stateRef.current.wheelConfig.load;
    let animCamberDeg = stateRef.current.wheelConfig.camberDeg;
    let animSteerDeg = stateRef.current.carConfig.steerDeg;
    let spinAngle = 0;

    let cameraTransitionActive = false;
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;
    let lastTime = performance.now();

    function applyKinematics(dt: number) {
      const { viewMode: mode, wheelConfig: wCfg, carConfig: cCfg } = stateRef.current;
      const wDims = computeWheelDimensions({ ...wCfg, load: animLoad, camberDeg: animCamberDeg });
      const isRolling = wCfg.spinning && wCfg.speedKmh > 0;
      if (isRolling) {
        spinAngle += computeAngularVelocityRadPerSec(wCfg.speedKmh, wDims.loadedRadius) * dt;
      }
      const targetBlur = isRolling ? computeBlurFactor(wCfg.speedKmh) * 0.85 : 0;

      if (mode === 'wheel' && singleWheel) {
        const offsets = computeExplodedOffsets(animExploded);
        singleWheel.root.position.y = wDims.axleY;
        singleWheel.camberGroup.rotation.z = THREE.MathUtils.degToRad(animCamberDeg);
        singleWheel.tireSquashGroup.scale.set(1, wDims.scaleY, wDims.scaleZ);

        singleWheel.knuckleGroup.position.x = offsets.innerKnuckle;
        singleWheel.rotorGroup.position.x = offsets.rotor;
        singleWheel.caliperGroup.position.x = offsets.caliper;
        singleWheel.rimBarrelGroup.position.x = offsets.rimBarrel;
        singleWheel.tireSquashGroup.position.x = offsets.tire;
        singleWheel.spokesGroup.position.x = offsets.spokes;
        singleWheel.hubGroup.position.x = offsets.hubAndLugs;
        singleWheel.valveStemGroup.position.x = offsets.valveStem;

        singleWheel.tireSpinGroup.rotation.x = spinAngle;
        singleWheel.rimBarrelGroup.rotation.x = spinAngle;
        singleWheel.spokesGroup.rotation.x = spinAngle;
        singleWheel.hubGroup.rotation.x = spinAngle;
        singleWheel.valveStemGroup.rotation.x = spinAngle;
        singleWheel.rotorGroup.rotation.x = spinAngle;
        singleWheel.blurDiscMaterial.opacity = THREE.MathUtils.damp(
          singleWheel.blurDiscMaterial.opacity,
          targetBlur,
          10,
          dt
        );

        contactShadow.scale.set(
          wDims.width * 2.25 + animExploded * 0.65,
          wDims.outerRadius * 2.55 * (1 + animLoad * 0.14),
          1
        );
        contactMat.opacity = Math.max(0.28, 0.78 - animExploded * 0.25);
      } else if (mode === 'car' && carAssembly) {
        const cDims = computeCarDimensions(cCfg, wDims);
        carAssembly.applySteerDeg(animSteerDeg, wCfg, cCfg);
        carAssembly.setSpinAngle(spinAngle);
        for (const slot of carAssembly.wheelSlots) {
          slot.assembly.tireSquashGroup.scale.set(1, wDims.scaleY, wDims.scaleZ);
          slot.assembly.blurDiscMaterial.opacity = THREE.MathUtils.damp(
            slot.assembly.blurDiscMaterial.opacity,
            targetBlur,
            10,
            dt
          );
        }
        contactShadow.scale.set(
          cDims.lowerBodyWidth * 1.48 + cDims.flareOutM * 2,
          cDims.totalLength * 1.24,
          1
        );
        contactMat.opacity = cCfg.shellMode === 'chassis' ? 0.42 : 0.72;
      }
    }

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    }

    function stepAndRender() {
      if (disposed) return;
      renderDirty = false;

      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const { wheelConfig: wCfg, carConfig: cCfg, viewMode: mode } = stateRef.current;

      animExploded = THREE.MathUtils.damp(animExploded, wCfg.exploded, 7.5, dt);
      animLoad = THREE.MathUtils.damp(animLoad, wCfg.load, 9.0, dt);
      animCamberDeg = THREE.MathUtils.damp(animCamberDeg, wCfg.camberDeg, 8.5, dt);
      animSteerDeg = THREE.MathUtils.damp(animSteerDeg, cCfg.steerDeg, 9.5, dt);

      if (Math.abs(animExploded - wCfg.exploded) < 0.001) animExploded = wCfg.exploded;
      if (Math.abs(animLoad - wCfg.load) < 0.001) animLoad = wCfg.load;
      if (Math.abs(animCamberDeg - wCfg.camberDeg) < 0.01) animCamberDeg = wCfg.camberDeg;
      if (Math.abs(animSteerDeg - cCfg.steerDeg) < 0.05) animSteerDeg = cCfg.steerDeg;

      if (cameraTransitionActive) {
        const k = 1 - Math.exp(-7 * dt);
        const curOffset = camera.position.clone().sub(controls.target);
        const goalOffset = _camGoalPos.clone().sub(_camGoalTarget);

        const curSph = new THREE.Spherical().setFromVector3(curOffset);
        const goalSph = new THREE.Spherical().setFromVector3(goalOffset);

        // Shortest-arc azimuth wrap (-PI .. +PI)
        let dTheta = goalSph.theta - curSph.theta;
        while (dTheta > Math.PI) dTheta -= Math.PI * 2;
        while (dTheta < -Math.PI) dTheta += Math.PI * 2;

        curSph.radius = THREE.MathUtils.lerp(curSph.radius, goalSph.radius, k);
        curSph.phi = THREE.MathUtils.lerp(curSph.phi, goalSph.phi, k);
        curSph.theta = curSph.theta + dTheta * k;

        controls.target.lerp(_camGoalTarget, k);
        curOffset.setFromSpherical(curSph);
        camera.position.copy(controls.target).add(curOffset);

        if (
          camera.position.distanceTo(_camGoalPos) < 0.015 &&
          controls.target.distanceTo(_camGoalTarget) < 0.015
        ) {
          camera.position.copy(_camGoalPos);
          controls.target.copy(_camGoalTarget);
          cameraTransitionActive = false;
        }
      }

      controls.update();
      applyKinematics(dt);
      renderer.render(scene, camera);

      const stillAnimating =
        (wCfg.spinning && wCfg.speedKmh > 0) ||
        cameraTransitionActive ||
        (mode === 'wheel' && animExploded !== wCfg.exploded) ||
        animLoad !== wCfg.load ||
        animCamberDeg !== wCfg.camberDeg ||
        (mode === 'car' && animSteerDeg !== cCfg.steerDeg);

      const done = () => {
        renderBusy = false;
        if (disposed) return;
        if (stillAnimating || renderDirty) requestRender();
      };

      if (isSoftwareGl) afterDraw(done);
      else done();
    }

    function requestRender() {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(stepAndRender);
    }

    const onControlStart = () => {
      cameraTransitionActive = false;
    };
    const onControlChange = () => requestRender();
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('change', onControlChange);

    applyKinematics(0.016);
    if (!isSoftwareGl) renderer.compile(scene, camera);
    renderer.setSize(width, height, false);
    requestRender();

    const onResize = () => {
      if (disposed || !container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      if (!renderBusy) {
        renderer.render(scene, camera);
      } else {
        requestRender();
      }
    };
    window.addEventListener('resize', onResize);

    controllerRef.current = {
      syncState: (mode: ViewMode, wCfg: WheelConfig, cCfg: CarConfig) => {
        const modeChanged = mode !== activeMode;
        activeMode = mode;
        ensureActiveModel(mode, wCfg, cCfg);
        if (modeChanged) {
          const preset = mode === 'car' ? CAR_CAMERA_PRESETS['car-hero'] : CAMERA_PRESETS.hero;
          _camGoalPos.set(...preset.position);
          _camGoalTarget.set(...preset.target);
          cameraTransitionActive = true;
        }
        lastTime = performance.now();
        requestRender();
      },
      requestCamera: (presetId: AnyCameraPresetId) => {
        const preset = resolvePreset(presetId);
        _camGoalPos.set(...preset.position);
        _camGoalTarget.set(...preset.target);
        cameraTransitionActive = true;
        lastTime = performance.now();
        requestRender();
      },
    };

    return () => {
      disposed = true;
      controllerRef.current = null;
      window.removeEventListener('resize', onResize);
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlChange);
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      controls.dispose();
      singleWheel?.dispose();
      carAssembly?.dispose();
      floorTextures.dispose();
      farFloorGeo.dispose();
      farFloorMat.dispose();
      turntableGeo.dispose();
      turntableMat.dispose();
      contactGeo.dispose();
      contactMat.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (webglError) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#dde3ea] p-6 text-center">
        <div className="max-w-sm rounded-2xl border border-slate-300 bg-white p-6 shadow-sm">
          <p className="text-base font-semibold text-slate-900">نمایش سه‌بعدی در دسترس نیست</p>
          <p className="mt-2 text-sm text-slate-600">{webglError}</p>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      className="h-full w-full cursor-grab active:cursor-grabbing"
      aria-label={viewMode === 'car' ? 'نمای سه‌بعدی شاسی و بدنه خودرو' : 'نمای سه‌بعدی لاستیک مسابقه‌ای'}
    />
  );
}
