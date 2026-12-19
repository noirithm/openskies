import * as path from "path";
import { CfnOutput, Duration, RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
import * as apigw from "aws-cdk-lib/aws-apigatewayv2";
import { HttpLambdaIntegration } from "aws-cdk-lib/aws-apigatewayv2-integrations";
import * as dynamodb from "aws-cdk-lib/aws-dynamodb";
import * as lambda from "aws-cdk-lib/aws-lambda";
import { NodejsFunction } from "aws-cdk-lib/aws-lambda-nodejs";
import * as logs from "aws-cdk-lib/aws-logs";
import { Construct } from "constructs";

const REPO_ROOT = path.join(__dirname, "../..");
const BACKEND = path.join(REPO_ROOT, "backend");

export class ClearWindowStack extends Stack {
  constructor(scope: Construct, id: string, props?: StackProps) {
    super(scope, id, props);

    // Single table: PK + SK, on-demand billing. Hackathon stack, so it is safe to destroy.
    const table = new dynamodb.Table(this, "Table", {
      partitionKey: { name: "PK", type: dynamodb.AttributeType.STRING },
      sortKey: { name: "SK", type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: RemovalPolicy.DESTROY,
    });

    // esbuild bundles each handler together with ../shared (no Docker needed).
    const makeFn = (name: string, file: string, timeoutSec = 10) =>
      new NodejsFunction(this, name, {
        entry: path.join(BACKEND, "src/handlers", file),
        handler: "handler",
        runtime: lambda.Runtime.NODEJS_24_X,
        architecture: lambda.Architecture.ARM_64,
        memorySize: 256,
        timeout: Duration.seconds(timeoutSec),
        projectRoot: BACKEND,
        depsLockFilePath: path.join(BACKEND, "package-lock.json"),
        environment: { TABLE_NAME: table.tableName, DATA_SOURCE: "mock" },
        logGroup: new logs.LogGroup(this, `${name}Logs`, {
          retention: logs.RetentionDays.ONE_WEEK,
          removalPolicy: RemovalPolicy.DESTROY,
        }),
        bundling: {
          minify: true,
          sourceMap: true,
          tsconfig: path.join(BACKEND, "tsconfig.json"),
        },
      });

    const groundsFn = makeFn("GroundsFn", "grounds.ts");
    const rankFn = makeFn("RankFn", "rank.ts");
    const refreshFn = makeFn("RefreshFn", "refresh.ts", 30);

    table.grantReadData(groundsFn);
    table.grantReadData(rankFn);
    table.grantReadWriteData(refreshFn);

    // HTTP API. No auth for the MVP, so CORS is open to any origin.
    const api = new apigw.HttpApi(this, "Api", {
      apiName: "clearwindow-api",
      corsPreflight: {
        allowOrigins: ["*"],
        allowMethods: [apigw.CorsHttpMethod.GET, apigw.CorsHttpMethod.POST, apigw.CorsHttpMethod.OPTIONS],
        allowHeaders: ["Content-Type"],
        maxAge: Duration.days(1),
      },
    });

    api.addRoutes({
      path: "/grounds",
      methods: [apigw.HttpMethod.GET],
      integration: new HttpLambdaIntegration("GroundsIntegration", groundsFn),
    });
    api.addRoutes({
      path: "/rank",
      methods: [apigw.HttpMethod.GET],
      integration: new HttpLambdaIntegration("RankIntegration", rankFn),
    });
    api.addRoutes({
      path: "/refresh",
      methods: [apigw.HttpMethod.POST],
      integration: new HttpLambdaIntegration("RefreshIntegration", refreshFn),
    });

    // Throttling protects the free tier: 10 req/s overall; /refresh also has a 5-minute cooldown in the handler.
    const stage = api.defaultStage?.node.defaultChild as apigw.CfnStage;
    stage.defaultRouteSettings = { throttlingBurstLimit: 20, throttlingRateLimit: 10 };

    new CfnOutput(this, "ApiUrl", { value: api.apiEndpoint });
    new CfnOutput(this, "TableName", { value: table.tableName });
    new CfnOutput(this, "Region", { value: this.region });
  }
}
