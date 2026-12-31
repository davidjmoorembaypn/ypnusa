// Questions at the keyboard. Private values are never shown on the screen.
import readline from "node:readline";
import { Writable } from "node:stream";

export function keyboard() {
  if (!process.stdin.isTTY) throw new Error("Run this in a normal terminal window, so it can ask you questions.");
  return async function ask(question, { hidden = false } = {}) {
    process.stdout.write(`${question}\n> `);
    const output = hidden ? new Writable({ write: (_c, _e, cb) => cb() }) : process.stdout;
    const rl = readline.createInterface({ input: process.stdin, output, terminal: true, historySize: 0 });
    const lines = [];
    const answer = await new Promise((resolve, reject) => {
      let timer;
      rl.on("line", (l) => {
        lines.push(l);
        // Collect the rest of a paste that had line breaks, so it cannot spill into the next question.
        clearTimeout(timer);
        timer = setTimeout(() => resolve(lines.join("\n")), 250);
      });
      rl.on("SIGINT", () => reject(new Error("Stopped. Run the same line again to carry on.")));
      rl.on("close", () => setTimeout(() => reject(new Error("Stopped. Run the same line again to carry on.")), 300));
    }).finally(() => rl.close());
    if (hidden) process.stdout.write(answer.trim() ? "(received, hidden)\n" : "(skipped)\n");
    return answer;
  };
}
