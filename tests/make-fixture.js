// Builds a saved state with the OLD code (copied before the fixes), for the migration test.
const H = require('./harness'); const fs = require('fs');
const OLD = process.argv[2];
const w = H.win(H.STAFF, OLD); const S = w.Staff, A = w.MTN.A;
w.Sup && w.Sup.ensure && w.Sup.ensure();
w.Comms && w.Comms.st();
S.demoAs('aisha.bello@mtncloud.ng');
S.setRoles('grace.akpan@mtncloud.ng', ['l1', 'insights'], 'Aisha Bello');       // a hand-given central role
S.setUserApps('dayo.cole@mtncloud.ng', ['billing'], 'Aisha Bello');              // an exception app
S.setAppRoles('desk', 'chidi.okafor@mtncloud.ng', ['l2'], 'Aisha Bello');        // a role given inside an app
S.setAppAttr('desk', 'chidi.okafor@mtncloud.ng', 'group', 'ecs', 'Aisha Bello');
S.demoAs('kemi.shittu@mtncloud.ng'); S.requestRole('auditor', 8, 'covering audit');
S.demoAs('aisha.bello@mtncloud.ng'); S.decideRequest(S.D().requests[0].id, true, 8, '', 'Aisha Bello');
S.demoAs('zainab.musa@mtncloud.ng'); S.requestRole('commsauth', 4, 'launch notice');  // left pending
A.enter('kunle.ajayi@deltashield.ng'); const a = w.MTN.me(); A.invite(a, { email: 'new.hire@deltashield.ng', name: 'New Hire', roleId: 'finance' });
const st = H.persist(w);
fs.writeFileSync(__dirname + '/fixtures/v7-before-fixes.json', st[H.KEY]);
console.log('fixture bytes', st[H.KEY].length, 'errors', JSON.stringify(H.errors));
process.exit(0);
