import { DockerfileAST, LintRule, LintViolation, Severity } from "../parser";

/**
 * Rule: pinned-versions
 * Detects unpinned package installations and base images.
 *
 * Using `latest` or unpinned versions leads to non-reproducible builds
 * and potential supply chain attacks.
 */
export const pinnedVersionsRule: LintRule = {
  name: "pinned-versions",
  description: "Pin base image tags and package versions for reproducible builds",
  severity: "warning" as Severity,

  check(ast: DockerfileAST): LintViolation[] {
    const violations: LintViolation[] = [];

    for (const inst of ast.instructions) {
      // Check FROM instructions for unpinned images
      if (inst.keyword === "FROM") {
        const image = extractImageRef(inst.args);
        if (image && !isPinnedImage(image)) {
          violations.push({
            rule: this.name,
            severity: "error",
            message: `Base image \`${image}\` is not pinned to a specific version tag`,
            line: inst.line,
            suggestion: `Use a specific version tag, e.g., \`${image}:1.2.3\` or pin by digest: \`${image}@sha256:abc...\``,
          });
        }
      }

      // Check RUN instructions for unpinned package installs
      if (inst.keyword === "RUN") {
        const pkgViolations = checkPackageManager(inst.args, inst.line, this.name);
        violations.push(...pkgViolations);
      }
    }

    return violations;
  },
};

function extractImageRef(args: string): string | null {
  // Remove flags like --platform=...
  const cleaned = args.replace(/--\w[\w-]*=\S+\s*/g, "").trim();
  const parts = cleaned.split(/\s+/);
  return parts[0] || null;
}

function isPinnedImage(image: string): boolean {
  // Images with :latest or no tag at all are unpinned
  if (image === "scratch") return true; // scratch is special
  if (image.includes("@sha256:")) return true; // digest-pinned
  if (!image.includes(":")) return false; // no tag = :latest
  const tag = image.split(":").pop();
  if (tag === "latest") return false;
  // Version-like tags: 1.2.3, v1.2.3, 1.2, etc.
  return /^\d/.test(tag || "") || /^v\d/.test(tag || "");
}

function checkPackageManager(args: string, line: number, ruleName: string): LintViolation[] {
  const violations: LintViolation[] = [];

  // apt-get install without version pinning
  const aptPattern = /apt(?:-get)?\s+install\b[^;|]*/g;
  let match;
  while ((match = aptPattern.exec(args)) !== null) {
    const cmd = match[0];
    // Skip if packages have =version
    const packages = cmd
      .replace(/apt(?:-get)?\s+install\s+(-\S+\s+)*/, "")
      .trim()
      .split(/\s+/)
      .filter((p) => p && !p.startsWith("-"));

    const unpinned = packages.filter((p) => !p.includes("="));
    if (unpinned.length > 0 && unpinned.length === packages.length) {
      violations.push({
        rule: ruleName,
        severity: "warning",
        message: `${unpinned.length} apt package(s) installed without version pinning`,
        line,
        suggestion: `Pin versions: apt-get install package=1.2.3`,
      });
    }
  }

  // npm install without --save-exact
  const npmPattern = /npm\s+install\b[^;|]*/g;
  while ((match = npmPattern.exec(args)) !== null) {
    const cmd = match[0];
    if (!cmd.includes("--save-exact") && !cmd.includes("-E")) {
      violations.push({
        rule: ruleName,
        severity: "warning",
        message: "npm install without `--save-exact` may lead to non-deterministic builds",
        line,
        suggestion: "Use `npm install --save-exact` or pin versions in package-lock.json",
      });
    }
  }

  // pip install without ==
  const pipPattern = /pip\s+install\b[^;|]*/g;
  while ((match = pipPattern.exec(args)) !== null) {
    const cmd = match[0];
    const packages = cmd
      .replace(/pip\s+install\s+(-\S+\s+)*/, "")
      .trim()
      .split(/\s+/)
      .filter((p) => p && !p.startsWith("-") && !p.startsWith("http"));

    const unpinned = packages.filter((p) => !p.includes("=="));
    if (unpinned.length > 0 && unpinned.length === packages.length) {
      violations.push({
        rule: ruleName,
        severity: "warning",
        message: `${unpinned.length} pip package(s) installed without version pinning`,
        line,
        suggestion: "Pin versions: pip install package==1.2.3",
      });
    }
  }

  return violations;
}
