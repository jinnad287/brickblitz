// ============================================================================
//  Firebase Configuration for BrickBlitz Online Mode & Community
//  Firebase Web App config from Firebase Console -> Project Settings -> Your apps.
// ============================================================================

export const firebaseConfig = {
  apiKey: "AIzaSyAU_fbtyjCmKz1dMZj-c-yhFRqN5i1_ocQ",
  authDomain: "brickblitz-game.firebaseapp.com",
  projectId: "brickblitz-game",
  storageBucket: "brickblitz-game.firebasestorage.app",
  messagingSenderId: "1065188019075",
  appId: "1:1065188019075:web:1fdbf0b6d98cc13f1ec4b6",
};

export function isFirebaseConfigured() {
  return Boolean(
    firebaseConfig.apiKey &&
    firebaseConfig.projectId &&
    firebaseConfig.appId
  );
}
