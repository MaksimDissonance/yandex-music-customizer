export const SHADOW_CSS = `
:host {
  all: initial;
  position: fixed;
  inset: 0;
  z-index: 2147483000;
  pointer-events: none;
  --u-bg: #141419;
  --u-elev: #1b1b22;
  --u-elev-2: #24242e;
  --u-border: rgba(255, 255, 255, 0.09);
  --u-text: #f5f5f7;
  --u-muted: #9b9ba8;
  --u-accent: #ffdd2d;
  --u-accent-ink: #111111;
  --u-accent-soft: rgba(255, 221, 45, 0.16);
  --u-danger: #ff7b7b;
  font-family: "Segoe UI Variable Text", "Segoe UI", system-ui, -apple-system, sans-serif;
  color: var(--u-text);
  color-scheme: dark;
  line-height: 1.4;
  -webkit-font-smoothing: antialiased;
}
*, *::before, *::after { box-sizing: border-box; }
button, input { font-family: inherit; }
button { -webkit-tap-highlight-color: transparent; }
button:focus-visible, input:focus-visible, [tabindex]:focus-visible { outline: 2px solid var(--u-accent); outline-offset: 2px; }
svg { display: block; flex: none; }

.trigger {
  position: fixed;
  left: 0;
  top: 50%;
  transform: translateY(-50%);
  width: 38px;
  height: 68px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-left: 0;
  border-radius: 0 14px 14px 0;
  background: rgba(20, 20, 26, 0.94);
  color: var(--u-accent);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.42);
  cursor: pointer;
  pointer-events: auto;
  transition: transform 0.18s ease, background 0.18s ease, width 0.18s ease;
  backdrop-filter: blur(18px) saturate(140%);
}
.trigger:hover { transform: translate(3px, -50%); width: 42px; background: rgba(28, 28, 36, 0.98); }
.trigger:active { transform: translate(1px, -50%) scale(0.97); }

.drawer {
  position: fixed;
  top: 0;
  right: 0;
  height: 100vh;
  height: 100dvh;
  width: 392px;
  max-width: 100vw;
  display: flex;
  flex-direction: column;
  background: linear-gradient(180deg, rgba(24, 24, 31, 0.97) 0%, rgba(15, 15, 20, 0.98) 100%);
  border-left: 1px solid var(--u-border);
  box-shadow: -28px 0 70px rgba(0, 0, 0, 0.55);
  color: var(--u-text);
  pointer-events: none;
  visibility: hidden;
  transform: translateX(103%);
  transition: transform 0.28s cubic-bezier(0.2, 0.8, 0.2, 1), visibility 0.28s;
  backdrop-filter: blur(26px) saturate(140%);
  overflow: hidden;
}
.drawer.is-open { transform: translateX(0); visibility: visible; pointer-events: auto; }

.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 16px 18px 12px;
}
.brand { display: flex; align-items: center; gap: 11px; min-width: 0; }
.brand-mark {
  width: 36px;
  height: 36px;
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 11px;
  background: var(--u-accent);
  color: var(--u-accent-ink);
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.3);
}
.brand-title { font-size: 16px; font-weight: 650; letter-spacing: -0.01em; color: var(--u-text); line-height: 1.2; }
.brand-sub { margin-top: 2px; font-size: 11px; color: var(--u-muted); letter-spacing: 0.02em; }
.icon-btn {
  width: 34px;
  height: 34px;
  border: 1px solid transparent;
  border-radius: 10px;
  background: transparent;
  color: var(--u-muted);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background 0.15s, color 0.15s, border-color 0.15s;
}
.icon-btn:hover { background: rgba(255, 255, 255, 0.07); color: var(--u-text); border-color: var(--u-border); }

.tabs {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 4px;
  margin: 0 18px;
  padding: 4px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.04);
  flex: none;
}
.tab {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 9px 4px;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: var(--u-muted);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s, color 0.15s, box-shadow 0.15s;
  white-space: nowrap;
}
.tab:hover { color: var(--u-text); }
.tab.is-active {
  background: var(--u-elev-2);
  color: var(--u-text);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06), 0 2px 10px rgba(0, 0, 0, 0.25);
}
.tab.is-active svg { color: var(--u-accent); }

.content {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 14px 18px 20px;
  scrollbar-width: thin;
  scrollbar-color: rgba(255, 255, 255, 0.18) transparent;
}
.content::-webkit-scrollbar { width: 8px; }
.content::-webkit-scrollbar-thumb { background: rgba(255, 255, 255, 0.14); border-radius: 999px; border: 2px solid transparent; background-clip: padding-box; }

.section { margin-bottom: 18px; }
.section:last-child { margin-bottom: 4px; }
.section-title {
  margin: 0 0 8px 2px;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--u-muted);
}
.section-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 0 2px 8px; }
.section-head .section-title { margin: 0; }
.hint { margin: 0 2px; font-size: 12px; line-height: 1.5; color: var(--u-muted); }
.hint + .hint { margin-top: 6px; }
.hint code, .entry-selector, .kbd {
  font-family: ui-monospace, "Cascadia Mono", Consolas, monospace;
}
.kbd {
  display: inline-block;
  padding: 1px 5px;
  border-radius: 5px;
  border: 1px solid var(--u-border);
  background: rgba(255, 255, 255, 0.06);
  color: var(--u-text);
  font-size: 10.5px;
}

.notice {
  margin-bottom: 12px;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid var(--u-border);
  background: rgba(255, 255, 255, 0.05);
  font-size: 12px;
  line-height: 1.45;
  color: var(--u-text);
  overflow-wrap: anywhere;
}
.notice.error { background: rgba(255, 107, 107, 0.12); border-color: rgba(255, 107, 107, 0.35); color: #ffc7c7; }
.notice.success { background: rgba(61, 220, 151, 0.11); border-color: rgba(61, 220, 151, 0.3); color: #c8f6e2; }

.presets { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.preset {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 9px;
  padding: 10px;
  border-radius: 12px;
  border: 1px solid var(--u-border);
  background: rgba(255, 255, 255, 0.035);
  color: var(--u-text);
  text-align: left;
  cursor: pointer;
  transition: border-color 0.15s, background 0.15s, transform 0.15s;
  min-width: 0;
}
.preset:hover { border-color: rgba(255, 255, 255, 0.2); background: rgba(255, 255, 255, 0.055); transform: translateY(-1px); }
.preset.is-active {
  border-color: var(--u-accent);
  background: var(--u-accent-soft);
  box-shadow: inset 0 0 0 1px var(--u-accent);
}
.swatches { display: flex; width: 100%; height: 24px; border-radius: 7px; overflow: hidden; border: 1px solid rgba(255, 255, 255, 0.08); }
.swatches span { flex: 1 1 0; min-width: 0; }
.preset-name { font-size: 12.5px; font-weight: 600; padding-right: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.preset-check {
  position: absolute;
  right: 8px;
  bottom: 8px;
  width: 18px;
  height: 18px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  background: var(--u-accent);
  color: var(--u-accent-ink);
}
.preset-check[hidden] { display: none; }

.panel-card {
  padding: 10px;
  border-radius: 12px;
  border: 1px solid var(--u-border);
  background: rgba(255, 255, 255, 0.03);
}
.color-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 7px 8px 7px 11px;
  margin-bottom: 7px;
  border-radius: 11px;
  border: 1px solid var(--u-border);
  background: rgba(255, 255, 255, 0.035);
}
.color-row:last-child { margin-bottom: 0; }
.color-name { flex: 1 1 auto; font-size: 13px; color: var(--u-text); min-width: 0; }
.color-picker {
  position: relative;
  width: 32px;
  height: 32px;
  flex: none;
  border-radius: 9px;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.22);
  background: transparent;
}
.color-picker input[type="color"] {
  position: absolute;
  inset: -6px;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
}
.color-picker input[type="color"]::-webkit-color-swatch-wrapper { padding: 0; }
.color-picker input[type="color"]::-webkit-color-swatch { border: 0; border-radius: 0; }
.hex-input {
  width: 84px;
  flex: none;
  padding: 7px 8px;
  border-radius: 8px;
  border: 1px solid var(--u-border);
  background: #0d0d12;
  color: var(--u-text);
  font-family: ui-monospace, "Cascadia Mono", Consolas, monospace;
  font-size: 12px;
  letter-spacing: 0.01em;
  text-transform: lowercase;
}
.hex-input:focus { border-color: var(--u-accent); outline: none; }

.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 10px 14px;
  border-radius: 11px;
  border: 1px solid var(--u-border);
  background: rgba(255, 255, 255, 0.055);
  color: var(--u-text);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s, transform 0.1s, filter 0.15s;
  white-space: nowrap;
}
.btn:hover { background: rgba(255, 255, 255, 0.09); border-color: rgba(255, 255, 255, 0.16); }
.btn:active { transform: scale(0.985); }
.btn-primary { background: var(--u-accent); color: var(--u-accent-ink); border-color: transparent; font-weight: 700; }
.btn-primary:hover { background: var(--u-accent); filter: brightness(1.06); border-color: transparent; }
.btn-sm { padding: 7px 10px; font-size: 12px; border-radius: 9px; }
.btn-block { width: 100%; }
.btn-row { display: flex; gap: 8px; margin-top: 10px; }
.btn-row .btn { flex: 1 1 0; }
.link-btn {
  padding: 0;
  border: 0;
  background: none;
  color: var(--u-muted);
  font-size: 11.5px;
  cursor: pointer;
  text-decoration: underline;
  text-decoration-style: dotted;
  text-underline-offset: 3px;
}
.link-btn:hover { color: #ffb3b3; }

.toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 9px 11px;
  margin-bottom: 7px;
  border-radius: 11px;
  border: 1px solid var(--u-border);
  background: rgba(255, 255, 255, 0.035);
  cursor: pointer;
}
.toggle-row:last-child { margin-bottom: 0; }
.toggle-text { min-width: 0; }
.toggle-label { display: block; font-size: 13px; color: var(--u-text); }
.toggle-sub { display: block; margin-top: 1px; font-size: 11px; color: var(--u-muted); }
.switch { position: relative; width: 40px; height: 24px; flex: none; display: inline-block; }
.switch input { position: absolute; inset: 0; opacity: 0; margin: 0; width: 100%; height: 100%; cursor: pointer; z-index: 1; }
.switch span {
  position: absolute;
  inset: 0;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.16);
  transition: background 0.16s;
}
.switch span::after {
  content: "";
  position: absolute;
  top: 3px;
  left: 3px;
  width: 18px;
  height: 18px;
  border-radius: 999px;
  background: #ffffff;
  box-shadow: 0 2px 5px rgba(0, 0, 0, 0.3);
  transition: transform 0.16s, background 0.16s;
}
.switch input:checked + span { background: var(--u-accent); }
.switch input:checked + span::after { transform: translateX(16px); background: var(--u-accent-ink); }
.switch input:focus-visible + span { outline: 2px solid var(--u-accent); outline-offset: 2px; }

.segmented {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 4px;
  padding: 4px;
  border-radius: 11px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.04);
}
.seg {
  padding: 8px 4px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--u-muted);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
  white-space: nowrap;
}
.seg:hover { color: var(--u-text); }
.seg.is-active { background: var(--u-elev-2); color: var(--u-text); box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06); }

.range-row {
  padding: 10px 12px 9px;
  margin-bottom: 7px;
  border-radius: 11px;
  border: 1px solid var(--u-border);
  background: rgba(255, 255, 255, 0.035);
}
.range-row:last-child { margin-bottom: 0; }
.range-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.range-label { font-size: 13px; color: var(--u-text); }
.range-value { font-size: 12px; color: var(--u-muted); font-variant-numeric: tabular-nums; }
.range-row input[type="range"] { width: 100%; margin: 8px 0 0; accent-color: var(--u-accent); cursor: pointer; }
.range-row input[type="range"]:focus-visible { outline-offset: 4px; }

.dropzone {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 7px;
  width: 100%;
  min-height: 156px;
  padding: 18px;
  border: 1.5px dashed rgba(255, 255, 255, 0.22);
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.03);
  color: var(--u-muted);
  text-align: center;
  cursor: pointer;
  overflow: hidden;
  transition: border-color 0.15s, background 0.15s;
}
.dropzone:hover, .dropzone.is-dragover { border-color: var(--u-accent); background: var(--u-accent-soft); }
.dropzone.has-image { padding: 0; min-height: 0; aspect-ratio: 16 / 9; border-style: solid; border-color: var(--u-border); background: #0b0b0f; cursor: pointer; }
.dropzone.has-image:hover { border-color: rgba(255, 255, 255, 0.25); background: #0b0b0f; }
.dropzone-icon {
  width: 38px;
  height: 38px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 12px;
  background: var(--u-accent-soft);
  color: var(--u-accent);
}
.dropzone-title { font-size: 13px; font-weight: 600; color: var(--u-text); }
.dropzone-sub { font-size: 11.5px; line-height: 1.45; color: var(--u-muted); }
.bg-preview { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; background: #0b0b0f; pointer-events: none; }
.dropzone-badge {
  position: absolute;
  left: 10px;
  bottom: 10px;
  max-width: calc(100% - 20px);
  padding: 4px 8px;
  border-radius: 7px;
  background: rgba(12, 12, 16, 0.82);
  color: #ffffff;
  font-size: 10.5px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  backdrop-filter: blur(8px);
  pointer-events: none;
}
.file-input { display: none !important; }

.pick-cta {
  display: flex;
  align-items: center;
  gap: 11px;
  width: 100%;
  padding: 11px 12px;
  margin-bottom: 11px;
  border-radius: 13px;
  border: 0;
  background: var(--u-accent);
  color: var(--u-accent-ink);
  text-align: left;
  cursor: pointer;
  transition: filter 0.15s, transform 0.1s;
}
.pick-cta:hover { filter: brightness(1.06); }
.pick-cta:active { transform: scale(0.99); }
.pick-cta-icon {
  width: 34px;
  height: 34px;
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 10px;
  background: rgba(0, 0, 0, 0.12);
  color: inherit;
}
.pick-cta-text { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.pick-cta-title { font-size: 13.5px; font-weight: 700; line-height: 1.25; }
.pick-cta-sub { font-size: 11px; opacity: 0.72; line-height: 1.3; }

.empty {
  padding: 18px 14px;
  border-radius: 12px;
  border: 1px dashed rgba(255, 255, 255, 0.14);
  text-align: center;
  color: var(--u-muted);
  font-size: 12px;
  line-height: 1.5;
}
.entries { margin-top: 2px; }
.entry {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 8px 8px 11px;
  margin-bottom: 7px;
  border-radius: 11px;
  border: 1px solid var(--u-border);
  background: rgba(255, 255, 255, 0.035);
}
.entry-info { flex: 1 1 auto; min-width: 0; }
.entry-label { font-size: 12.5px; font-weight: 600; color: var(--u-text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.entry-selector { margin-top: 2px; font-size: 10.5px; color: var(--u-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.entry.is-disabled .entry-info { opacity: 0.45; }
.entry-btn {
  width: 29px;
  height: 29px;
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.055);
  color: var(--u-text);
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
}
.entry-btn:hover { background: rgba(255, 255, 255, 0.11); }
.entry-btn.danger:hover { background: rgba(255, 107, 107, 0.14); color: #ffb0b0; }

.pick-hint {
  position: fixed;
  top: 18px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 10px;
  max-width: calc(100vw - 32px);
  padding: 10px 14px;
  border-radius: 999px;
  border: 1px solid var(--u-border);
  background: rgba(18, 18, 24, 0.97);
  color: var(--u-text);
  font-size: 12.5px;
  font-weight: 600;
  box-shadow: 0 14px 40px rgba(0, 0, 0, 0.55);
  pointer-events: none;
  z-index: 2147483002;
  white-space: nowrap;
  backdrop-filter: blur(18px);
}
.pick-hint svg { color: var(--u-accent); }
.pick-hint .kbd { flex: none; }
.pick-box {
  position: fixed;
  display: none;
  left: 0;
  top: 0;
  width: 0;
  height: 0;
  border: 2px solid var(--u-accent);
  border-radius: 7px;
  background: var(--u-accent-soft);
  box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.35), 0 0 24px rgba(0, 0, 0, 0.35);
  pointer-events: none;
  z-index: 2147483001;
}

.foot {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 11px 18px 13px;
  border-top: 1px solid var(--u-border);
  background: rgba(10, 10, 14, 0.35);
}
.foot-version { font-size: 11px; color: var(--u-muted); font-variant-numeric: tabular-nums; }

@media (max-width: 520px) {
  .drawer { width: 100vw; border-left: 0; }
  .presets { grid-template-columns: 1fr 1fr; }
}
@media (prefers-reduced-motion: reduce) {
  .drawer, .trigger, .preset, .btn, .seg, .tab { transition: none !important; }
}
`;
