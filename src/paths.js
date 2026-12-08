import path from "node:path";

/** Normalize Windows/Linux paths to lowercase, forward-slash, dot-segment-free form. */
export function normalizePath(p) {
  let s = String(p ?? "").trim().replaceAll("\\", "/");
  s = s.replace(/^[a-zA-Z]:(?=\/)/, "");          // drop Windows drive letter
  s = s.replace(/^\/mnt\/[a-zA-Z](?=\/)/, "");     // WSL mount prefix
  return path.posix.normalize(s).toLowerCase();
}

/** Configured entries like "payments/" match a whole path segment, not a substring ("repayments/"). */
export function pathIsSensitive(candidate, configuredPaths = []) {
  const segments = normalizePath(candidate).split("/").filter(Boolean);
  return configuredPaths.some((cfg) => {
    const want = normalizePath(cfg).split("/").filter(Boolean);
    if (!want.length) return false;
    for (let i = 0; i + want.length <= segments.length; i++) {
      if (want.every((w, j) => segments[i + j] === w)) return true;
    }
    return false;
  });
}

/** Free text (task prompts, bash commands): split into path-like tokens and test each. */
export function textMentionsSensitivePath(text, configuredPaths = []) {
  return String(text ?? "").split(/[\s"'`=:,;()<>|]+/).some((tok) => tok && pathIsSensitive(tok, configuredPaths));
}
