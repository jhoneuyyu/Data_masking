import fs from "fs";
import path from "path";
import { AppError } from "../../utils/appError";
import logger from "../../utils/logger";

export interface StirlingReplacement {
  original: string;   // PII value to redact
  replacement: string; // token to show instead (stored in mask_map for unmask)
}

export class StirlingService {
  private get baseUrl(): string {
    return (process.env.STIRLING_PDF_URL ?? "http://localhost:8090").replace(/\/$/, "");
  }

  private get redactEndpoint(): string {
    return `${this.baseUrl}/api/v1/security/auto-redact`;
  }

  private get headers(): Record<string, string> {
    const headers: Record<string, string> = {};
    if (process.env.STIRLING_API_KEY) {
      headers["X-API-KEY"] = process.env.STIRLING_API_KEY;
    }
    return headers;
  }

  /**
   * Sends the PDF to Stirling-PDF's auto-redact endpoint.
   * Each `original` term is whiteboxed/redacted in the output PDF.
   */
  async redact(
    sourcePath: string,
    outputPath: string,
    replacements: StirlingReplacement[]
  ): Promise<string> {
    if (replacements.length === 0) {
      fs.copyFileSync(sourcePath, outputPath);
      return outputPath;
    }

    const fileBytes = fs.readFileSync(sourcePath);
    const filename  = path.basename(sourcePath);

    const form = new FormData();
    form.append(
      "fileInput",
      new Blob([fileBytes], { type: "application/pdf" }),
      filename
    );
    form.append("listOfText", replacements.map((r) => r.original).join("\n"));
    form.append("useRegex",         "false");
    form.append("wholeWordSearch",  "false");
    form.append("redactColor",      "#FFFFFF");
    form.append("customPadding",    "2");
    form.append("convertPDFToImage","false");

    logger.info(
      `StirlingService: redacting ${replacements.length} terms in "${filename}" → ${this.redactEndpoint}`
    );

    let resp: Response;
    try {
      resp = await fetch(this.redactEndpoint, {
        method: "POST",
        headers: this.headers,
        body: form,
      });
    } catch (err: any) {
      throw new AppError(
        `Stirling-PDF unreachable at ${this.baseUrl}. (${err.message})`,
        502
      );
    }

    if (!resp.ok) {
      const body = await resp.text().catch(() => "");
      throw new AppError(
        `Stirling-PDF auto-redact failed [${resp.status}]: ${body}`,
        502
      );
    }

    const buf = Buffer.from(await resp.arrayBuffer());
    fs.writeFileSync(outputPath, buf);
    logger.info(`StirlingService: redacted PDF saved → ${outputPath}`);
    return outputPath;
  }

  /** Health check — returns true if Stirling-PDF is reachable */
  async isHealthy(): Promise<boolean> {
    try {
      const r = await fetch(`${this.baseUrl}/api/v1/info/status`, {
        method: "GET",
        headers: this.headers,
      });
      return r.ok;
    } catch {
      return false;
    }
  }
}

export const stirlingService = new StirlingService();
