import { spawn } from "node:child_process";
import { access, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { customerIssues, CUSTOMER_RANGES, CUSTOMER_SCHEMA } from "./customer-schema";
import type { BuildInput, BuildResult, CadModel, CustomerParams, ParamIssue, ValidationResult } from "./types";
import { REVIEW_LABEL } from "./types";
import { fingerStrain, v3cFlags, v3cIssues } from "./v3c-check";

const CAD_ROOT = path.join(process.cwd(), "cad");
const BUILDER = path.join(CAD_ROOT, "v3C", "build_request.py");

const REQUIRED_SOURCES = [
  "v3C/build_v3C.py",
  "v3C/build_request.py",
  "v3/build_v3.py",
  "v3B/build_v3B.py",
  "v3C/heelhitch_v3C_params.json",
];

let toolchainCache: Promise<string | null> | undefined;

function runPython(args: string[], timeoutMs: number): Promise<{ code: number; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn("python3", args, { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    child.stderr.on("data", (chunk: Buffer) => {
      if (stderr.length < 4000) stderr += chunk.toString("utf8");
    });
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error("timeout"));
    }, timeoutMs);
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code: code ?? 1, stderr });
    });
  });
}

async function missingSources(): Promise<string[]> {
  const missing: string[] = [];
  for (const relative of REQUIRED_SOURCES) {
    try {
      await access(path.join(CAD_ROOT, relative));
    } catch {
      missing.push(relative);
    }
  }
  return missing;
}

/** Null when this server can rebuild the base model. Otherwise the exact blocker. */
export function cadBlocker(): Promise<string | null> {
  toolchainCache ??= detectBlocker();
  return toolchainCache;
}

async function detectBlocker(): Promise<string | null> {
  const missing = await missingSources();
  if (missing.length) {
    return `The v3C CAD sources are not installed (${missing.join(", ")}).`;
  }
  try {
    const probe = await runPython(["-c", "import cadquery, shapely, PIL, numpy"], 30000);
    if (probe.code !== 0) {
      return "Python is present, but CadQuery and its native OpenCascade libraries are not importable on this server.";
    }
  } catch {
    return "This server cannot start Python, so the CadQuery HeelHitch builder cannot run here.";
  }
  return null;
}

function validate(input: CustomerParams): ValidationResult {
  const issues = [...customerIssues(input), ...v3cIssues(input)];
  const flags = v3cFlags(input);
  if (issues.length) return { ok: false, issues, flags };
  const strain =
    typeof input.collarDiameterMm === "number" && typeof input.collarThicknessMm === "number"
      ? fingerStrain(input.collarDiameterMm, input.collarThicknessMm)
      : null;
  return { ok: true, params: input, flags, strain };
}

async function build(input: BuildInput): Promise<BuildResult> {
  const checked = validate(input);
  if (!checked.ok) return { ok: false, modelId: "v3c", blocked: false, issues: checked.issues, flags: checked.flags };

  const blocker = await cadBlocker();
  if (blocker) {
    return {
      ok: false,
      modelId: "v3c",
      blocked: true,
      flags: checked.flags,
      issues: [{ key: "model", message: `${blocker} The measurements and uploads can be saved for an offline build.` }],
    };
  }

  const dir = await mkdtemp(path.join(tmpdir(), "heelhitch-cad-"));
  try {
    const requestPath = path.join(dir, "request.json");
    const outDir = path.join(dir, "out");
    let logoPath = "";
    if (input.logoBytes && input.logoBytes.length) {
      logoPath = path.join(dir, "logo-upload");
      await writeFile(logoPath, input.logoBytes);
    }
    await writeFile(
      requestPath,
      JSON.stringify({
        collarDiameterMm: checked.params.collarDiameterMm,
        collarThicknessMm: checked.params.collarThicknessMm,
        engravingText: checked.params.engravingText || "",
        logoPath,
      }),
    );
    const ran = await runPython([BUILDER, requestPath, outDir], 120000);
    const resultRaw = await readFile(path.join(outDir, "result.json"), "utf8").catch(() => "");
    const result = resultRaw ? (JSON.parse(resultRaw) as { ok?: boolean; issues?: string[]; strain?: number }) : null;
    if (!result?.ok) {
      const issues: ParamIssue[] = (result?.issues ?? ["The HeelHitch builder did not produce a file."]).map((message) => ({
        key: "model",
        message,
      }));
      return { ok: false, modelId: "v3c", blocked: ran.code !== 2, issues, flags: checked.flags };
    }
    const stl = await readFile(path.join(outDir, "heelhitch_custom.stl"));
    const step = await readFile(path.join(outDir, "heelhitch_custom.step"));
    if (stl.length < 1000 || step.length < 1000) {
      return {
        ok: false,
        modelId: "v3c",
        blocked: false,
        flags: checked.flags,
        issues: [{ key: "model", message: "The builder wrote an empty file. No file was kept." }],
      };
    }
    return {
      ok: true,
      modelId: "v3c",
      stl,
      step,
      strain: typeof result.strain === "number" ? result.strain : checked.strain,
      flags: checked.flags,
      reviewLabel: REVIEW_LABEL,
    };
  } catch {
    return {
      ok: false,
      modelId: "v3c",
      blocked: true,
      flags: checked.flags,
      issues: [{ key: "model", message: "The HeelHitch builder stopped before a file was written." }],
    };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export const v3cModel: CadModel = {
  id: "v3c",
  label: "HeelHitch v3C",
  schema: CUSTOMER_SCHEMA,
  ranges: CUSTOMER_RANGES,
  validate,
  build,
};
