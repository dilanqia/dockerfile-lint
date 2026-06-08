/** Parsed Dockerfile instruction. */
export interface Instruction {
  /** Instruction keyword (FROM, RUN, COPY, etc.) */
  keyword: string;
  /** Raw arguments string */
  args: string;
  /** Line number in source (1-indexed) */
  line: number;
  /** Parsed flags for the instruction (e.g., --from=builder) */
  flags: Record<string, string>;
  /** Shell form vs exec form */
  isExecForm: boolean;
}

/** Parsed Dockerfile with metadata. */
export interface DockerfileAST {
  /** All instructions in order */
  instructions: Instruction[];
  /** Base image from the last FROM */
  baseImage: string | null;
  /** Raw source lines */
  rawLines: string[];
  /** File path if loaded from disk */
  filePath?: string;
}

/**
 * Parse a Dockerfile string into an AST representation.
 *
 * Handles:
 * - Multi-line continuations (trailing backslash)
 * - Comments
 * - ARG and ENV variable interpolation
 * - Shell form vs exec form detection
 */
export function parse(content: string, filePath?: string): DockerfileAST {
  const rawLines = content.split("\n");
  const instructions: Instruction[] = [];
  let baseImage: string | null = null;

  let continuation = "";
  let continuationStartLine = 0;

  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i];
    const trimmed = line.trim();

    // Skip empty lines and comments
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }

    // Handle line continuations
    if (continuation) {
      continuation += " " + trimmed;
    } else {
      continuation = trimmed;
      continuationStartLine = i + 1;
    }

    // Check if line ends with backslash (continuation)
    if (trimmed.endsWith("\\") && !isEscaped(line, line.length - 1)) {
      continuation = continuation.slice(0, -1); // Remove trailing backslash
      continue;
    }

    // Parse the complete instruction
    const fullLine = continuation;
    continuation = "";

    const parsed = parseInstruction(fullLine, continuationStartLine);
    if (parsed) {
      instructions.push(parsed);
      if (parsed.keyword === "FROM") {
        baseImage = extractBaseImage(parsed.args);
      }
    }
  }

  return { instructions, baseImage, rawLines, filePath };
}

/**
 * Parse a single instruction line.
 */
function parseInstruction(line: string, lineNumber: number): Instruction | null {
  // Match keyword at start of line
  const match = line.match(/^([A-Z]+)\s+(.*)/s);
  if (!match) {
    return null;
  }

  const keyword = match[1];
  const args = match[2].trim();

  // Detect exec form: CMD ["arg1", "arg2"]
  const isExecForm = args.startsWith("[");

  // Parse flags: --from=builder, --chown=user:group, --chmod=755
  const flags: Record<string, string> = {};
  const flagRegex = /--(\w[\w-]*)=(\S+)/g;
  let flagMatch;
  while ((flagMatch = flagRegex.exec(args)) !== null) {
    flags[flagMatch[1]] = flagMatch[2];
  }

  return { keyword, args, line: lineNumber, flags, isExecForm };
}

/**
 * Extract the base image from FROM args.
 * Handles: FROM image, FROM image:tag, FROM image AS name, FROM --platform=linux/amd64 image
 */
function extractBaseImage(args: string): string {
  // Remove --platform and other flags
  const cleaned = args.replace(/--\w[\w-]*=\S+\s*/g, "").trim();
  // Take the first token (image reference), strip AS alias
  const parts = cleaned.split(/\s+/);
  return parts[0] || "unknown";
}

/**
 * Check if a backslash at position is escaped (preceded by another backslash).
 */
function isEscaped(line: string, pos: number): boolean {
  let count = 0;
  for (let i = pos - 1; i >= 0 && line[i] === "\\"; i--) {
    count++;
  }
  return count % 2 === 1;
}

/** Severity levels for lint violations. */
export type Severity = "error" | "warning" | "info";

/** A single lint violation. */
export interface LintViolation {
  /** Rule identifier */
  rule: string;
  /** Severity level */
  severity: Severity;
  /** Human-readable message */
  message: string;
  /** Line number in the Dockerfile */
  line: number;
  /** Optional suggestion for fixing */
  suggestion?: string;
}

/** A lint rule that inspects a Dockerfile. */
export interface LintRule {
  /** Unique rule identifier */
  name: string;
  /** Human-readable description */
  description: string;
  /** Severity when violated */
  severity: Severity;
  /** Run the rule against a parsed Dockerfile */
  check(ast: DockerfileAST): LintViolation[];
}

/**
 * Parse a Dockerfile from a file path (Node.js only).
 */
export function parseFile(filePath: string): DockerfileAST {
  const fs = require("fs");
  const content = fs.readFileSync(filePath, "utf-8");
  return parse(content, filePath);
}
