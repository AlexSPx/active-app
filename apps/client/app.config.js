const appDropBuildNumber = process.env.APPDROP_BUILD_NUMBER
const maestroTestBuild = process.env.MAESTRO_TEST_BUILD === '1'
const { execFileSync } = require('node:child_process')

const coachReportFirebaseProjectId = (
  process.env.EXPO_PUBLIC_COACH_REPORT_FIREBASE_PROJECT_ID ?? 'activeaicoach-61fbf'
).trim()
execFileSync(process.execPath, [require.resolve('../../coach/scripts/gate.mjs'), 'local'], {
  stdio: ['ignore', 2, 2],
})

export default {
  expo: {
    name: 'Active Next',
    slug: 'active-next',
    version: '2.3.1',
    orientation: 'portrait',
    scheme: 'activenext',
    userInterfaceStyle: 'automatic',
    splash: {
      image: './assets/icons/splash-icon-light.png',
      resizeMode: 'contain',
      backgroundColor: '#faf7fc',
    },
    assetBundlePatterns: ['**/*'],
    ios: {
      ...(appDropBuildNumber ? { buildNumber: appDropBuildNumber } : {}),
      bundleIdentifier: 'com.alexspx.activenext',
      supportsTablet: true,
      icon: {
        dark: './assets/icons/ios-dark.png',
        light: './assets/icons/ios-light.png',
        tinted: './assets/icons/ios-tinted.png',
      },
      infoPlist: {
        ITSAppUsesNonExemptEncryption: false,
      },
    },
    android: {
      // googleServicesFile: process.env.GOOGLE_SERVICES_JSON ?? './google-services.json',
      adaptiveIcon: {
        foregroundImage: './assets/icons/adaptive-icon.png',
        monochromeImage: './assets/icons/adaptive-icon.png',
        backgroundColor: '#000000',
      },
      package: 'com.alexspx.activenext',
      predictiveBackGestureEnabled: true,
      permissions: ['POST_NOTIFICATIONS', 'VIBRATE', 'android.permission.SCHEDULE_EXACT_ALARM'],
      blockedPermissions: [
        'android.permission.READ_MEDIA_IMAGES',
        'android.permission.READ_MEDIA_VIDEO',
        'android.permission.READ_MEDIA_VISUAL_USER_SELECTED',
      ],
    },
    web: {
      bundler: 'metro',
      output: 'static',
      favicon: './assets/icons/adaptive-icon.png',
      name: 'Active Next',
      shortName: 'Active',
      description: 'Active Next - Your personal activity companion',
      themeColor: '#FAF7FC',
      backgroundColor: '#FAF7FC',
    },
    plugins: [
      'expo-sqlite',
      'expo-build-properties',
      ['llama.rn', { enableEntitlements: false, enableOpenCLAndHexagon: false }],
      // Dangerous mods run in reverse order; customize the generated widget provider last.
      './plugins/with-today-plan-widget',
      [
        'expo-widgets',
        {
          enableAndroid: true,
          widgets: [
            {
              name: 'TodayPlan',
              displayName: "Today's Plan",
              description: 'See your training plan for today.',
              ios: {
                supportedFamilies: ['systemSmall', 'systemMedium'],
                contentMarginsDisabled: true,
                initialLayout: './features/training/widgets/TodayPlanWidget.tsx',
              },
              android: {
                minWidth: 250,
                minHeight: 110,
                targetCellWidth: 4,
                targetCellHeight: 2,
                initialLayout: './features/training/widgets/TodayPlanWidget.android.tsx',
              },
            },
          ],
        },
      ],
      [
        'expo-secure-store',
        {
          configureAndroidBackup: false,
        },
      ],
      './plugins/with-backup-exclusions',
      'expo-router',
      [
        'expo-font',
        {
          fonts: [
            './assets/fonts/DM-Sans-Regular.ttf',
            './assets/fonts/DM-Sans-Medium.ttf',
            './assets/fonts/DM-Sans-SemiBold.ttf',
          ],
        },
      ],
      [
        'expo-notifications',
        {
          useExactAlarm: true,
        },
      ],
      './plugins/with-exact-alarm-permission',
      [
        'expo-splash-screen',
        {
          image: './assets/icons/splash-icon-light.png',
          imageWidth: 200,
          resizeMode: 'contain',
          backgroundColor: '#faf7fc',
          dark: {
            image: './assets/icons/splash-icon-dark.png',
            backgroundColor: '#211927',
          },
        },
      ],
      'expo-web-browser',
      'expo-localization',
      '@react-native-community/datetimepicker',
      'expo-image',
      [
        'expo-camera',
        {
          cameraPermission:
            'Allow Active Next to take a background photo for your workout share card.',
          microphonePermission: false,
          recordAudioAndroid: false,
          barcodeScannerEnabled: false,
        },
      ],
      [
        'expo-image-picker',
        {
          photosPermission:
            'Allow Active Next to choose a background photo for your workout share card.',
          cameraPermission:
            'Allow Active Next to take a background photo for your workout share card.',
          microphonePermission: false,
        },
      ],
      [
        'expo-media-library',
        {
          photosPermission: false,
          savePhotosPermission:
            'Allow Active Next to save your workout share card to your photo library.',
          isAccessMediaLocationEnabled: false,
          granularPermissions: [],
        },
      ],
      'expo-status-bar',
    ],
    experiments: {
      typedRoutes: true,
      reactCompiler: true,
    },
    extra: {
      coachReportFirebaseProjectId,
      router: {},
      eas: {
        projectId: '8dee9569-7b46-47df-b72f-21833f59e85c',
      },
    },
    updates: {
      ...(maestroTestBuild || appDropBuildNumber ? { enabled: false } : {}),
      url: 'https://u.expo.dev/8dee9569-7b46-47df-b72f-21833f59e85c',
    },
    runtimeVersion: {
      policy: 'appVersion',
    },
  },
}
