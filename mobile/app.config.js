const appJson = require("./app.json");

const targets = require("../halo-apps.json");
const id = process.env.EXPO_PUBLIC_HALO_APP || "customer";
if (!Object.hasOwn(targets, id)) throw new Error("Unknown Halo app");
const target = targets[id];
const extra = { ...appJson.expo.extra };
const android = { ...appJson.expo.android, package: target.package };
if (id !== "customer") {
  const prefix = "HALO_" + id.toUpperCase();
  const projectId = process.env[prefix + "_EAS_PROJECT_ID"];
  delete extra.eas;
  if (projectId) extra.eas = { projectId };
  delete android.googleServicesFile;
  if (process.env[prefix + "_GOOGLE_SERVICES_FILE"])
    android.googleServicesFile = process.env[prefix + "_GOOGLE_SERVICES_FILE"];
}
if (["production", ...Object.keys(targets)].includes(process.env.EAS_BUILD_PROFILE)) {
  for (const key of ["EXPO_PUBLIC_API_URL", "EXPO_PUBLIC_WEB_APP_URL"]) {
    const value = process.env[key];
    if (!value || !value.startsWith("https://") || /localhost|127\.0\.0\.1/.test(value))
      throw new Error(`${key} must be a public HTTPS URL for production builds`);
  }
}

module.exports = {
  ...appJson.expo,
  name: target.name,
  scheme: target.scheme,
  slug: target.slug,
  extra,
  ios: { ...appJson.expo.ios, bundleIdentifier: target.package },
  android: {
    ...android,
    permissions: appJson.expo.android.permissions.filter(permission => permission !== "android.permission.RECORD_AUDIO"),
    blockedPermissions: ["android.permission.RECORD_AUDIO"],
  },
  plugins: [
    ...appJson.expo.plugins.filter((plugin) => plugin !== "react-native-maps" && plugin !== "expo-image-picker"),
    ["expo-image-picker", { photosPermission: "Allow Halo to select a photo for your hairstyle consultation.", cameraPermission: "Allow Halo to take a photo for your hairstyle consultation.", microphonePermission: false }],
    // Google Maps native plugin retained for a future billing-enabled build:
    // ["react-native-maps", {
    //   androidGoogleMapsApiKey: process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY || "",
    //   iosGoogleMapsApiKey: process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY || "",
    // }],
  ],
};
