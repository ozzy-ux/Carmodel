import { useCallback, useEffect, useMemo, useState } from 'react';
import WheelViewport, { type AnyCameraPresetId } from './components/WheelViewport';
import ControlDock from './components/ControlDock';
import {
  BODY_STYLE_SPECS,
  DEFAULT_CAR_CONFIG,
  normalizeCarConfig,
  type CarConfig,
  type ViewMode,
} from './utils/carMath';
import {
  DEFAULT_WHEEL_CONFIG,
  computeWheelDimensions,
  normalizeWheelConfig,
  type WheelConfig,
} from './utils/wheelMath';

const WHEEL_STORAGE_KEY = 'casual-race-wheel-config-v1';
const CAR_STORAGE_KEY = 'casual-race-car-config-v1';

function loadInitialWheelConfig(): WheelConfig {
  try {
    const raw = window.localStorage.getItem(WHEEL_STORAGE_KEY);
    if (!raw) return DEFAULT_WHEEL_CONFIG;
    return normalizeWheelConfig({
      ...JSON.parse(raw),
      exploded: 0,
      speedKmh: 0,
    });
  } catch {
    return DEFAULT_WHEEL_CONFIG;
  }
}

function loadInitialCarConfig(): CarConfig {
  try {
    const raw = window.localStorage.getItem(CAR_STORAGE_KEY);
    if (!raw) return DEFAULT_CAR_CONFIG;
    return normalizeCarConfig({
      ...JSON.parse(raw),
      shellMode: 'solid',
    });
  } catch {
    return DEFAULT_CAR_CONFIG;
  }
}

export default function App() {
  const [viewMode, setViewMode] = useState<ViewMode>('car');
  const [wheelConfig, setWheelConfig] = useState<WheelConfig>(loadInitialWheelConfig);
  const [carConfig, setCarConfig] = useState<CarConfig>(loadInitialCarConfig);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [cameraRequest, setCameraRequest] = useState<{ id: AnyCameraPresetId; seq: number }>({
    id: 'car-hero',
    seq: 0,
  });

  const dims = useMemo(() => computeWheelDimensions(wheelConfig), [wheelConfig]);

  useEffect(() => {
    try {
      window.localStorage.setItem(WHEEL_STORAGE_KEY, JSON.stringify(wheelConfig));
    } catch {
      // Ignore storage quota errors
    }
  }, [wheelConfig]);

  useEffect(() => {
    try {
      window.localStorage.setItem(CAR_STORAGE_KEY, JSON.stringify(carConfig));
    } catch {
      // Ignore storage quota errors
    }
  }, [carConfig]);

  const handleWheelChange = useCallback((patch: Partial<WheelConfig>) => {
    setWheelConfig((prev) => normalizeWheelConfig({ ...prev, ...patch }));
  }, []);

  const handleCarChange = useCallback((patch: Partial<CarConfig>) => {
    setCarConfig((prev) => normalizeCarConfig({ ...prev, ...patch }));
  }, []);

  const handleSelectCamera = useCallback((id: AnyCameraPresetId) => {
    setCameraRequest((prev) => ({ id, seq: prev.seq + 1 }));
  }, []);

  const handleReset = useCallback(() => {
    setWheelConfig(DEFAULT_WHEEL_CONFIG);
    setCarConfig(DEFAULT_CAR_CONFIG);
    setCameraRequest((prev) => ({
      id: viewMode === 'car' ? 'car-hero' : 'hero',
      seq: prev.seq + 1,
    }));
  }, [viewMode]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.key === 'h' || e.key === 'H' || e.key === 'ا') {
        setDockCollapsed((prev) => !prev);
      } else if (e.code === 'Space') {
        e.preventDefault();
        setWheelConfig((prev) => {
          const nextSpinning = !prev.spinning;
          return {
            ...prev,
            spinning: nextSpinning,
            speedKmh: nextSpinning && prev.speedKmh === 0 ? 85 : prev.speedKmh,
          };
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <main
      className="relative h-screen w-screen overflow-hidden bg-[#dde3ea]"
      data-mode={viewMode}
      data-body={carConfig.bodyStyle}
      data-shell={carConfig.shellMode}
      data-state={wheelConfig.spinning && wheelConfig.speedKmh > 0 ? 'spinning' : 'idle'}
    >
      <WheelViewport
        viewMode={viewMode}
        wheelConfig={wheelConfig}
        carConfig={carConfig}
        cameraRequest={cameraRequest}
      />

      {/* Minimal Top-Right Header */}
      <header className="pointer-events-none fixed right-5 top-5 z-10 flex flex-col gap-0.5 text-right sm:right-7 sm:top-6">
        <h1 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
          کارگاه ماشین مسابقه
        </h1>
        <p className="flex items-center gap-2 text-xs text-slate-600">
          <span>{viewMode === 'car' ? BODY_STYLE_SPECS[carConfig.bodyStyle].label : 'نمای تک‌چرخ'}</span>
          <span aria-hidden="true">·</span>
          <span dir="ltr" className="font-mono tabular-nums text-slate-800">
            {dims.specLabel}
          </span>
        </p>
      </header>

      {/* Clean Top-Left Mode Switcher: Car (Step 2) <-> Single Wheel (Step 1) */}
      <nav
        aria-label="حالت نمایش"
        className="fixed left-5 top-5 z-20 flex items-center gap-1 rounded-xl border border-slate-900/10 bg-[#f8fafc]/95 p-1 shadow-sm sm:left-7 sm:top-6"
      >
        <button
          type="button"
          onClick={() => setViewMode('car')}
          aria-pressed={viewMode === 'car'}
          className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-orange-600 ${
            viewMode === 'car'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          خودرو
        </button>
        <button
          type="button"
          onClick={() => setViewMode('wheel')}
          aria-pressed={viewMode === 'wheel'}
          className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-orange-600 ${
            viewMode === 'wheel'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          تک‌چرخ
        </button>
      </nav>

      <ControlDock
        viewMode={viewMode}
        wheelConfig={wheelConfig}
        carConfig={carConfig}
        collapsed={dockCollapsed}
        onToggleCollapse={() => setDockCollapsed((prev) => !prev)}
        onChangeWheel={handleWheelChange}
        onChangeCar={handleCarChange}
        onSelectCamera={handleSelectCamera}
        onReset={handleReset}
      />
    </main>
  );
}
