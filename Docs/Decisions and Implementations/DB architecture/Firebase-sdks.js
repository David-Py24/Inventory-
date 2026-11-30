// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
    apiKey: "AIzaSyBpdUYxR6B0xDdVS8HrOzx0BuaL34jCwXY",
    authDomain: "tallyledger-8d0e7.firebaseapp.com",
    projectId: "tallyledger-8d0e7",
    storageBucket: "tallyledger-8d0e7.firebasestorage.app",
    messagingSenderId: "1001731177126",
    appId: "1:1001731177126:web:0da9671161f9a388fd5267",
    measurementId: "G-QQ5DZ5CZM8"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);