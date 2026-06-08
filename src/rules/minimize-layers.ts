import { DockerfileAST, LintRule, LintViolation, Severity } from "../parser";

/**
 * Rule: minimize-layers
 * Detects opportunities to reduce Docker image layers.
 *
 * Multiple RUN instructions that could be combined increase image size
 * and build time due to extra intermediate layers.
 */
export const minimizeLayersRule: LintRule = {
  name: "minimize-layers",
  description: "Combine consecutive RUN instructions to reduce image layers",
  severity: "info" as Severity,

  check(ast: DockerfileAST): LintViolation[] {
    const violations: LintViolation[] = [];
    const runIndices: number[] = [];

    // Find all RUN instruction indices
    for (let i = 0; i < ast.instructions.length; i++) {
      if (ast.instructions[i].keyword === "RUN") {
        runIndices.push(i);
      }
    }

    // Find consecutive RUN instructions (not separated by other instructions)
    let streakStart = 0;
    for (let i = 1; i <= runIndices.length; i++) {
      const isConsecutive =
        i < runIndices.length &&
        runIndices[i] === runIndices[i - 1] + 1;

      if (!isConsecutive) {
        const streakLength = i - streakStart;
        if (streakLength >= 3) {
          const firstLine = ast.instructions[runIndices[streakStart]].line;
          violations.push({
            rule: this.name,
            severity: this.severity,
            message: `${streakLength} consecutive RUN instructions could be combined into one`,
            line: firstLine,
            suggestion:
              "Combine with `&&` and use `\\` for line breaks:\n" +
              "  RUN command1 && \\\n" +
              "      command2 && \\\n" +
              "      command3",
          });
        }
        streakStart = i;
      }
    }

    // Also flag apt-get update without install in same layer
    for (const inst of ast.instructions) {
      if (inst.keyword !== "RUN") continue;

      const hasUpdate = /\bapt(?:-get)?\s+update\b/.test(inst.args);
      const hasInstall = /\bapt(?:-get)?\s+install\b/.test(inst.args);

      if (hasUpdate && !hasInstall) {
        violations.push({
          rule: this.name,
          severity: "warning",
          message: "`apt-get update` in its own layer — will be cached and may install stale packages",
          line: inst.line,
          suggestion: "Combine `apt-get update && apt-get install` in a single RUN instruction",
        });
      }
    }

    // Flag unnecessary cleanup omission
    for (const inst of ast.instructions) {
      if (inst.keyword !== "RUN") continue;

      const hasAptInstall = /\bapt(?:-get)?\s+install\b/.test(inst.args);
      const hasCleanup =
        /rm\s+.*\/var\/lib\/apt\/lists/.test(inst.args) ||
        /apt-get\s+clean/.test(inst.args);

      if (hasAptInstall && !hasCleanup) {
        violations.push({
          rule: this.name,
          severity: "info",
          message: "Missing apt cache cleanup after package installation",
          line: inst.line,
          suggestion: "Add `&& rm -rf /var/lib/apt/lists/*` to reduce image size",
        });
      }
    }

    return violations;
  },
};
