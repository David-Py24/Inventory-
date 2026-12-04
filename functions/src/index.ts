import { onRequest } from 'firebase-functions/v2/https';
import { createCloudBackupApp } from '../../server/cloudBackupApp.js';

const app = createCloudBackupApp();

export const api = onRequest(
  {
    region: 'us-central1',
    maxInstances: 5,
  },
  app
);
