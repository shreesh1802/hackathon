import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyAD1txOEW66W9_ruiYjZNQcTZ2K2f9Ptbw",
  authDomain: "hackathon-1828.firebaseapp.com",
  projectId: "hackathon-1828",
  storageBucket: "hackathon-1828.firebasestorage.app",
  messagingSenderId: "476621761160",
  appId: "1:476621761160:web:1e493a2971d9ccbf84cd3d",
  measurementId: "G-K05BM58WH3"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const provider = new GoogleAuthProvider();
export const db = getFirestore(app);