// This file configures the initialization of Sentry on the server.
// The config you add here will be used whenever the server handles a request.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import * as Sentry from "@sentry/nextjs";

Sentry.init({
  dsn: process.env.SENTRY_DSN,

  // Set environment
  environment: process.env.NODE_ENV || 'development',

  // Define how likely traces are sampled. Adjust this value in production, or use tracesSampler for greater control.
  tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.1 : 1.0,

  // Sample rate for profiling
  profilesSampleRate: process.env.NODE_ENV === 'production' ? 0.1 : 1.0,

  // Enable logs to be sent to Sentry
  enableLogs: true,

  // Enable sending user PII (Personally Identifiable Information)
  // https://docs.sentry.io/platforms/javascript/guides/nextjs/configuration/options/#sendDefaultPii
  sendDefaultPii: false, // Set to false for privacy

  // Configure integrations
  integrations: [
    // MongoDB integration for better database error tracking
    Sentry.mongooseIntegration(),
    // HTTP integration for request tracking
    Sentry.httpIntegration(),
  ],

  // Before sending to Sentry, filter out sensitive data
  beforeSend(event, hint) {
    // Remove sensitive data from error messages
    if (event.request) {
      // Remove authorization headers
      if (event.request.headers) {
        delete event.request.headers['authorization'];
        delete event.request.headers['cookie'];
      }
      // Remove passwords from request data
      if (event.request.data) {
        if (typeof event.request.data === 'object') {
          const data = event.request.data as any;
          delete data.password;
          delete data.passwordHash;
          delete data.token;
          delete data.otp;
        }
      }
    }

    // Add custom context
    if (event.contexts) {
      event.contexts.app = {
        name: 'IPNOTEC',
        version: process.env.npm_package_version || '1.0.0',
      };
    }

    return event;
  },

  // Ignore specific errors
  ignoreErrors: [
    // Browser extensions
    'top.GLOBALS',
    'fb_xd_fragment',
    // Random plugins/extensions
    'Can\'t find variable: ZiteReader',
    'jigsaw is not defined',
    // Network errors that are not actionable
    'NetworkError',
    'Network request failed',
  ],
});
