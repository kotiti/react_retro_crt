export function SemanticLayer() {
  return (
    <div className="semantic-layer" data-testid="semantic-layer">
      <p id="crt-semantic-summary">
        Retro CRT OS uses a source-coordinate pointer layer. Keyboard users can still tab to Start,
        taskbar apps, window controls, dialogue choices, map actions, and dialogs.
      </p>
      <p id="crt-text-scope" data-testid="text-scope-note">
        Current visible RPG logs and dialogue are static readable text; no free-form text input is active in this build.
        Selectable or editable text fields must be implemented as real DOM text controls and synchronized with source-coordinate UI state.
      </p>
    </div>
  );
}
