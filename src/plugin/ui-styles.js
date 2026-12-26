import { ONEST_FONT_CSS } from './fonts.js';

// Visual language is taken from the "Соберёмся" app (clean-blue theme):
// #f7f8fa canvas, white 24px cards, #2563eb accent, pill controls, Onest font,
// soft cool shadows. Dissonance keeps the same system with its own "D" mark.
export const SHADOW_CSS = `${ONEST_FONT_CSS}
:host {
  all: initial;
  position: fixed;
  inset: 0;
  z-index: 2147483000;
  pointer-events: none;
  --u-bg: #f7f8fa;
  --u-surface: #ffffff;
  --u-surface-2: #f1f3f6;
  --u-ink: #101114;
  --u-muted: #667085;
  --u-border: #e4e7ec;
  --u-accent: #2563eb;
  --u-accent-hover: #1d4ed8;
  --u-accent-ink: #ffffff;
  --u-accent-soft: #eaf1ff;
  --u-accent-soft-ink: #1d4ed8;
  --u-accent-gradient: linear-gradient(135deg, #2563eb, #60a5fa);
  --u-hero-bg: linear-gradient(135deg, #edf4ff 0%, #ffffff 55%, #f0f7ff 100%);
  --u-success-bg: #ecfdf3;
  --u-success-ink: #067647;
  --u-danger: #b42318;
  --u-danger-bg: #fef3f2;
  --u-warning-bg: #fff6e5;
  --u-warning-ink: #9a5b00;
  --u-radius-card: 24px;
  --u-radius-control: 16px;
  --u-shadow-card: 0 18px 46px rgba(16, 17, 20, 0.10);
  --u-shadow-soft: 0 4px 16px rgba(16, 17, 20, 0.05);
  --u-shadow-panel: 0 28px 70px rgba(16, 17, 20, 0.26), 0 4px 16px rgba(16, 17, 20, 0.08);
  font-family: "Onest", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
  color: var(--u-ink);
  color-scheme: light;
  line-height: 1.4;
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
}
*, *::before, *::after { box-sizing: border-box; }
button, input { font-family: inherit; }
button { -webkit-tap-highlight-color: transparent; }
button:focus-visible, input:focus-visible, [tabindex]:focus-visible {
  outline: 3px solid var(--u-accent);
  outline-offset: 2px;
}
svg { display: block; flex: none; }
::selection { background: var(--u-accent); color: var(--u-accent-ink); }

/* ---------- Dissonance trigger mark ---------- */

.trigger {
  position: fixed;
  left: 0;
  top: 50%;
  transform: translateY(-50%);
  width: 44px;
  height: 54px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 1px;
  padding: 0 0 1px 0;
  border: 1px solid var(--u-border);
  border-left: 0;
  border-radius: 0 16px 16px 0;
  background: var(--u-surface);
  color: var(--u-ink);
  font-family: "Onest", ui-sans-serif, system-ui, sans-serif;
  box-shadow: 0 10px 26px rgba(16, 17, 20, 0.18);
  cursor: pointer;
  pointer-events: auto;
  transition: transform 0.18s ease, color 0.18s ease, box-shadow 0.18s ease, width 0.18s ease;
}
.trigger-letter {
  font-size: 23px;
  font-weight: 800;
  letter-spacing: -0.05em;
  line-height: 1;
  display: inline-block;
  transform: translateX(-1px);
}
.trigger-dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: var(--u-accent);
  align-self: flex-end;
  margin-bottom: 16px;
  margin-left: 1px;
  flex: none;
}
.trigger:hover {
  transform: translate(3px, -50%);
  width: 48px;
  color: var(--u-accent);
  box-shadow: var(--u-shadow-card);
}
.trigger:active { transform: translate(1px, -50%) scale(0.97); }

/* ---------- Panel card ---------- */

.drawer {
  position: fixed;
  top: 10px;
  right: 10px;
  bottom: 10px;
  width: 408px;
  max-width: calc(100vw - 20px);
  display: flex;
  flex-direction: column;
  background: var(--u-bg);
  border: 1px solid var(--u-border);
  border-radius: 28px;
  box-shadow: var(--u-shadow-panel);
  color: var(--u-ink);
  pointer-events: none;
  visibility: hidden;
  overflow: hidden;
  transform: translateX(calc(100% + 28px));
  transition: transform 0.3s cubic-bezier(0.2, 0.8, 0.2, 1), visibility 0.3s;
}
.drawer::before {
  content: "";
  position: absolute;
  right: -70px;
  top: -90px;
  width: 240px;
  height: 240px;
  border-radius: 999px;
  background: var(--u-accent-gradient);
  opacity: 0.13;
  filter: blur(46px);
  pointer-events: none;
}
.drawer.is-open {
  transform: translateX(0);
  visibility: visible;
  pointer-events: auto;
}

.head {
  position: relative;
  z-index: 2;
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 15px 18px;
  background: rgba(247, 248, 250, 0.88);
  border-bottom: 1px solid rgba(228, 231, 236, 0.8);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
}
.brand { display: flex; align-items: center; gap: 10px; min-width: 0; }
.brand-mark {
  width: 38px;
  height: 38px;
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 12px;
  background: var(--u-ink);
  color: #ffffff;
  font-family: "Onest", ui-sans-serif, system-ui, sans-serif;
  font-size: 21px;
  font-weight: 800;
  letter-spacing: -0.05em;
  line-height: 1;
  box-shadow: 0 6px 14px rgba(16, 17, 20, 0.18);
}
.brand-text { min-width: 0; }
.brand-title {
  display: flex;
  align-items: baseline;
  font-family: "Onest", ui-sans-serif, system-ui, sans-serif;
  font-size: 19px;
  font-weight: 800;
  letter-spacing: -0.04em;
  line-height: 1.05;
  color: var(--u-ink);
  white-space: nowrap;
}
.brand-dot { color: var(--u-accent); }
.brand-sub {
  margin-top: 3px;
  font-size: 11.5px;
  font-weight: 500;
  color: var(--u-muted);
  letter-spacing: 0.005em;
  white-space: nowrap;
}
.icon-btn {
  width: 40px;
  height: 40px;
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--u-border);
  border-radius: 999px;
  background: var(--u-surface);
  color: var(--u-ink);
  cursor: pointer;
  transition: background-color 0.16s ease, border-color 0.16s ease, transform 0.16s ease;
}
.icon-btn:hover { background: var(--u-surface-2); border-color: var(--u-ink); }
.icon-btn:active { transform: scale(0.96); }

/* ---------- Tabs (segmented pill) ---------- */

.tabs {
  position: relative;
  z-index: 1;
  flex: none;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 3px;
  margin: 14px 18px 0;
  padding: 4px;
  border-radius: 999px;
  background: var(--u-surface-2);
  border: 1px solid #e9edf2;
}
.tab {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 38px;
  padding: 6px 4px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--u-muted);
  font-size: 13px;
  font-weight: 650;
  cursor: pointer;
  transition: background-color 0.16s ease, color 0.16s ease, box-shadow 0.16s ease;
  white-space: nowrap;
}
.tab:hover { color: var(--u-ink); }
.tab.is-active {
  background: var(--u-surface);
  color: var(--u-ink);
  box-shadow: var(--u-shadow-soft);
}
.tab.is-active svg { color: var(--u-accent); }

/* ---------- Content and sections ---------- */

.content {
  position: relative;
  z-index: 1;
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 16px 18px 22px;
  scrollbar-width: thin;
  scrollbar-color: #d0d5dd transparent;
}
.content::-webkit-scrollbar { width: 8px; }
.content::-webkit-scrollbar-thumb {
  background: #d0d5dd;
  border-radius: 999px;
  border: 2px solid transparent;
  background-clip: padding-box;
}

.section { margin-bottom: 20px; }
.section:last-child { margin-bottom: 4px; }
.section-title {
  margin: 0 0 10px 2px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--u-muted);
}
.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin: 0 2px 10px;
}
.section-head .section-title { margin: 0; }
.hint { margin: 0 2px; font-size: 12.5px; line-height: 1.5; color: var(--u-muted); }
.hint + .hint { margin-top: 6px; }
.kbd {
  display: inline-block;
  padding: 2px 7px;
  border-radius: 999px;
  border: 1px solid var(--u-border);
  background: var(--u-surface);
  color: var(--u-ink);
  font-family: "Onest", ui-sans-serif, system-ui, sans-serif;
  font-size: 11px;
  font-weight: 700;
  line-height: 1.25;
  box-shadow: var(--u-shadow-soft);
}

/* ---------- Notices (Соберёмся banners) ---------- */

.notice {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin-bottom: 14px;
  padding: 11px 13px;
  border-radius: 14px;
  background: var(--u-accent-soft);
  color: var(--u-accent-soft-ink);
  font-size: 13px;
  font-weight: 600;
  line-height: 1.4;
  overflow-wrap: anywhere;
}
.notice svg { margin-top: 1px; }
.notice.error { background: var(--u-danger-bg); color: var(--u-danger); }
.notice.success { background: var(--u-success-bg); color: var(--u-success-ink); }

/* ---------- Theme presets ---------- */

.presets { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.preset {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  padding: 9px 9px 8px;
  border: 1px solid var(--u-border);
  border-radius: 20px;
  background: var(--u-surface);
  color: var(--u-ink);
  text-align: left;
  cursor: pointer;
  box-shadow: var(--u-shadow-soft);
  transition: transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease;
}
.preset:hover {
  transform: translateY(-2px);
  box-shadow: var(--u-shadow-card);
  border-color: #bfdbfe;
}
.preset.is-active {
  border-color: var(--u-accent);
  box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.12), var(--u-shadow-soft);
}
.preset-preview {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 72px;
  border-radius: 14px;
  overflow: hidden;
  border: 1px solid rgba(16, 17, 20, 0.06);
}
.preset-mini {
  width: 76%;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 7px 8px 8px;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.09);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.16);
}
.preset-mini-head { display: flex; align-items: center; justify-content: space-between; gap: 4px; }
.preset-mini-title {
  font-family: "Onest", ui-sans-serif, system-ui, sans-serif;
  font-size: 7px;
  font-weight: 800;
  letter-spacing: -0.03em;
  line-height: 1;
}
.preset-mini-dot { width: 5px; height: 5px; border-radius: 999px; flex: none; }
.preset-mini-bar { display: block; height: 4px; width: 82%; border-radius: 999px; }
.preset-mini-bar.short { width: 54%; opacity: 0.55; }
.preset-mini-pill { display: block; width: 36%; height: 8px; margin-top: 2px; border-radius: 999px; }
.preset-name {
  padding: 0 3px 2px;
  font-size: 13.5px;
  font-weight: 700;
  letter-spacing: -0.015em;
  color: var(--u-ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.preset-check {
  position: absolute;
  top: 15px;
  right: 15px;
  width: 20px;
  height: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  border: 2px solid #ffffff;
  background: var(--u-accent);
  color: #ffffff;
  box-shadow: 0 2px 6px rgba(16, 17, 20, 0.2);
}
.preset-check[hidden] { display: none; }

/* ---------- Custom theme controls ---------- */

.panel-card {
  padding: 12px;
  border: 1px solid var(--u-border);
  border-radius: var(--u-radius-card);
  background: var(--u-surface);
  box-shadow: var(--u-shadow-soft);
}
.color-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 8px 8px 12px;
  margin-bottom: 8px;
  border: 1px solid #eef0f3;
  border-radius: var(--u-radius-control);
  background: var(--u-bg);
  transition: border-color 0.16s ease, background-color 0.16s ease, box-shadow 0.16s ease;
}
.color-row:last-child { margin-bottom: 0; }
.color-row:focus-within {
  border-color: var(--u-accent);
  background: var(--u-surface);
  box-shadow: 0 0 0 4px rgba(37, 99, 235, 0.12);
}
.color-name { flex: 1 1 auto; min-width: 0; font-size: 13.5px; font-weight: 600; color: var(--u-ink); }
.color-picker {
  position: relative;
  width: 34px;
  height: 34px;
  flex: none;
  border-radius: 10px;
  overflow: hidden;
  border: 1px solid rgba(16, 17, 20, 0.14);
  box-shadow: inset 0 0 0 2px #ffffff;
  background: transparent;
}
.color-picker input[type="color"] {
  position: absolute;
  inset: -6px;
  width: 46px;
  height: 46px;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
}
.color-picker input[type="color"]::-webkit-color-swatch-wrapper { padding: 0; }
.color-picker input[type="color"]::-webkit-color-swatch { border: 0; border-radius: 0; }
.hex-input {
  width: 88px;
  min-height: 36px;
  flex: none;
  padding: 7px 9px;
  border: 1px solid var(--u-border);
  border-radius: 10px;
  background: var(--u-surface);
  color: var(--u-ink);
  font-family: ui-monospace, "Cascadia Mono", Consolas, monospace;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.01em;
  text-transform: lowercase;
  transition: border-color 0.16s ease, box-shadow 0.16s ease;
}
.hex-input:focus {
  outline: none;
  border-color: var(--u-accent);
  box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.16);
}

/* ---------- Buttons ---------- */

.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 42px;
  padding: 0.65rem 1.15rem;
  border: 1px solid transparent;
  border-radius: 999px;
  background: var(--u-surface);
  color: var(--u-ink);
  font-size: 0.92rem;
  font-weight: 650;
  line-height: 1.1;
  white-space: nowrap;
  cursor: pointer;
  transition: transform 0.16s ease, background-color 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease, color 0.16s ease;
}
.btn:hover { transform: translateY(-1px); }
.btn:active { transform: translateY(0) scale(0.98); }
.btn-primary {
  background: var(--u-accent);
  color: var(--u-accent-ink);
  box-shadow: 0 8px 22px rgba(37, 99, 235, 0.28);
}
.btn-primary:hover { background: var(--u-accent-hover); }
.btn-outline { background: var(--u-surface); color: var(--u-ink); border-color: var(--u-border); }
.btn-outline:hover { border-color: var(--u-ink); }
.btn-ghost { background: transparent; color: var(--u-ink); }
.btn-ghost:hover { background: var(--u-surface-2); }
.btn-danger {
  background: var(--u-danger-bg);
  color: var(--u-danger);
  border-color: rgba(180, 35, 24, 0.14);
}
.btn-danger:hover { background: var(--u-danger); color: #ffffff; border-color: transparent; }
.btn-sm { min-height: 38px; padding: 0.45rem 0.9rem; font-size: 0.85rem; }
.btn-block { width: 100%; }
.btn-row { display: flex; gap: 8px; margin-top: 10px; }
.btn-row .btn { flex: 1 1 0; }
.link-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--u-accent-soft-ink);
  font-size: 12.5px;
  font-weight: 650;
  cursor: pointer;
  white-space: nowrap;
}
.link-btn:hover { text-decoration: underline; text-underline-offset: 3px; }
.link-btn.danger { color: var(--u-danger); }

/* ---------- Toggle rows ---------- */

.toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 11px 13px;
  margin-bottom: 8px;
  border: 1px solid var(--u-border);
  border-radius: 18px;
  background: var(--u-surface);
  box-shadow: var(--u-shadow-soft);
  cursor: pointer;
  transition: border-color 0.16s ease, box-shadow 0.16s ease;
}
.toggle-row:last-child { margin-bottom: 0; }
.toggle-row:hover { border-color: #cbd5e1; box-shadow: var(--u-shadow-card); }
.toggle-text { min-width: 0; }
.toggle-label { display: block; font-size: 13.5px; font-weight: 700; letter-spacing: -0.01em; color: var(--u-ink); }
.toggle-sub { display: block; margin-top: 2px; font-size: 11.5px; line-height: 1.35; color: var(--u-muted); }
.switch { position: relative; width: 42px; height: 26px; flex: none; display: inline-block; }
.switch input { position: absolute; inset: 0; z-index: 1; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
.switch span {
  position: absolute;
  inset: 0;
  border-radius: 999px;
  background: #d0d5dd;
  transition: background-color 0.16s ease;
}
.switch span::after {
  content: "";
  position: absolute;
  top: 3px;
  left: 3px;
  width: 20px;
  height: 20px;
  border-radius: 999px;
  background: #ffffff;
  box-shadow: 0 2px 5px rgba(16, 17, 20, 0.22);
  transition: transform 0.16s ease;
}
.switch input:checked + span { background: var(--u-accent); }
.switch input:checked + span::after { transform: translateX(16px); }
.switch input:focus-visible + span { outline: 3px solid var(--u-accent); outline-offset: 2px; }

/* ---------- Segmented + sliders ---------- */

.segmented {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 4px;
  padding: 4px;
  border-radius: 999px;
  background: var(--u-surface-2);
  border: 1px solid #e9edf2;
}
.seg {
  min-height: 38px;
  padding: 8px 4px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--u-muted);
  font-size: 12.5px;
  font-weight: 650;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 0.16s ease, color 0.16s ease, box-shadow 0.16s ease;
}
.seg:hover { color: var(--u-ink); }
.seg.is-active { background: var(--u-surface); color: var(--u-ink); box-shadow: var(--u-shadow-soft); }

.range-row {
  padding: 12px 14px 11px;
  margin-bottom: 8px;
  border: 1px solid var(--u-border);
  border-radius: 18px;
  background: var(--u-surface);
  box-shadow: var(--u-shadow-soft);
}
.range-row:last-child { margin-bottom: 0; }
.range-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.range-label { font-size: 13.5px; font-weight: 650; color: var(--u-ink); }
.range-value {
  min-width: 52px;
  padding: 3px 8px;
  border-radius: 999px;
  background: var(--u-accent-soft);
  color: var(--u-accent-soft-ink);
  font-size: 12px;
  font-weight: 700;
  text-align: center;
  font-variant-numeric: tabular-nums;
}
.range-row input[type="range"] {
  width: 100%;
  height: 20px;
  margin: 10px 0 0;
  accent-color: var(--u-accent);
  cursor: pointer;
}
.range-row input[type="range"]:focus-visible { outline-offset: 4px; }

/* ---------- Background dropzone ---------- */

.dropzone {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  min-height: 164px;
  padding: 20px;
  border: 1.5px dashed #cbd5e1;
  border-radius: var(--u-radius-card);
  background: var(--u-surface);
  color: var(--u-muted);
  text-align: center;
  cursor: pointer;
  overflow: hidden;
  box-shadow: var(--u-shadow-soft);
  transition: border-color 0.16s ease, background-color 0.16s ease, box-shadow 0.16s ease;
}
.dropzone:hover, .dropzone.is-dragover {
  border-color: var(--u-accent);
  background: var(--u-hero-bg);
  box-shadow: var(--u-shadow-card);
}
.dropzone.has-image {
  padding: 0;
  min-height: 0;
  aspect-ratio: 16 / 10;
  border-style: solid;
  border-color: var(--u-border);
  background: var(--u-surface-2);
}
.dropzone.has-image:hover { border-color: #93c5fd; background: var(--u-surface-2); }
.dropzone-icon {
  width: 46px;
  height: 46px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  background: var(--u-accent-soft);
  color: var(--u-accent-soft-ink);
}
.dropzone-title { font-size: 14px; font-weight: 750; letter-spacing: -0.01em; color: var(--u-ink); }
.dropzone-sub { font-size: 12px; line-height: 1.45; color: var(--u-muted); }
.bg-preview {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  padding: 8px;
  object-fit: contain;
  background: var(--u-surface-2);
  pointer-events: none;
}
.dropzone-badge {
  position: absolute;
  left: 12px;
  bottom: 12px;
  max-width: calc(100% - 24px);
  padding: 5px 11px;
  border-radius: 999px;
  border: 1px solid rgba(228, 231, 236, 0.9);
  background: rgba(255, 255, 255, 0.92);
  color: var(--u-ink);
  font-size: 11px;
  font-weight: 650;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  box-shadow: var(--u-shadow-soft);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  pointer-events: none;
}
.file-input { display: none !important; }

/* ---------- Buttons (hide) tab ---------- */

.pick-cta {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  min-height: 64px;
  padding: 11px 16px 11px 12px;
  margin-bottom: 12px;
  border: 0;
  border-radius: 999px;
  background: var(--u-accent);
  color: var(--u-accent-ink);
  text-align: left;
  cursor: pointer;
  box-shadow: 0 10px 26px rgba(37, 99, 235, 0.30);
  transition: transform 0.16s ease, background-color 0.16s ease, box-shadow 0.16s ease;
}
.pick-cta:hover {
  background: var(--u-accent-hover);
  transform: translateY(-1px);
  box-shadow: 0 14px 32px rgba(37, 99, 235, 0.34);
}
.pick-cta:active { transform: translateY(0) scale(0.985); }
.pick-cta-icon {
  width: 40px;
  height: 40px;
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.18);
  color: #ffffff;
}
.pick-cta-text { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.pick-cta-title { font-size: 14.5px; font-weight: 750; letter-spacing: -0.015em; line-height: 1.25; }
.pick-cta-sub { font-size: 11.5px; font-weight: 500; line-height: 1.3; opacity: 0.82; }

.empty {
  padding: 22px 16px;
  border: 1.5px dashed #cbd5e1;
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.55);
  text-align: center;
  color: var(--u-muted);
  font-size: 12.5px;
  font-weight: 500;
  line-height: 1.55;
}
.entries { margin-top: 2px; }
.entry {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 10px 10px 13px;
  margin-bottom: 8px;
  border: 1px solid var(--u-border);
  border-radius: 18px;
  background: var(--u-surface);
  box-shadow: var(--u-shadow-soft);
  transition: border-color 0.16s ease, box-shadow 0.16s ease;
}
.entry:hover { border-color: #cbd5e1; box-shadow: var(--u-shadow-card); }
.entry-info { flex: 1 1 auto; min-width: 0; }
.entry-label {
  font-size: 13px;
  font-weight: 700;
  letter-spacing: -0.01em;
  color: var(--u-ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.entry-selector {
  margin-top: 2px;
  font-family: ui-monospace, "Cascadia Mono", Consolas, monospace;
  font-size: 10.5px;
  color: var(--u-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.entry.is-disabled .entry-info { opacity: 0.45; }
.entry-btn {
  width: 34px;
  height: 34px;
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--u-border);
  border-radius: 999px;
  background: var(--u-surface);
  color: var(--u-ink);
  cursor: pointer;
  transition: background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease, transform 0.16s ease;
}
.entry-btn:hover { background: var(--u-surface-2); border-color: var(--u-ink); }
.entry-btn:active { transform: scale(0.95); }
.entry-btn.danger:hover { background: var(--u-danger-bg); border-color: transparent; color: var(--u-danger); }

/* ---------- Picker overlays ---------- */

.pick-hint {
  position: fixed;
  top: 18px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 9px;
  max-width: calc(100vw - 32px);
  padding: 10px 12px 10px 14px;
  border: 1px solid var(--u-border);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.96);
  color: var(--u-ink);
  font-size: 13px;
  font-weight: 650;
  box-shadow: var(--u-shadow-card);
  pointer-events: none;
  z-index: 2147483002;
  white-space: nowrap;
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
}
.pick-hint svg { color: var(--u-accent); }
.pick-hint .kbd { flex: none; background: var(--u-surface-2); box-shadow: none; }
.pick-box {
  position: fixed;
  display: none;
  left: 0;
  top: 0;
  width: 0;
  height: 0;
  border: 2px solid var(--u-accent);
  border-radius: 12px;
  background: rgba(37, 99, 235, 0.12);
  box-shadow: 0 0 0 4px rgba(37, 99, 235, 0.14), 0 10px 28px rgba(16, 17, 20, 0.18);
  pointer-events: none;
  z-index: 2147483001;
}

/* ---------- Footer ---------- */

.foot {
  position: relative;
  z-index: 2;
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 18px 14px;
  border-top: 1px solid rgba(228, 231, 236, 0.8);
  background: rgba(255, 255, 255, 0.9);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
}
.foot-version {
  display: inline-flex;
  align-items: center;
  padding: 5px 10px;
  border-radius: 999px;
  background: var(--u-surface-2);
  color: var(--u-muted);
  font-size: 11px;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
}

@media (max-width: 460px) {
  .drawer {
    top: 6px;
    right: 6px;
    bottom: 6px;
    width: calc(100vw - 12px);
    max-width: none;
    border-radius: 24px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .drawer, .trigger, .preset, .btn, .seg, .tab, .toggle-row, .entry, .pick-cta { transition: none !important; }
}
`;
