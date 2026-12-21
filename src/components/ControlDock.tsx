import { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Pause, Play, RotateCcw } from 'lucide-react';
import {
  BODY_STYLE_SPECS,
  CAR_CAMERA_PRESETS,
  CAR_PAINTS,
  type BodyStyle,
  type CarCameraPresetId,
  type CarConfig,
  type CarPaintId,
  type ShellMode,
  type ViewMode,
} from '../utils/carMath';
import {
  CALIPER_SPECS,
  CAMERA_PRESETS,
  COMPOUND_HEX,
  COMPOUND_LABELS,
  RIM_FINISH_SPECS,
  WHEEL_PRESETS,
  type CaliperColor,
  type CameraPresetId,
  type CompoundColor,
  type RimFinish,
  type RimStyle,
  type TreadPattern,
  type WheelConfig,
} from '../utils/wheelMath';
import type { AnyCameraPresetId } from './WheelViewport';

type DockTab = 'chassis' | 'tire' | 'rim' | 'test' | 'camera';

interface ControlDockProps {
  viewMode: ViewMode;
  wheelConfig: WheelConfig;
  carConfig: CarConfig;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onChangeWheel: (patch: Partial<WheelConfig>) => void;
  onChangeCar: (patch: Partial<CarConfig>) => void;
  onSelectCamera: (id: AnyCameraPresetId) => void;
  onReset: () => void;
}

const TREAD_OPTIONS: Array<{ id: TreadPattern; label: string }> = [
  { id: 'semi-slick', label: 'نیمه‌اسلیک' },
  { id: 'slick', label: 'اسلیک پیست' },
  { id: 'rain', label: 'بارانی' },
  { id: 'rally', label: 'رالی' },
];

const RIM_OPTIONS: Array<{ id: RimStyle; label: string }> = [
  { id: 'split-6', label: '۶ پره دوشاخ' },
  { id: '5-spoke', label: '۵ پره' },
  { id: 'turbo', label: 'توربو' },
  { id: 'aero-disc', label: 'دیسکی' },
];

const SHELL_MODES: Array<{ id: ShellMode; label: string }> = [
  { id: 'solid', label: 'بدنه کامل' },
  { id: 'ghost', label: 'شفاف (دیدن شاسی)' },
  { id: 'chassis', label: 'فقط شاسی' },
];

export default function ControlDock({
  viewMode,
  wheelConfig,
  carConfig,
  collapsed,
  onToggleCollapse,
  onChangeWheel,
  onChangeCar,
  onSelectCamera,
  onReset,
}: ControlDockProps) {
  const [activeTab, setActiveTab] = useState<DockTab>(viewMode === 'car' ? 'chassis' : 'tire');

  useEffect(() => {
    if (viewMode === 'car' && activeTab === 'test') {
      setActiveTab('chassis');
    } else if (viewMode === 'wheel' && activeTab === 'chassis') {
      setActiveTab('tire');
    }
  }, [viewMode, activeTab]);

  const tabs: Array<{ id: DockTab; label: string }> =
    viewMode === 'car'
      ? [
          { id: 'chassis', label: 'بدنه و شاسی' },
          { id: 'tire', label: 'لاستیک' },
          { id: 'rim', label: 'رینگ' },
          { id: 'camera', label: 'دوربین' },
        ]
      : [
          { id: 'tire', label: 'لاستیک' },
          { id: 'rim', label: 'رینگ' },
          { id: 'test', label: 'تست و ترمز' },
          { id: 'camera', label: 'دوربین' },
        ];

  return (
    <div
      className={`pointer-events-none fixed bottom-4 left-1/2 z-20 flex w-[min(940px,95vw)] -translate-x-1/2 flex-col items-center transition-transform duration-200 ease-out ${
        collapsed ? 'translate-y-[calc(100%-36px)]' : 'translate-y-0'
      }`}
    >
      <button
        type="button"
        onClick={onToggleCollapse}
        aria-expanded={!collapsed}
        aria-label={collapsed ? 'نمایش تنظیمات' : 'مخفی کردن تنظیمات'}
        className="pointer-events-auto mb-0 flex items-center gap-1.5 rounded-t-xl border border-b-0 border-slate-900/10 bg-[#f8fafc]/95 px-4 py-1.5 text-xs font-medium text-slate-700 shadow-sm transition-colors hover:bg-white hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-orange-600"
      >
        {collapsed ? (
          <>
            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            <span>نمایش تنظیمات</span>
          </>
        ) : (
          <>
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            <span>مخفی کردن</span>
          </>
        )}
      </button>

      <section
        aria-label="تنظیمات خودرو و لاستیک"
        className="pointer-events-auto w-full rounded-2xl border border-slate-900/10 bg-[#f8fafc]/95 px-4 py-2.5 shadow-[0_14px_40px_rgba(15,23,42,0.12)] sm:px-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-900/8 pb-2 sm:flex-nowrap sm:gap-3">
          <div
            role="tablist"
            aria-label="بخش‌های تنظیمات"
            className="no-scrollbar flex max-w-full items-center gap-0.5 overflow-x-auto rounded-lg bg-slate-900/6 p-0.5 sm:gap-1"
          >
            {tabs.map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveTab(tab.id)}
                  className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1.5 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-orange-600 sm:px-3 sm:text-xs ${
                    selected
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() =>
                onChangeWheel({
                  spinning: !wheelConfig.spinning,
                  speedKmh:
                    !wheelConfig.spinning && wheelConfig.speedKmh === 0
                      ? 85
                      : wheelConfig.speedKmh === 0
                      ? 85
                      : wheelConfig.speedKmh,
                })
              }
              aria-label={
                wheelConfig.spinning && wheelConfig.speedKmh > 0 ? 'توقف چرخش' : 'شروع چرخش'
              }
              className="flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-orange-600 px-2.5 py-1.5 text-[11px] font-medium text-white transition-colors hover:bg-orange-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600 sm:px-3 sm:text-xs"
            >
              {wheelConfig.spinning && wheelConfig.speedKmh > 0 ? (
                <>
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  <span dir="ltr" className="font-mono tabular-nums">
                    {wheelConfig.speedKmh} km/h
                  </span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>تست چرخش</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onReset}
              aria-label="بازنشانی تنظیمات"
              title="بازنشانی"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-900/10 bg-white text-slate-600 transition-colors hover:border-slate-900/20 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-orange-600"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="max-h-[160px] overflow-y-auto pt-2.5 sm:max-h-none sm:overflow-visible sm:pt-3">
          {activeTab === 'chassis' && (
            <div className="grid grid-cols-1 gap-x-5 gap-y-2.5 sm:grid-cols-2 lg:grid-cols-5">
              {/* Body style */}
              <div className="sm:col-span-2 lg:col-span-2">
                <span className="mb-1.5 block text-[11px] font-medium text-slate-500">
                  استایل بدنه
                </span>
                <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
                  {(Object.keys(BODY_STYLE_SPECS) as BodyStyle[]).map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onChangeCar({ bodyStyle: id })}
                      aria-pressed={carConfig.bodyStyle === id}
                      className={`whitespace-nowrap shrink-0 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-orange-600 ${
                        carConfig.bodyStyle === id
                          ? 'border-orange-600 bg-orange-50 text-orange-700'
                          : 'border-slate-900/10 bg-white text-slate-700 hover:border-slate-900/25'
                      }`}
                    >
                      {BODY_STYLE_SPECS[id].label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Shell inspection mode */}
              <div className="sm:col-span-2 lg:col-span-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-col">
                    <span className="mb-1.5 block text-[11px] font-medium text-slate-500">
                      نمایش بدنه / شاسی
                    </span>
                    <div className="flex items-center gap-1.5">
                      {SHELL_MODES.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => onChangeCar({ shellMode: m.id })}
                          aria-pressed={carConfig.shellMode === m.id}
                          className={`whitespace-nowrap shrink-0 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-orange-600 ${
                            carConfig.shellMode === m.id
                              ? 'border-orange-600 bg-orange-50 text-orange-700'
                              : 'border-slate-900/10 bg-white text-slate-700 hover:border-slate-900/25'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="mb-1.5 block text-[11px] font-medium text-slate-500">
                      رنگ ({CAR_PAINTS[carConfig.paint].label})
                    </span>
                    <div className="flex items-center gap-1.5">
                      {(Object.keys(CAR_PAINTS) as CarPaintId[]).map((pid) => {
                        const spec = CAR_PAINTS[pid];
                        const active = carConfig.paint === pid;
                        return (
                          <button
                            key={pid}
                            type="button"
                            onClick={() => onChangeCar({ paint: pid })}
                            aria-label={`رنگ بدنه ${spec.label}`}
                            aria-pressed={active}
                            className={`h-6 w-6 rounded-full border-2 transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-orange-600 ${
                              active ? 'border-orange-600 scale-110' : 'border-slate-900/20'
                            }`}
                            style={{ backgroundColor: spec.color }}
                          />
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* Stance Sliders */}
              <label className="block">
                <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-600">
                  <span>فاصله محوری</span>
                  <span dir="ltr" className="font-mono tabular-nums text-slate-900">
                    {carConfig.wheelbaseM.toFixed(2)} m
                  </span>
                </div>
                <input
                  type="range"
                  min={2.15}
                  max={2.95}
                  step={0.05}
                  value={carConfig.wheelbaseM}
                  onChange={(e) => onChangeCar({ wheelbaseM: Number(e.target.value) })}
                  className="studio-slider w-full"
                />
              </label>

              <label className="block">
                <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-600">
                  <span>عرض محور</span>
                  <span dir="ltr" className="font-mono tabular-nums text-slate-900">
                    {carConfig.trackWidthM.toFixed(2)} m
                  </span>
                </div>
                <input
                  type="range"
                  min={1.48}
                  max={1.94}
                  step={0.02}
                  value={carConfig.trackWidthM}
                  onChange={(e) => onChangeCar({ trackWidthM: Number(e.target.value) })}
                  className="studio-slider w-full"
                />
              </label>

              <label className="block">
                <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-600">
                  <span>ارتفاع کف</span>
                  <span dir="ltr" className="font-mono tabular-nums text-slate-900">
                    {Math.round(carConfig.rideHeightM * 100)} cm
                  </span>
                </div>
                <input
                  type="range"
                  min={0.08}
                  max={0.26}
                  step={0.01}
                  value={carConfig.rideHeightM}
                  onChange={(e) => onChangeCar({ rideHeightM: Number(e.target.value) })}
                  className="studio-slider w-full"
                />
              </label>

              <label className="block">
                <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-600">
                  <span>پف گلگیر</span>
                  <span className="font-mono tabular-nums text-slate-900">
                    {Math.round(carConfig.fenderFlare * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={carConfig.fenderFlare}
                  onChange={(e) => onChangeCar({ fenderFlare: Number(e.target.value) })}
                  className="studio-slider w-full"
                />
              </label>

              <label className="block">
                <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-600">
                  <span>فرمان چرخ جلو</span>
                  <span dir="ltr" className="font-mono tabular-nums text-slate-900">
                    {carConfig.steerDeg > 0 ? `+${carConfig.steerDeg}` : carConfig.steerDeg}°
                  </span>
                </div>
                <input
                  type="range"
                  min={-30}
                  max={30}
                  step={1}
                  value={carConfig.steerDeg}
                  onChange={(e) => onChangeCar({ steerDeg: Number(e.target.value) })}
                  className="studio-slider w-full"
                />
              </label>
            </div>
          )}

          {activeTab === 'tire' && (
            <div className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="sm:col-span-2 lg:col-span-2">
                <span className="mb-1.5 block text-[11px] font-medium text-slate-500">
                  طرح آج (پروسجرال روی Canvas)
                </span>
                <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
                  {TREAD_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeWheel({ tread: opt.id })}
                      aria-pressed={wheelConfig.tread === opt.id}
                      className={`whitespace-nowrap shrink-0 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-orange-600 ${
                        wheelConfig.tread === opt.id
                          ? 'border-orange-600 bg-orange-50 text-orange-700'
                          : 'border-slate-900/10 bg-white text-slate-700 hover:border-slate-900/25'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-2 lg:col-span-2">
                <span className="mb-1.5 block text-[11px] font-medium text-slate-500">
                  خط رنگی دیواره ({COMPOUND_LABELS[wheelConfig.compound]})
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {(Object.keys(COMPOUND_HEX) as CompoundColor[]).map((key) => {
                    const hex = COMPOUND_HEX[key];
                    const active = wheelConfig.compound === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => onChangeWheel({ compound: key })}
                        aria-label={`خط ${COMPOUND_LABELS[key]}`}
                        aria-pressed={active}
                        className={`flex h-7 w-7 items-center justify-center rounded-full border-2 transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600 ${
                          active ? 'border-orange-600 scale-105' : 'border-slate-900/15'
                        }`}
                        style={{ backgroundColor: hex ?? '#e2e8f0' }}
                      >
                        {!hex && <span className="text-[10px] font-bold text-slate-500">×</span>}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="block">
                <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-600">
                  <span>پهنای لاستیک</span>
                  <span dir="ltr" className="font-mono tabular-nums text-slate-900">
                    {wheelConfig.widthMm} mm
                  </span>
                </div>
                <input
                  type="range"
                  min={225}
                  max={355}
                  step={5}
                  value={wheelConfig.widthMm}
                  onChange={(e) => onChangeWheel({ widthMm: Number(e.target.value) })}
                  className="studio-slider w-full"
                />
              </label>

              <label className="block">
                <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-600">
                  <span>ارتفاع دیواره</span>
                  <span className="font-mono tabular-nums text-slate-900">
                    {wheelConfig.aspectRatio}%
                  </span>
                </div>
                <input
                  type="range"
                  min={30}
                  max={60}
                  step={5}
                  value={wheelConfig.aspectRatio}
                  onChange={(e) => onChangeWheel({ aspectRatio: Number(e.target.value) })}
                  className="studio-slider w-full"
                />
              </label>

              <label className="block">
                <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-600">
                  <span>ساییدگی و گرما</span>
                  <span className="font-mono tabular-nums text-slate-900">
                    {Math.round(wheelConfig.wear * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={wheelConfig.wear}
                  onChange={(e) => onChangeWheel({ wear: Number(e.target.value) })}
                  className="studio-slider w-full"
                />
              </label>

              <label className="block">
                <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-600">
                  <span>خاک و غبار</span>
                  <span className="font-mono tabular-nums text-slate-900">
                    {Math.round(wheelConfig.dirt * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={wheelConfig.dirt}
                  onChange={(e) => onChangeWheel({ dirt: Number(e.target.value) })}
                  className="studio-slider w-full"
                />
              </label>
            </div>
          )}

          {activeTab === 'rim' && (
            <div className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="sm:col-span-2 lg:col-span-2">
                <span className="mb-1.5 block text-[11px] font-medium text-slate-500">مدل رینگ</span>
                <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
                  {RIM_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeWheel({ rimStyle: opt.id })}
                      aria-pressed={wheelConfig.rimStyle === opt.id}
                      className={`whitespace-nowrap shrink-0 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-orange-600 ${
                        wheelConfig.rimStyle === opt.id
                          ? 'border-orange-600 bg-orange-50 text-orange-700'
                          : 'border-slate-900/10 bg-white text-slate-700 hover:border-slate-900/25'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-2 lg:col-span-2">
                <span className="mb-1.5 block text-[11px] font-medium text-slate-500">
                  رنگ و پرداخت ({RIM_FINISH_SPECS[wheelConfig.rimFinish].label})
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {(Object.keys(RIM_FINISH_SPECS) as RimFinish[]).map((key) => {
                    const spec = RIM_FINISH_SPECS[key];
                    const active = wheelConfig.rimFinish === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => onChangeWheel({ rimFinish: key })}
                        aria-label={`رنگ رینگ ${spec.label}`}
                        aria-pressed={active}
                        className={`h-7 w-7 rounded-full border-2 transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600 ${
                          active ? 'border-orange-600 scale-105' : 'border-slate-900/15'
                        }`}
                        style={{ backgroundColor: spec.color }}
                      />
                    );
                  })}
                </div>
              </div>

              <label className="block">
                <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-600">
                  <span>سایز رینگ</span>
                  <span dir="ltr" className="font-mono tabular-nums text-slate-900">
                    R{wheelConfig.rimInches}
                  </span>
                </div>
                <input
                  type="range"
                  min={16}
                  max={21}
                  step={1}
                  value={wheelConfig.rimInches}
                  onChange={(e) => onChangeWheel({ rimInches: Number(e.target.value) })}
                  className="studio-slider w-full"
                />
              </label>

              <label className="block">
                <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-600">
                  <span>زاویه کمبر</span>
                  <span dir="ltr" className="font-mono tabular-nums text-slate-900">
                    {wheelConfig.camberDeg > 0 ? `+${wheelConfig.camberDeg}` : wheelConfig.camberDeg}°
                  </span>
                </div>
                <input
                  type="range"
                  min={-8}
                  max={4}
                  step={0.5}
                  value={wheelConfig.camberDeg}
                  onChange={(e) => onChangeWheel({ camberDeg: Number(e.target.value) })}
                  className="studio-slider w-full"
                />
              </label>

              <div className="sm:col-span-2 lg:col-span-2">
                <span className="mb-1.5 block text-[11px] font-medium text-slate-500">
                  رنگ کالیپر ترمز ({CALIPER_SPECS[wheelConfig.caliperColor].label})
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {(Object.keys(CALIPER_SPECS) as CaliperColor[]).map((key) => {
                    const spec = CALIPER_SPECS[key];
                    const active = wheelConfig.caliperColor === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => onChangeWheel({ caliperColor: key })}
                        aria-label={`کالیپر ${spec.label}`}
                        aria-pressed={active}
                        className={`h-7 w-7 rounded-full border-2 transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600 ${
                          active ? 'border-orange-600 scale-105' : 'border-slate-900/15'
                        }`}
                        style={{ backgroundColor: spec.color }}
                      />
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'test' && viewMode === 'wheel' && (
            <div className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="sm:col-span-2 lg:col-span-2">
                <span className="mb-1.5 block text-[11px] font-medium text-slate-500">
                  ستاپ‌های آماده
                </span>
                <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
                  {WHEEL_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onChangeWheel(p.config)}
                      className="whitespace-nowrap shrink-0 rounded-lg border border-slate-900/10 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-orange-600 hover:bg-orange-50 hover:text-orange-700 focus-visible:outline-2 focus-visible:outline-orange-600"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="block">
                <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-600">
                  <span>سرعت چرخش و تاری</span>
                  <span dir="ltr" className="font-mono tabular-nums text-slate-900">
                    {wheelConfig.speedKmh} km/h
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={280}
                  step={5}
                  value={wheelConfig.speedKmh}
                  onChange={(e) => {
                    const speedKmh = Number(e.target.value);
                    onChangeWheel({ speedKmh, spinning: speedKmh > 0 ? true : wheelConfig.spinning });
                  }}
                  className="studio-slider w-full"
                />
              </label>

              <label className="block">
                <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-600">
                  <span>فشار و له شدن لاستیک</span>
                  <span className="font-mono tabular-nums text-slate-900">
                    {Math.round(wheelConfig.load * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={wheelConfig.load}
                  onChange={(e) => onChangeWheel({ load: Number(e.target.value) })}
                  className="studio-slider w-full"
                />
              </label>

              <label className="sm:col-span-2 lg:col-span-4 block">
                <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-600">
                  <span>نمای انفجاری قطعات (جداسازی لایه‌ها)</span>
                  <span className="font-mono tabular-nums text-slate-900">
                    {Math.round(wheelConfig.exploded * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={wheelConfig.exploded}
                  onChange={(e) => onChangeWheel({ exploded: Number(e.target.value) })}
                  className="studio-slider w-full"
                />
              </label>
            </div>
          )}

          {activeTab === 'camera' && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="no-scrollbar flex flex-wrap items-center gap-2">
                {viewMode === 'car'
                  ? (Object.keys(CAR_CAMERA_PRESETS) as CarCameraPresetId[]).map((id) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onSelectCamera(id)}
                        className="whitespace-nowrap rounded-lg border border-slate-900/10 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-orange-600 hover:bg-orange-50 hover:text-orange-700 focus-visible:outline-2 focus-visible:outline-orange-600"
                      >
                        {CAR_CAMERA_PRESETS[id].label}
                      </button>
                    ))
                  : (Object.keys(CAMERA_PRESETS) as CameraPresetId[]).map((id) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          if (id === 'exploded' && wheelConfig.exploded < 0.4) {
                            onChangeWheel({ exploded: 0.92 });
                          } else if (id !== 'exploded' && wheelConfig.exploded > 0.25) {
                            onChangeWheel({ exploded: 0 });
                          }
                          onSelectCamera(id);
                        }}
                        className="whitespace-nowrap rounded-lg border border-slate-900/10 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-orange-600 hover:bg-orange-50 hover:text-orange-700 focus-visible:outline-2 focus-visible:outline-orange-600"
                      >
                        {CAMERA_PRESETS[id].label}
                      </button>
                    ))}
              </div>
              <p className="text-[11px] text-slate-500">
                با ماوس بچرخانید و زوم کنید · کلید H برای بستن تنظیمات
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
