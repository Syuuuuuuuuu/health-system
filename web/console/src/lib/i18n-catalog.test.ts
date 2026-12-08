import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import ts from "typescript";

import zh from "./zh-CN.json";

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const name = path.join(dir, entry.name);
    return entry.isDirectory() ? files(name) : [name];
  });
}

it("translates every literal UI message and preserves interpolation placeholders", () => {
  const missing = new Set<string>();
  for (const file of files(path.resolve("src")).filter((f) => /\.tsx?$/.test(f) && !f.includes(".test."))) {
    const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
    const visit = (node: ts.Node) => {
      if (ts.isCallExpression(node) && node.expression.getText(source) === "translate") {
        const message = node.arguments[0];
        if (message && ts.isStringLiteral(message) && !Object.hasOwn(zh, message.text)) missing.add(message.text);
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  expect([...missing].sort()).toEqual([]);
  const slots = (message: string) => [...new Set(message.match(/\{\d+\}/g) ?? [])].sort();
  for (const [english, chinese] of Object.entries(zh)) {
    expect(chinese.trim(), english).not.toBe("");
    expect(slots(chinese), english).toEqual(slots(english));
  }
});
