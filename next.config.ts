import { withSentryConfig } from "@sentry/nextjs/config";
import { serwistNextConfig } from "./next.config.base";

export default withSentryConfig(serwistNextConfig, {
  org: process.env['SENTRY_ORG'],
  project: process.env['SENTRY_PROJECT'],
  silent: !process.env['CI'],
  widenClientFileUpload: true,
});
