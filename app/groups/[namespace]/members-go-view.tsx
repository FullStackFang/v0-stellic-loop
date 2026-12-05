import type { MembersGo } from '@/lib/home/members-go';

// Where members go, on a group's Home (public/demo/mockups-organizer-optics.html, A): the events members are going to
// and interested in, most first, with both as one bar; beside it the topics and the hosts. Counts only.

const day = (at: string, tz: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { timeZone: tz, ...options }).format(new Date(at));

export function MembersGoView({ go }: { go: MembersGo | null }) {
  if (!go) return <section className="lp-mb-card"><p role="alert">This could not be counted just now. Try again.</p></section>;
  const most = Math.max(1, ...go.events.map(event => event.going + event.interested));
  const off = go.members - go.reading;
  return <div className="gh-go">
    <section className="lp-mb-card" aria-labelledby="go-title">
      <div className="gh-top"><h2 id="go-title">Where they’re going</h2><span className="gh-go-key"><i data-is="going" />Going<i data-is="interested" />Interested</span></div>
      {go.events.length ? <ol className="gh-go-list">{go.events.map(event => <li key={event.id}>
        <span className="gh-go-day"><small>{day(event.startsAt, event.tz, { weekday: 'short' })}</small><b>{day(event.startsAt, event.tz, { day: 'numeric' })}</b></span>
        <div className="gh-go-what"><b>{event.title}</b><span>{event.place && <>{event.place} </>}<em>{event.source}</em></span></div>
        <span className="gh-go-bar" role="img" aria-label={`${event.going} going, ${event.interested} interested`}>
          {event.going > 0 && <i data-is="going" style={{ width: `${100 * event.going / most}%` }}>{event.going}</i>}
          {event.interested > 0 && <i data-is="interested" style={{ width: `${100 * event.interested / most}%` }}>{event.interested}</i>}
        </span>
      </li>)}</ol> : <p className="lp-mb-note">Nothing in the next 30 days that three or more of your members are going to yet. It fills in as members open their events with the Loopd extension.</p>}
    </section>
    <div className="gh-go-side">
      <section className="lp-mb-card" aria-labelledby="topics-title"><h2 id="topics-title">What they’re into</h2>
        {go.topics.length ? <p className="gh-go-topics">{go.topics.map(topic => <span key={topic.tag}>{topic.tag}<b>{topic.members}</b></span>)}</p> : <p className="lp-mb-note">No topic three or more share yet.</p>}
      </section>
      <section className="lp-mb-card" aria-labelledby="hosts-title"><h2 id="hosts-title">Who they go out with</h2>
        {go.hosts.length ? <div>{go.hosts.map(host => <div className="lp-mb-mini" key={host.name}><div><b>{host.name}</b><span>on {host.source} · {host.events === 1 ? '1 event' : `${host.events} events`}</span></div><span className="gs-pill">{host.members} members</span></div>)}</div>
          : <p className="lp-mb-note">No host three or more go to yet.</p>}
      </section>
      <p className="gh-go-note"><b>Counts only.</b> No names, no faces, and nothing fewer than 3 members go to. Members can hide any event from Loopd{off > 0 ? `, and ${off} of your ${go.members} have not turned on reading their events` : ''}.</p>
    </div>
  </div>;
}
