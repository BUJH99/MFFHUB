import { getOption } from './cli/arguments';
import { runNpm, projectEnv } from './cli/runtime';
import { commandClean } from './cli/clean';
import { commandAlliance, commandBoard, commandCatalog, commandContent, commandMe, commandOps, commandTier, opsHelp } from './cli/ops/commands';
import { commandDeploy } from './cli/ops/deploy';
import {
  commandDoctor,
  commandDev,
  commandCheck,
  commandSync,
  commandStudio,
  commandData,
  commandDb,
  commandTest,
  commandOpen,
  commandMobile,
  commandMap,
  printHelp,
} from './cli/commands';

async function main(): Promise<number> {
  const [rawCommand, ...args] = process.argv.slice(2);
  const command = rawCommand ?? "help";

  if (["help", "-h", "--help"].includes(command)) {
    printHelp();
    return 0;
  }

  if (command === "doctor" || command === "status") {
    return commandDoctor(args);
  }
  if (command === "dev") {
    return commandDev(args);
  }
  if (command === "install") {
    return runNpm(["install"]);
  }
  if (command === "build") {
    return runNpm(["run", "build"]);
  }
  if (command === "start") {
    const port = getOption(args, ["--port", "-p"]);
    return port
      ? runNpm(["run", "start", "-w", "@mff-data-hub/web", "--", "-p", port], { env: projectEnv() })
      : runNpm(["run", "start"], { env: projectEnv() });
  }
  if (command === "typecheck") {
    return runNpm(["run", "typecheck"]);
  }
  if (command === "lint") {
    return runNpm(["run", "lint"]);
  }
  if (command === "check") {
    return commandCheck(args);
  }
  if (command === "sync") {
    return commandSync(args);
  }
  if (command === "studio") return commandStudio(args);
  if (command === "data") {
    return commandData(args);
  }
  if (command === "db") {
    return commandDb(args);
  }
  if (command === "test") {
    return commandTest(args);
  }
  if (command === "open") {
    return commandOpen(args);
  }
  if (command === "ios") {
    const [subcommand = "note"] = args;
    return commandMobile([subcommand]);
  }
  if (command === "mobile") {
    return commandMobile(args);
  }
  if (command === "clean") {
    return commandClean(args);
  }
  if (command === "map" || command === "routes") {
    return commandMap(args);
  }
  const operations: Record<string, (args: string[]) => number | Promise<number>> = {
    tier: commandTier, alliance: commandAlliance, content: commandContent, me: commandMe,
    board: commandBoard, ops: commandOps, catalog: commandCatalog, deploy: commandDeploy,
  };
  if (operations[command]) {
    return operations[command](args);
  }
  if (command === "help-ops") {
    console.log(opsHelp);
    return 0;
  }

  console.error(`[mff] Unknown command "${command}". Run "mff help".`);
  return 1;
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
