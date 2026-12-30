// Google Apps Script: sends the confirmation codes from your own Gmail (about 100 a day, free)
// and keeps each player's results (room for a few hundred players).
// First time: Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
// To update: Deploy > Manage deployments > pencil > Version: New version. The address must stay the same.
// Keep that address private: it goes in MAIL_URL on Render.
function doPost(e) {
  var b = JSON.parse(e.postData.contents);
  if (b.op) return json({ add: add, get: function () { return read(b.id); }, all: all, save: save }[b.op](b));
  if (!/^[A-Za-z0-9._+-]{1,64}@(gmail|googlemail)\.com$/i.test(b.to) || !/^\d{6}$/.test(b.code)) return ContentService.createTextOutput('no');
  MailApp.sendEmail({
    to: b.to,
    name: 'Ronda',
    subject: b.code + ' هو الكود ديالك فروندا',
    body: 'الكود ديالك: ' + b.code + '\n\nكتبو فاللعبة. صالح 10 دقايق.\nإلا ما طلبتيهش، ما دير والو.'
  });
  return ContentService.createTextOutput('ok');
}
function json(o) { return ContentService.createTextOutput(JSON.stringify(o)); }
function read(id) {
  if (!/^[0-9a-f]{20}$/.test(id)) throw new Error('id');
  var s = PropertiesService.getScriptProperties().getProperty(id);
  return s ? JSON.parse(s) : { w: 0, l: 0, pts: 0, last: [] };
}
// Everything kept under a prefix, and a general way to write, so that new features need no new version of this script.
function all(b) {
  var p = PropertiesService.getScriptProperties().getProperties(), o = {};
  for (var k in p) if (k.indexOf(b.prefix) === 0) o[k] = p[k];
  return o;
}
function save(b) {
  for (var k in b.items) if (!/^[a-z]:[0-9a-z]{1,40}$/.test(k) || String(b.items[k]).length > 8500) throw new Error('item');
  PropertiesService.getScriptProperties().setProperties(b.items);
  return 'ok';
}
function add(b) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var s = read(b.id), m = b.match;
    if (s.last.some(function (x) { return x[0] === m[0]; })) return s; // already counted
    if (m[2]) s.w++; else s.l++;
    s.pts += m[7];
    s.last = [m].concat(s.last).slice(0, 10);
    PropertiesService.getScriptProperties().setProperty(b.id, JSON.stringify(s));
    return s;
  } finally { lock.releaseLock(); }
}
// Run this one once from the editor to give the permission.
function allow() { Logger.log(MailApp.getRemainingDailyQuota()); }
