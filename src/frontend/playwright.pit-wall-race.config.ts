import {defineConfig} from '@playwright/test';
import {emulatorLifecycle,common,frontend,api} from './playwright.runtime';
const server=api(true);
export default defineConfig({...common,testDir:'tests/pit-wall-race',workers:1,timeout:120000,webServer:[
 {...emulatorLifecycle,command:'node ../../tools/auth-emulator/node_modules/firebase-tools/lib/bin/firebase.js emulators:start --only auth,firestore --project demo-f1game --config ../../tools/auth-emulator/firebase.pit-wall.json --non-interactive',url:'http://127.0.0.1:23109',reuseExistingServer:false,timeout:180000},
 {...server,env:{...server.env,F1_CONTROLLED_CLOCK:'1',F1_OPENING_DISRUPTION_FIXTURE:'race',Wakeups__Mode:'manual',Firebase__ProjectId:'demo-f1game',Firebase__EmulatorUrl:'http://127.0.0.1:23109',Persistence__ProjectId:'demo-f1game',FIRESTORE_EMULATOR_HOST:'127.0.0.1:23100',FIREBASE_AUTH_EMULATOR_HOST:'127.0.0.1:23109'}},frontend]});
