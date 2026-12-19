// The integration suite runs the compiled build in .integration-test-build. tsc keeps the "@/..." path aliases
// verbatim in emitted require() calls (e.g. lib/payfor.js requires "@/lib/locales"), and Node cannot resolve them.
// Import this module before any module that uses the alias: it maps "@/x" onto the compiled build root.
import path from "node:path";
import Module from "node:module";

const buildRoot = path.resolve(__dirname, "../../..");
const loader = Module as unknown as {
  _resolveFilename: (request: string, ...rest: unknown[]) => string;
};
const originalResolve = loader._resolveFilename;

loader._resolveFilename = function resolveWithPathAlias(request: string, ...rest: unknown[]): string {
  if (request.startsWith("@/")) request = path.join(buildRoot, request.slice(2));
  return originalResolve.call(Module, request, ...rest);
};
