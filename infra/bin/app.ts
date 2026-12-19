import * as cdk from "aws-cdk-lib";
import { ClearWindowStack } from "../lib/stack";

const app = new cdk.App();
new ClearWindowStack(app, "ClearWindowStack", {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: process.env.CDK_DEFAULT_REGION ?? "ap-south-1",
  },
});
