export function SettingsWindow() {
  return (
    <div id="settings" data-crt="window" className="absolute left-[80px] top-[72px] w-[520px] h-[360px] bg-crt-bg border border-crt-border">
      <div id="settings-titlebar" data-crt="titlebar" className="absolute left-[0px] top-[0px] w-[520px] h-[32px] bg-blue-950 text-amber-200">
        Settings
      </div>
      <section id="settings-body" data-crt="panel" className="absolute left-[12px] top-[48px] w-[496px] h-[246px] border border-crt-dim bg-crt-panel">
        <p id="settings-copy" data-crt="text" className="absolute left-[16px] top-[18px] w-[440px] h-[28px] text-crt-text text-14">
          Generated from React DOM source by the CRT transform.
        </p>
      </section>
      <button
        id="settings-close"
        data-crt="button"
        className="absolute left-[376px] top-[310px] w-[120px] h-[32px] border border-crt-border hover:border-green-400"
        data-crt-action="settings.close"
      >
        Close
      </button>
    </div>
  );
}
