// A thin wrapper around the AWS command line tool that is already in CloudShell.
import { execFile } from "node:child_process";

export function awsCli(region) {
  const run = (args, input, { text = false } = {}) =>
    new Promise((resolve, reject) => {
      const child = execFile("aws", [...args, "--region", region, "--output", "json", "--no-cli-pager"], { maxBuffer: 32 * 1024 * 1024 }, (err, stdout, stderr) => {
        if (err) {
          const e = new Error(`AWS: ${String(stderr || err.code).trim().slice(0, 600)}`);
          e.code = /\((\w+)\)/.exec(stderr)?.[1];
          return reject(e);
        }
        resolve(text ? stdout : stdout.trim() ? JSON.parse(stdout) : {});
      });
      child.stdin.on("error", () => {});
      child.stdin.end(input ?? "");
    });

  return {
    run,
    account: async () => (await run(["sts", "get-caller-identity"])).Account,
    /** Names only. Values are never read here. */
    async parameterNames(path) {
      const filters = JSON.stringify([{ Key: "Path", Option: "OneLevel", Values: [path.replace(/\/$/, "")] }]);
      const r = await run(["ssm", "describe-parameters", "--parameter-filters", filters]);
      return (r.Parameters ?? []).map((p) => p.Name);
    },
    async readParameter(name) {
      try {
        return (await run(["ssm", "get-parameter", "--name", name, "--with-decryption"])).Parameter.Value;
      } catch (e) {
        if (e.code === "ParameterNotFound") return null;
        throw e;
      }
    },
    // The value goes in through standard input, so it never shows up in the process list.
    putParameter: (name, value, { secret = true, overwrite = false } = {}) =>
      run(
        ["ssm", "put-parameter", "--cli-input-json", "file:///dev/stdin"],
        JSON.stringify({ Name: name, Value: value, Type: secret ? "SecureString" : "String", Overwrite: overwrite }),
      ),
  };
}
