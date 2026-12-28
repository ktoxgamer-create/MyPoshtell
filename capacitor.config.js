// scripts/build-apk.ts sets VITE_APP=admin while it builds the admin app.
const admin = process.env.VITE_APP === 'admin';

/** @type {import('@capacitor/cli').CapacitorConfig} */
export default {
  appId: admin ? 'com.myposhtell.admin' : 'com.myposhtell.gatepass',
  appName: admin ? 'MyPoshtell Admin' : 'MyPoshtell',
  webDir: 'web/dist',
  backgroundColor: '#F5F7FA',
  server: { androidScheme: 'https' },
  android: {
    allowMixedContent: true,
    // Push notifications are for the admin app only, so the other app doesn't contain them at all.
    includePlugins: admin ? ['@capacitor/push-notifications'] : [],
  },
  plugins: {
    SystemBars: { style: 'LIGHT' },
    // Also show a notification while the app is open.
    PushNotifications: { presentationOptions: ['alert', 'sound'] },
  },
};
