import { DockerfileAST, LintRule, LintViolation, Severity } from "../parser";

/**
 * Rule: no-sudo
 * Detects use of `sudo` in RUN instructions.
 *
 * Running commands as root via sudo in containers is a security anti-pattern.
 * Containers should use USER directive or run as non-root by default.
 */
export const noSudoRule: LintRule = {
  name: "no-sudo",
  description: "Avoid using `sudo` in Dockerfiles — use USER directive instead",
  severity: "warning" as Severity,

  check(ast: DockerfileAST): LintViolation[] {
    const violations: LintViolation[] = [];

    for (const inst of ast.instructions) {
      if (inst.keyword !== "RUN") continue;

      // Check for sudo in various forms
      const sudoPatterns = [
        /\bsudo\s+/,           // sudo command
        /\bsudo\b/,            // standalone sudo
      ];

      for (const pattern of sudoPatterns) {
        if (pattern.test(inst.args)) {
          violations.push({
            rule: this.name,
            severity: this.severity,
            message: "Avoid using `sudo` in RUN instructions",
            line: inst.line,
            suggestion:
              "Use the USER directive to switch to a non-root user, or " +
              "install packages in a build stage and copy artifacts to the final image",
          });
          break; // One violation per instruction
        }
      }
    }

    return violations;
  },
};
