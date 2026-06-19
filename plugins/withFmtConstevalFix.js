// Config plugin: patch fmt's base.h after pod install so React Native 0.79's
// bundled fmt 11.0.2 compiles under Xcode 26+. The header ignores -DFMT_USE_CONSTEVAL=0
// and auto-enables consteval; we rewrite the detection branch instead.
const { withDangerousMod } = require("@expo/config-plugins");
const fs = require("fs");
const path = require("path");

const PATCH = `
    # --- fmt consteval workaround (added by withFmtConstevalFix) ---
    fmt_base = File.join(installer.sandbox.root, 'fmt', 'include', 'fmt', 'base.h')
    if File.exist?(fmt_base)
      content = File.read(fmt_base)
      unless content.include?('Xcode 26 workaround')
        patched = content.gsub(
          /^(#elif defined\\(__cpp_consteval\\)\\n#\\s*define FMT_USE_CONSTEVAL) 1/,
          "// Xcode 26 workaround: disable consteval\\n\\\\1 0"
        )
        if patched != content
          File.chmod(0644, fmt_base)
          File.write(fmt_base, patched)
        end
      end
    end
`;

module.exports = function withFmtConstevalFix(config) {
  return withDangerousMod(config, [
    "ios",
    async (cfg) => {
      const podfilePath = path.join(cfg.modRequest.platformProjectRoot, "Podfile");
      let contents = fs.readFileSync(podfilePath, "utf8");

      const oldPatch =
        /    # --- fmt consteval workaround \(added by withFmtConstevalFix\) ---[\s\S]*?(?=\n    react_native_post_install)/;

      if (oldPatch.test(contents)) {
        contents = contents.replace(oldPatch, PATCH.trimEnd());
      } else if (!contents.includes("Xcode 26 workaround")) {
        contents = contents.replace(
          /(post_install do \|installer\|\n)/,
          `$1${PATCH}\n`
        );
      }

      fs.writeFileSync(podfilePath, contents);
      return cfg;
    },
  ]);
};
