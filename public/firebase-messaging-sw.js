// Config is passed from the app via ?c=<json> (served by /api/config from FIREBASE_WEB_CONFIG)
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js','https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js');
try{ firebase.initializeApp(JSON.parse(new URL(self.location).searchParams.get('c')));
firebase.messaging().onBackgroundMessage(p=>self.registration.showNotification(p.notification.title,{body:p.notification.body})); }catch(e){}
