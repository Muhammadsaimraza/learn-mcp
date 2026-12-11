import fs from "node:fs";
import path from "node:path";

const target = path.resolve("node_modules/zod/v4/classic/schemas.js");
let src = fs.readFileSync(target, "utf8");

const marker = "// PATCH_ZOD_CUSTOM_GUARD";
if (!src.includes(marker)) {
  const original = `export function custom(fn, _params) {
    return core._custom(ZodCustom, fn ?? (() => true), _params);
}`;
  const replacement = `${marker}
function __ensureZodCustom() {
    if (typeof ZodCustom === "function") return ZodCustom;
    const CustomCtor = core.$constructor("ZodCustom", (inst, def) => {
        core.$ZodCheck?.init?.(inst, def);
        core.$ZodType?.init?.(inst, def);
        inst._zod.parse = (payload) => payload;
        inst._zod.check = (payload) => {
            const r = def.fn(payload.value);
            if (r instanceof Promise) {
                return r.then((res) => {
                    if (!res) {
                        payload.issues.push({
                            code: "custom",
                            input: payload.value,
                            inst: CustomCtor,
                            path: [...(def.path ?? [])],
                        });
                    }
                });
            }
            if (!r) {
                payload.issues.push({
                    code: "custom",
                    input: payload.value,
                    inst: CustomCtor,
                    path: [...(def.path ?? [])],
                });
            }
        };
    });
    return CustomCtor;
}
export function custom(fn, _params) {
    return core._custom(__ensureZodCustom(), fn ?? (() => true), _params);
}`;

  if (!src.includes(original)) {
    throw new Error("Could not find exact custom() block in schemas.js");
  }
  src = src.replace(original, replacement);
  fs.writeFileSync(target, src, "utf8");
  console.log("Patched node_modules/zod/v4/classic/schemas.js successfully.");
} else {
  console.log("Already patched.");
}
