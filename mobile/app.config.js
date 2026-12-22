const appJson = require("./app.json");

const targets = require("../halo-apps.json");
const id = process.env.EXPO_PUBLIC_HALO_APP || "customer";
if (!Object.hasOwn(targets, id)) throw new Error("Unknown Halo app");
const target = targets[id];
const backgroundColor = { customer: "#252525", salon: "#173e34", platform: "#16243c" }[id];
const mark = "./assets/" + id + "-mark.png";
const extra = { ...appJson.expo.extra };
const android = { ...appJson.expo.android, package: target.package };
if (id !== "customer") {
  const prefix = "HALO_" + id.toUpperCase();
  const projectId = process.env[prefix + "_EAS_PROJECT_ID"];
  delete extra.eas;
  if (projectId === appJson.expo.extra.eas.projectId ||
      (projectId && process.env.HALO_SALON_EAS_PROJECT_ID === process.env.HALO_PLATFORM_EAS_PROJECT_ID))
    throw new Error("Each Halo app needs its own EAS project ID");
  if (projectId) extra.eas = { projectId };
  delete android.googleServicesFile;
  if (process.env[prefix + "_GOOGLE_SERVICES_FILE"])
    android.googleServicesFile = process.env[prefix + "_GOOGLE_SERVICES_FILE"];
}
const profile = process.env.EAS_BUILD_PROFILE;
if (["production", ...Object.keys(targets)].includes(profile)) {
  if (id !== (profile === "production" ? "customer" : profile))
    throw new Error("The build profile and app identity must match");
  if (process.env.EAS_BUILD === "true" && !extra.eas?.projectId)
    throw new Error("Configure the EAS project ID for " + target.name);
  if (process.env.EXPO_PUBLIC_DEMO_MODE === "true")
    throw new Error("Disable demo mode before building a release");
  for (const key of ["EXPO_PUBLIC_API_URL", "EXPO_PUBLIC_WEB_APP_URL"]) {
    let url;
    try { url = new URL(process.env[key]); } catch { /* invalid URLs fail below */ }
    if (!url || url.protocol !== "https:" || url.username || url.password ||
        url.search || url.hash || !url.hostname.includes(".") ||
        /(^|\.)(localhost|local)$|^(127\.|10\.|0\.|192\.168\.|169\.254\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(url.hostname))
      throw new Error(`${key} must be a public HTTPS URL for production builds`);
  }
}

module.exports = {
  ...appJson.expo,
  name: target.name,
  icon: "./assets/" + id + "-icon.png",
  splash: { ...appJson.expo.splash, image: mark, backgroundColor },
  scheme: target.scheme,
  slug: target.slug,
  extra,
  ios: { ...appJson.expo.ios, bundleIdentifier: target.package },
  android: {
    ...android,
    adaptiveIcon: { foregroundImage: mark, monochromeImage: mark, backgroundColor },
    permissions: appJson.expo.android.permissions.filter(permission => permission !== "android.permission.RECORD_AUDIO"),
    blockedPermissions: [
      "android.permission.RECORD_AUDIO",
      ...(id === "customer" ? [] : ["android.permission.ACCESS_COARSE_LOCATION", "android.permission.ACCESS_FINE_LOCATION"]),
      ...(id !== "platform" ? [] : ["android.permission.CAMERA", "android.permission.READ_EXTERNAL_STORAGE", "android.permission.WRITE_EXTERNAL_STORAGE", "android.permission.READ_MEDIA_IMAGES"]),
    ],
  },
  plugins: [
    ...(id==="customer" && process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ? [["@react-native-google-signin/google-signin",{iosUrlScheme:process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID.split(".").reverse().join(".")}]] : []),
    ...appJson.expo.plugins.filter(plugin => {
      const name = Array.isArray(plugin) ? plugin[0] : plugin;
      return name !== "react-native-maps" && name !== "expo-image-picker" && (id === "customer" || name !== "expo-location");
    }),
    ["expo-image-picker", {
      photosPermission: id !== "platform" && "Select photos for salon services and consultations.",
      cameraPermission: id !== "platform" && "Take a photo for a salon consultation.",
      microphonePermission: false,
    }],
  ],
};
