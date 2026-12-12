'use client';

import { useState, useTransition } from 'react';
import { closeToAction } from './actions';
import { usePressWait } from '@/components/loading/press-wait';

// Who's close (people-graph D19): the organizer's opinion of who one classmate is close to, by dragging faces into two
// boxes. Close is the organizer's guess at 3, Hang out at 2, back in the class takes the guess away. Each drop saves.

type Person = { id: string; name: string; first: string; face: string };
type Level = 0 | 2 | 3;
const BOX = { 3: 'Close', 2: 'Hang out' } as const;

/** A face that tries again once: many photos asked at the same moment can be refused. */
function Face({ person, big }: { person: Person; big?: boolean }) {
  const [src, setSrc] = useState(person.face), [tried, setTried] = useState(false);
  // eslint-disable-next-line @next/next/no-img-element
  return <img className={big ? 'dr-face big' : 'dr-face'} src={src} alt="" draggable={false}
    onError={() => { if (!tried) { setTried(true); setTimeout(() => setSrc(`${person.face}?again=1`), 400); } }} />;
}

export function Circles({ me, people, start }: { me: Person; people: Person[]; start: Record<string, Level> }) {
  const [level, setLevel] = useState<Record<string, Level>>(start);
  const [held, setHeld] = useState<string | null>(null);
  const [over, setOver] = useState<Level | null>(null);
  const [find, setFind] = useState('');
  const [said, setSaid] = useState('');
  const [busy, saving] = useTransition();
  usePressWait(busy);

  const put = (id: string, to: Level) => {
    const was = level[id] ?? 0; setHeld(null); setOver(null);
    if (was === to) return;
    setLevel(now => ({ ...now, [id]: to })); setSaid('');
    saving(async () => {
      try { await closeToAction(me.id, id, to); } catch { setLevel(now => ({ ...now, [id]: was })); setSaid('Not saved. Try that one again.'); }
    });
  };
  const drop = (to: Level) => ({
    onDragOver: (e: React.DragEvent) => { e.preventDefault(); setOver(to); },
    onDragLeave: () => setOver(null),
    onDrop: (e: React.DragEvent) => { e.preventDefault(); const id = e.dataTransfer.getData('text/plain'); if (id) put(id, to); },
    onClick: () => { if (held) put(held, to); },
  });
  const chip = (person: Person) => <button key={person.id} type="button" draggable className="dr-chipface" aria-pressed={held === person.id} title={person.name}
    onDragStart={e => { e.dataTransfer.setData('text/plain', person.id); setHeld(person.id); }} onDragEnd={() => setOver(null)}
    onClick={e => { e.stopPropagation(); setHeld(held === person.id ? null : person.id); }}>
    <Face person={person} /><b>{person.first}</b></button>;

  const q = find.trim().toLowerCase();
  const rest = people.filter(person => !level[person.id] && (!q || person.name.toLowerCase().includes(q)));
  return <div className="dr-circles">
    <div className="dr-boxes">
      <div className="dr-me"><Face person={me} big /><b>{me.name}</b></div>
      {([3, 2] as const).map(to => <section key={to} className={`dr-box b${to}`} data-over={over === to || undefined} data-ready={!!held || undefined} {...drop(to)} aria-label={`${BOX[to]} to ${me.first}`}>
        <h3>{BOX[to]} <small>{people.filter(person => level[person.id] === to).length}</small></h3>
        <div className="dr-faces">{people.filter(person => level[person.id] === to).map(chip)}
          {!people.some(person => level[person.id] === to) && <p className="dr-tip">{held ? 'Press here to put them in' : 'Drag faces here'}</p>}</div>
      </section>)}
    </div>
    {said && <p className="cs-adm-said" role="status">{said}</p>}
    <section className={`dr-box b0`} data-over={over === 0 || undefined} {...drop(0)} aria-label="The rest of the class">
      <h3>The class <small>{rest.length}</small></h3>
      <input className="dr-filter" value={find} onChange={e => setFind(e.target.value)} onClick={e => e.stopPropagation()} placeholder="Find a name" aria-label="Find a name" />
      <div className="dr-faces">{rest.map(chip)}</div>
    </section>
  </div>;
}
