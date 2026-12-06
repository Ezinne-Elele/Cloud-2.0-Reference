/* A simulated Microsoft 365 connection, shaped like Microsoft Graph.
   In production, staff schedules live in Outlook and meetings are Teams meetings. This file stands in for the calls the app would make,
   so the rest of the code never knows whether it is talking to a pretend mailbox or to Graph. When real credentials exist, only this file changes.
   The names match Graph on purpose: getSchedule, findMeetingTimes, events with an online meeting, and mailbox working hours.
   Calls needed: Calendars.Read and Calendars.ReadWrite (to see free and busy and to create events), OnlineMeetings.ReadWrite (Teams links), MailboxSettings.Read (working hours). */
(function () {
  'use strict';
  const M = window.MTN, { uid } = M;
  const D = 86400000, HOUR = 3600000;
  const TENANT = 'mtncloud.ng', TZ = 'W. Central Africa Standard Time';
  const SCOPES = [['Calendars.Read', 'See free and busy times'], ['Calendars.ReadWrite', 'Create, move and cancel events'], ['OnlineMeetings.ReadWrite', 'Add a Teams meeting to an event'], ['MailboxSettings.Read', 'Read each person\'s working hours']];
  const PEOPLE = [['Chiamaka Eze', 'chiamaka.eze@mtncloud.ng', 8, 18], ['Kelechi Nwosu', 'kelechi.nwosu@mtncloud.ng', 8, 18], ['Halima Sani', 'halima.sani@mtncloud.ng', 9, 17]];
  const d0 = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const at = (day, h, m) => { const d = new Date(day); d.setHours(h, m || 0, 0, 0); return d.getTime(); };

  function seed(s) {
    const mon = d0(Date.now()) - ((new Date(d0(Date.now())).getDay() + 6) % 7) * D, box = {};
    PEOPLE.forEach(([name, email, h0, h1]) => { box[email] = { name, email, workingHours: { daysOfWeek: [1, 2, 3, 4, 5], start: h0, end: h1, timeZone: TZ }, events: [] }; });
    const ev = (email, subject, d_, a_, b_, o) => box[email].events.push(Object.assign({ id: 'AAMk' + uid().slice(-10), subject, start: at(mon + d_ * D, a_), end: at(mon + d_ * D, b_), showAs: 'busy', sensitivity: 'normal', organizer: email, attendees: [], onlineMeeting: null, sid: null, onb: null }, o || {}));
    PEOPLE.forEach(([, email]) => [0, 7, 14].forEach((w) => ev(email, 'Weekly onboarding team meeting', w, 9, 10, { onlineMeeting: { joinUrl: joinUrl() } })));
    const K = 'kelechi.nwosu@mtncloud.ng', H = 'halima.sani@mtncloud.ng', C = 'chiamaka.eze@mtncloud.ng';
    ev(K, 'Annual leave', 10, 8, 18, { showAs: 'oof' }); ev(K, 'Design review preparation', 4, 14, 16); ev(K, 'Workshop for another customer', 8, 10, 12, { sensitivity: 'private' });
    ev(H, 'Focus time', 8, 14, 16); ev(H, 'Delivery work for another customer', 9, 10, 13, { sensitivity: 'private' }); ev(H, 'Cutover for another customer', 4, 18, 21, { sensitivity: 'private' }); ev(H, 'Migration wave for another customer', 15, 9, 15, { sensitivity: 'private' });
    ev(C, 'Pipeline review', 11, 11, 12); ev(C, 'Customer review call', 3, 15, 16, { sensitivity: 'private' }); ev(C, 'Order form reviews', 8, 13, 15, { showAs: 'tentative' });
    s.m365 = { tenant: TENANT, down: false, box, log: [], v: 1 };
  }
  const st = () => { const s = M.state(); if (!s.m365) seed(s); return s.m365; };
  const joinUrl = () => 'https://teams.microsoft.com/l/meetup-join/19%3ameeting_' + uid().slice(-12) + '%40thread.v2/0';
  const log = (method, path, note, ok) => { const l = st().log; l.unshift({ at: Date.now(), method, path, note, ok: ok !== false }); if (l.length > 60) l.length = 60; };
  const offline = (what) => { log('GET', what, 'Microsoft 365 did not answer', false); return { ok: false, error: 'Microsoft 365 is not reachable right now, so nothing can be booked. Try again in a few minutes.' }; };
  const box = (email) => st().box[email];

  const status = () => ({ connected: !st().down, tenant: st().tenant, identity: 'Microsoft Entra ID', mode: 'simulated', scopes: SCOPES, timeZone: TZ });
  const setDown = (v) => { st().down = !!v; M.commit(); };
  const workingHours = (email) => (box(email) ? box(email).workingHours : { daysOfWeek: [1, 2, 3, 4, 5], start: 8, end: 18 });
  const people = () => PEOPLE.map(([name, email]) => ({ name, email }));

  // POST /users/{id}/calendar/getSchedule : who is busy, with subjects hidden for private events
  function getSchedule(emails, start, end) {
    if (st().down) return offline('/calendar/getSchedule');
    const value = emails.map((email) => { const b = box(email); return { scheduleId: email, workingHours: workingHours(email), scheduleItems: b ? b.events.filter((x) => x.showAs !== 'free' && x.start < end && x.end > start).map((x) => ({ id: x.id, status: x.showAs, start: x.start, end: x.end, subject: x.sensitivity === 'private' ? 'Busy' : x.subject, sid: x.sid })) : [] }; });
    log('POST', '/users/{id}/calendar/getSchedule', `${emails.length} ${emails.length === 1 ? 'person' : 'people'}`); return { ok: true, value };
  }
  const busyAt = (email, s_, e_) => { const b = box(email); return !!b && b.events.some((x) => x.showAs !== 'free' && x.start < e_ && x.end > s_); };
  const inHours = (email, s_, e_) => { const w = workingHours(email), a = new Date(s_), z = new Date(e_ - 60000), hh = (d) => d.getHours() + d.getMinutes() / 60; return w.daysOfWeek.includes(a.getDay()) && w.daysOfWeek.includes(z.getDay()) && hh(a) >= w.start && hh(z) < w.end; };

  // POST /me/findMeetingTimes : slots inside the given time slots where everyone is free. activityDomain 'work' keeps to working hours.
  function findMeetingTimes(o) {
    if (st().down) return offline('/me/findMeetingTimes');
    const dur = o.durationMin * 60000, out = [], from = Math.max(o.minStart || 0, Date.now());
    (o.timeslots || []).slice().sort((a, b) => a.start - b.start).forEach((ts) => { for (let t = Math.max(ts.start, Math.ceil(from / 1800000) * 1800000); t + dur <= ts.end && out.length < (o.max || 40); t += 1800000) { if (o.attendees.some((e) => busyAt(e, t, t + dur))) continue; if (o.activityDomain !== 'unrestricted' && o.attendees.some((e) => !inHours(e, t, t + dur))) continue; out.push({ start: t, end: t + dur, confidence: 100, attendeeAvailability: o.attendees.map((e) => ({ attendee: e, availability: 'free' })) }); } });
    log('POST', '/me/findMeetingTimes', `${o.attendees.length} attendees, ${o.durationMin} min, ${out.length} suggestion${out.length === 1 ? '' : 's'}`); return { ok: true, meetingTimeSuggestions: out };
  }

  // POST /users/{id}/events with isOnlineMeeting: creates the event on every internal attendee's calendar and invites the customer by email
  function createEvent(o) {
    if (st().down) return offline('/events');
    const ev = { id: 'AAMk' + uid().slice(-10), subject: o.subject, start: o.start, end: o.end, showAs: 'busy', sensitivity: 'normal', organizer: o.organizer, attendees: o.attendees, onlineMeeting: o.teams ? { joinUrl: joinUrl() } : null, sid: o.sid || null, onb: o.onb || null, iCalUId: 'ical-' + uid().slice(-8) };
    o.attendees.filter((x) => !x.external && box(x.email)).forEach((x) => box(x.email).events.push(Object.assign({}, ev)));
    const ext = o.attendees.filter((x) => x.external).map((x) => x.email);
    log('POST', '/users/{id}/events', `${o.subject}${o.teams ? ', Teams meeting' : ''}${ext.length ? ', invited ' + ext.join(', ') : ''}`);
    return { ok: true, event: Object.assign({ webLink: 'https://outlook.office.com/calendar/item/' + ev.id }, ev) };
  }
  function deleteEvent(id) {
    if (st().down) return offline('/events/{id}'); let n = 0;
    Object.values(st().box).forEach((b) => { const k = b.events.length; b.events = b.events.filter((x) => x.id !== id); n += k - b.events.length; });
    log('DELETE', '/events/{id}', n ? 'Cancelled, the customer was notified' : 'Not found'); return { ok: true };
  }
  // GET /users/{id}/calendarView : what one person's calendar shows. Others' private events show as Busy.
  function calendarView(email, start, end, viewer) {
    if (st().down) return offline('/calendarView'); const b = box(email); if (!b) return { ok: true, value: [] };
    const mine = viewer === email; log('GET', '/users/{id}/calendarView', b.name);
    return { ok: true, value: b.events.filter((x) => x.start < end && x.end > start).map((x) => Object.assign({}, x, { subject: x.sensitivity === 'private' && !mine ? 'Busy' : x.subject })).sort((a, c) => a.start - c.start) };
  }
  window.M365 = { status, setDown, workingHours, people, getSchedule, findMeetingTimes, createEvent, deleteEvent, calendarView, log: () => st().log, TENANT, TZ, SCOPES };
})();
