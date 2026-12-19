const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

const projectRoot = process.cwd();
const srcRoot = path.join(projectRoot, "src");

const origResolveFilename = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  let resolvedReq = request;
  if (request.startsWith("@/")) {
    resolvedReq = path.join(srcRoot, request.slice(2));
  }
  try {
    return origResolveFilename.call(this, resolvedReq, parent, isMain, options);
  } catch (err) {
    if (!path.extname(resolvedReq)) {
      for (const ext of [".ts", ".tsx", "/index.ts", "/index.tsx"]) {
        const candidate = resolvedReq + ext;
        if (fs.existsSync(candidate)) {
          return candidate;
        }
      }
    }
    throw err;
  }
};

require.extensions[".ts"] = function (module, filename) {
  const source = fs.readFileSync(filename, "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
      moduleResolution: ts.ModuleResolutionKind.Node10,
    },
    fileName: filename,
  });
  module._compile(outputText, filename);
};

const target = path.resolve(projectRoot, process.argv[2]);
require(target);
