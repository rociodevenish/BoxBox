import {defineConfig} from '@playwright/test';
import {emulatorLifecycle,common,frontend,api} from './playwright.runtime';
const server=api(true);
// The production build is served so load sizes match what a household screen downloads.
export default defineConfig({...common,testDir:'tests/presentation-evidence',workers:1,timeout:600000,webServer:[
 {...emulatorLifecycle,command:'node ../../tools/auth-emulator/node_modules/firebase-tools/lib/bin/firebase.js emulators:start --only auth,firestore --project demo-f1game --config ../../tools/auth-emulator/firebase.presentation-evidence.json --non-interactive',url:'http://127.0.0.1:23209',reuseExistingServer:false,timeout:180000},
 {...server,env:{...server.env,F1_CONTROLLED_CLOCK:'1',Wakeups__Mode:'manual',Firebase__ProjectId:'demo-f1game',Firebase__EmulatorUrl:'http://127.0.0.1:23209',Persistence__ProjectId:'demo-f1game',FIRESTORE_EMULATOR_HOST:'127.0.0.1:23200',FIREBASE_AUTH_EMULATOR_HOST:'127.0.0.1:23209'}},
 {...frontend,command:frontend.command+' --configuration production',timeout:240000}]});
