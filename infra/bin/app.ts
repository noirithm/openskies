import * as path from "path";
import * as cdk from "aws-cdk-lib";
import { ClearWindowStack } from "../lib/stack";

// Reads OPENAQ_API_KEY from backend/.env (git-ignored). Without it the stack deploys in mock mode.
try {
  process.loadEnvFile(path.join(__dirname, "../../backend/.env"));
} catch {
  /* no .env file: fine */
}

const app = new cdk.App();
new ClearWindowStack(app, "ClearWindowStack", {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: process.env.CDK_DEFAULT_REGION ?? "ap-southeast-2",
  },
});
