// Google Apps Script: sends the confirmation codes from your own Gmail (about 100 a day, free).
// Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
// Keep the address it gives you private: it goes in MAIL_URL on Render.
function doPost(e) {
  var b = JSON.parse(e.postData.contents);
  if (!/^[A-Za-z0-9._+-]{1,64}@(gmail|googlemail)\.com$/i.test(b.to) || !/^\d{6}$/.test(b.code)) return ContentService.createTextOutput('no');
  MailApp.sendEmail({
    to: b.to,
    name: 'Ronda',
    subject: b.code + ' هو الكود ديالك فروندا',
    body: 'الكود ديالك: ' + b.code + '\n\nكتبو فاللعبة. صالح 10 دقايق.\nإلا ما طلبتيهش، ما دير والو.'
  });
  return ContentService.createTextOutput('ok');
}
// Run this one once from the editor to give the permission.
function allow() { Logger.log(MailApp.getRemainingDailyQuota()); }
