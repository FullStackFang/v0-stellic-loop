import type { JoinPreview } from '@/lib/people/grants';

// "What this group will see" (openspec member-control, the join screen). Lives inside the form that joins: each ticked
// box is sent as a "grant" field, and the join action records exactly those. Name and email are needed by every group.
// The look is provisional (the founder will restyle it); the content follows public/demo/mockups-member-control.html.

const Row = ({ label, value, children }: { label: string; value: string | null; children?: React.ReactNode }) =>
  <div className="wts-row"><span><b>{label}</b><small>{value ?? 'Not given'}</small></span>{children}</div>;

export function WhatTheyWillSee({ preview }: { preview: JoinPreview }) {
  return <section className="wts" aria-labelledby="wts-title">
    <h2 id="wts-title">What {preview.group} will see</h2>
    <div className="wts-sets">
      <div className="wts-set"><span className="wts-chip">It needs</span>
        <Row label="Name" value={preview.name}><span className="wts-lock">Needed</span></Row>
        <Row label="Email" value="For reminders only"><span className="wts-lock">Needed</span></Row></div>
      <div className="wts-set"><span className="wts-chip">You choose</span>
        <Row label="Picture" value="Your animal"><input type="checkbox" name="grant" value="photo" defaultChecked aria-label="Show my picture" /></Row>
        <Row label="Phone" value={preview.phone}><input type="checkbox" name="grant" value="phone" disabled={!preview.phone} aria-label="Show my phone" /></Row>
        <Row label="LinkedIn" value={preview.linkedin?.replace(/^https:\/\/www\./, '') ?? null}><input type="checkbox" name="grant" value="linkedin" disabled={!preview.linkedin} aria-label="Show my LinkedIn" /></Row></div>
      {preview.directory && <div className="wts-set"><span className="wts-chip">Your class list</span>
        <Row label="Employer" value={preview.directory.employer} /><Row label="Title" value={preview.directory.title} />
        <p className="wts-note">Already public to every group of this community, from the {preview.directory.source}.</p></div>}
    </div>
    {preview.pilot && <p className="wts-pilot"><b>This group is in the Loopd pilot.</b> Loopd keeps a research log of what the group does, under a random number, never your name.</p>}
    <p className="wts-note">Never shown to {preview.group}: your other groups, what you said to them, your conditions. Change any of this later on <a href="/groups/me?tab=groups">My information</a>.</p>
  </section>;
}
