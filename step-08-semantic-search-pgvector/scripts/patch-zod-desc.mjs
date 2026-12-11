import fs from "node:fs";
import path from "node:path";

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.name.endsWith(".js")) {
      let src = fs.readFileSync(full, "utf8");
      const target = "_zodDesc.value = new Internals(def);";
      const marker = "// PATCH_ZOD_DESC_GUARD";
      if (src.includes(target) && !src.includes(marker)) {
        const replacement = `${marker}
      const __desc = typeof _zodDesc !== "undefined" && _zodDesc
        ? _zodDesc
        : { value: void 0, writable: true, enumerable: false, configurable: true };
      __desc.value = new Internals(def);
      try {
        Object.defineProperty(inst, "_zod", __desc);
      } finally {
        __desc.value = void 0;
      }
      if (false) {
        _zodDesc.value = new Internals(def);`;
        src = src.replace(
          `_zodDesc.value = new Internals(def);
      try {
        Object.defineProperty(inst, "_zod", _zodDesc);
      } finally {
        _zodDesc.value = void 0;
      }`,
          `${replacement}
      }`
        );
        fs.writeFileSync(full, src, "utf8");
        console.log("Patched:", full);
      }
    }
  }
}

walk(path.resolve("node_modules/zod"));
