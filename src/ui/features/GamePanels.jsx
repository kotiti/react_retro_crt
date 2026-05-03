import { AsciiDivider, AsciiFrame, SplitPane } from '../primitives/OSPrimitives.jsx';
import { choices, inventory, logLines, messages, quests } from '../../content/gameData.js';
import { useOsStore } from '../../state/osStore.js';

export function CharacterPanel() {
  return <div className="character-panel">
    <div className="portrait-card"><div className="portrait-avatar"><img src="/assets/player-profile.png?v=example-profile-picture" alt="Cyberpunk player profile" /></div><div><h2>CYBERPUNK</h2><p>Level 23</p><p><b>EXP</b> 7,458 / 12,000</p><div className="meter"><span style={{ width: '62%' }} /></div></div></div>
    <AsciiFrame title="HP [ 320/320 ]"><div className="body-grid"><pre>{'   ███\n  █████\n ███████\n   ███\n  █ █\n ██ ██'}</pre><div className="body-list"><p>HEAD 100%</p><p>TORSO 100%</p><p>L.ARM 100%</p><p>R.ARM 100%</p><p>L.LEG 100%</p><p className="ok">HARM 0%</p></div></div></AsciiFrame>
    <AsciiFrame title="TRAITS"><ul><li>Streetwise</li><li>Data Scanner</li><li>Calm Under Pressure</li></ul></AsciiFrame>
    <AsciiFrame title="EQUIPPED GEAR"><ul>{inventory.slice(0,3).map(x => <li key={x}>{x}</li>)}</ul></AsciiFrame>
    <AsciiFrame title="EQUIPPED CYBERWARE" right="CREDITS : 12,450"><ul>{inventory.slice(3).map(x => <li key={x}>{x}</li>)}</ul></AsciiFrame>
  </div>;
}

function Dialogue() {
  const { pickedChoice, setPickedChoice } = useOsStore();
  return <div className="dialogue-panel">
    <p className="intro">You step into the narrow alley, neon lights flickering above. A faint hum of traffic and distant chatter fills the air.</p>
    {messages.map((m, i) => <div key={i} className={`message ${m.system ? 'system' : ''}`}><b>[{m.who}]</b><span>{m.text}</span></div>)}
    <AsciiDivider />
    <p className="prompt">› Choose your response.</p>
    <div className="choices">{choices.map((c, i) => <button key={c} data-source-control data-source-kind="button" data-testid={`choice-${i}`} className={pickedChoice === i ? 'picked' : ''} onClick={() => setPickedChoice(i)}><span>{i + 1}. {c}</span><span>›</span></button>)}</div>
  </div>;
}

function MapPanel() {
  return <div className="map-panel">
    <div className="city-map" data-testid="city-map">
      {Array.from({ length: 72 }).map((_, i) => <i key={i} />)}
      <b className="marker you">YOU</b><b className="marker dex">DEX</b><b className="marker cafe">ECLIPSE CAFE</b><b className="marker data">DATA STORE</b><b className="marker gate">NORTH GATE</b>
    </div>
    <div className="map-actions"><button data-source-control data-source-kind="button" data-testid="map-action-1">[1] ANALYZE</button><button data-source-control data-source-kind="button" data-testid="map-action-2">[2] TALK</button><button data-source-control data-source-kind="button" data-testid="map-action-3">[3] DEAL</button><button data-source-control data-source-kind="button" data-testid="map-action-4">[4] MOVE</button></div>
  </div>;
}

function InfoPanel() {
  return <div className="info-panel"><AsciiFrame title="NPC INFO"><p>DEX<br/>TYPE : INTEL<br/>TRAIT : COLD<br/>LOC : DEX OFFICE</p><p>ARIA<br/>TYPE : MERCHANT<br/>LOC : CITY PLAZA</p></AsciiFrame><AsciiFrame title="LOG"><ul>{logLines.map(l => <li key={l}>{l}</li>)}</ul></AsciiFrame></div>;
}

export function MainTerminal() {
  return <SplitPane>
    <AsciiFrame title="PLAY LOG / DIALOGUE" right="SESSION : ACTIVE"><Dialogue /></AsciiFrame>
    <div className="right-column"><AsciiFrame title="MAP : NIGHT CITY"><MapPanel /></AsciiFrame><InfoPanel /></div>
  </SplitPane>;
}

export function JournalPanel() { return <div className="list-panel"><h3>QUEST JOURNAL</h3>{quests.map((q, i) => <button data-source-control data-source-kind="button" data-testid={`journal-item-${i}`} key={q}><span>0{i + 1}</span>{q}<b>OPEN</b></button>)}</div>; }
export function InventoryPanel() { return <div className="list-panel"><h3>INVENTORY CACHE</h3>{inventory.map((q, i) => <button data-source-control data-source-kind="button" data-testid={`inventory-item-${i}`} key={q}><span>{String(i + 1).padStart(2,'0')}</span>{q}<b>READY</b></button>)}</div>; }
export function SignalPanel() { return <div className="list-panel"><h3>SIGNAL TRACE</h3><p>Game-created windows use taskbar focus without taskbar-close behavior.</p><button data-source-control data-source-kind="button" data-testid="signal-relay"><span>RX</span>North Gate relay<b>LOCKED</b></button></div>; }
