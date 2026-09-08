import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const mobileDir = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const appDir = path.join(mobileDir, "app");
const srcDir = path.join(mobileDir, "src");
const layout = fs.readFileSync(path.join(appDir, "_layout.tsx"), "utf8");

function tsxFiles(directory) {
  const files = [];
  const visit = (directory) => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const fullPath = path.join(directory, entry.name);
      if (entry.isDirectory()) visit(fullPath);
      else if (entry.name.endsWith(".tsx")) files.push(fullPath);
    }
  };
  visit(directory);
  return files;
}

const routeFiles = tsxFiles(appDir);
const sourceFiles = tsxFiles(srcDir);

test("mobile navigator keeps every route inside the safe area", () => {
  assert.match(layout, /SafeAreaProvider/);
  assert.match(layout, /SafeAreaView/);
  assert.match(layout, /<SafeAreaView[\s\S]*<Stack/);
});

test("disabled mobile controls expose disabled accessibility state", () => {
  for (const file of [...routeFiles, ...sourceFiles]) {
    const source = fs.readFileSync(file, "utf8");
    for (const match of source.matchAll(/<Pressable\b([\s\S]*?(?:\n\s*>|>))/g)) {
      if (/\bdisabled\s*=/.test(match[1])) {
        assert.match(match[1], /accessibilityState\s*=/, `${path.relative(appDir, file)} has a disabled Pressable without accessibilityState`);
      }
    }
  }
});

test("every mobile TextInput has an explicit accessibility label", () => {
  for (const file of [...routeFiles, ...sourceFiles]) {
    const source = fs.readFileSync(file, "utf8");
    for (const match of source.matchAll(/<TextInput\b([\s\S]*?\/>)/g)) {
      assert.match(match[1], /accessibilityLabel\s*=/, `${path.relative(appDir, file)} has an unlabeled TextInput`);
    }
  }
});
