import { withSentryConfig } from "@sentry/nextjs/config";
import { serwistNextConfig } from "./next.config.base";

const isProduction = process.env.NODE_ENV === "production";

export default isProduction
  ? withSentryConfig(serwistNextConfig, {
      org: process.env['SENTRY_ORG'],
      project: process.env['SENTRY_PROJECT'],
      silent: !process.env['CI'],
      widenClientFileUpload: true,
    })
  : serwistNextConfig;
