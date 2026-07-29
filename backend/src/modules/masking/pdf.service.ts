import fs from "fs";
import path from "path";
import zlib from "zlib";
import { PDFDocument, PDFRawStream, PDFName } from "pdf-lib";
import { ParserService } from "./parser.service";
import { DetectionService } from "./detection.service";
import { TokenMasker } from "./tokenMasker";
import { stirlingService } from "./stirling.service";
import { AppError } from "../../utils/appError";
import logger from "../../utils/logger";

export interface PdfPreviewResult {
  is_unstructured: true;
  file_type: "pdf";
  preview_text: string;
  detected_entities: Array<{
    entity_type: string;
    value: string;
    confidence: number;
    location: string;
    source: string;
  }>;
}

export class PdfService {
  private parser   = new ParserService();
  private detector = new DetectionService();

  public isSupported(ext: string): boolean {
    return ext.toLowerCase() === ".pdf";
  }

  public async preview(filePath: string, originalName?: string): Promise<PdfPreviewResult> {
    const ext = path.extname(originalName || filePath).toLowerCase();
    if (!this.isSupported(ext)) {
      throw new AppError(`Unsupported PDF file type: ${ext}`, 400);
    }

    const records     = await this.parser.parse(filePath, originalName);
    const fullText    = records.map((r) => r.value).join("\n");
    const previewText = fullText.length > 2000 ? fullText.slice(0, 2000) + "..." : fullText;
    const detected    = this.detector.detect(records.slice(0, 80));

    return {
      is_unstructured:  true,
      file_type:        "pdf",
      preview_text:     previewText,
      detected_entities: detected.map((e) => ({
        entity_type: e.entity_type,
        value:       e.value,
        confidence:  e.confidence,
        location:    e.location || "",
        source:      e.source   || "nlp",
      })),
    };
  }

  public async mask(
    filePath: string,
    outputPath: string,
    options: { originalName?: string; organizationId?: string } = {}
  ): Promise<string> {
    const tm    = new TokenMasker();
    const orgId = options.organizationId || "";

    const records        = await this.parser.parse(filePath, options.originalName);
    const entities       = this.detector.detect(records);
    const maskedEntities = await tm.maskEntities(entities, orgId);

    // Build {original, replacement} list for PDF redaction
    const replacements = maskedEntities
      .filter((e) => e.value && e.masked_value && e.value !== e.masked_value)
      .map((e) => ({ original: String(e.value), replacement: String(e.masked_value) }));

    logger.info(`PdfService.mask: ${replacements.length} replacements to redact via Stirling-PDF`);

    const healthy = await stirlingService.isHealthy();
    if (healthy) {
      await stirlingService.redact(filePath, outputPath, replacements);
    } else {
      logger.info("Stirling-PDF service offline — falling back to native PDF engine");
      await this.nativeReplacePdfText(filePath, outputPath, replacements);
    }
    return outputPath;
  }

  public async unmask(
    filePath: string,
    outputPath: string,
    options: {
      originalName?: string;
      organizationId?: string;
      mapping?: Record<string, string>;
    } = {}
  ): Promise<string> {
    const tm        = new TokenMasker();
    const unmaskMap = await tm.buildUnmaskMap(options.organizationId || "", options.mapping || {});

    // unmaskMap: { token → original }
    const replacements = Object.entries(unmaskMap)
      .filter(([token, original]) => token && original && token !== original)
      .map(([token, original]) => ({ original: token, replacement: original }));

    if (replacements.length === 0) {
      logger.warn("PdfService.unmask: no token mappings found — copying source unchanged");
      fs.copyFileSync(filePath, outputPath);
      return outputPath;
    }

    logger.info(`PdfService.unmask: ${replacements.length} terms to unmask via Stirling-PDF`);

    const healthy = await stirlingService.isHealthy();
    if (healthy) {
      await stirlingService.redact(filePath, outputPath, replacements);
    } else {
      logger.info("Stirling-PDF service offline — falling back to native PDF engine");
      await this.nativeReplacePdfText(filePath, outputPath, replacements);
    }
    return outputPath;
  }



  private async nativeReplacePdfText(
    sourcePath: string,
    outputPath: string,
    replacements: Array<{ original: string; replacement: string }>
  ): Promise<string> {
    if (replacements.length === 0) {
      fs.copyFileSync(sourcePath, outputPath);
      return outputPath;
    }

    const fileBytes = fs.readFileSync(sourcePath);
    const pdfDoc = await PDFDocument.load(fileBytes, { ignoreEncryption: true });

    // Sort by length descending to prevent partial substring match issues
    const sorted = [...replacements].sort((a, b) => b.original.length - a.original.length);
    const objects = pdfDoc.context.enumerateIndirectObjects();

    for (const [ref, obj] of objects) {
      if (obj instanceof PDFRawStream) {
        try {
          const dict = obj.dict;
          const filter = dict.get(PDFName.of("Filter"));
          let streamBytes: Buffer;
          let isFlated = false;

          if (
            filter === PDFName.of("FlateDecode") ||
            (Array.isArray(filter) && filter.includes(PDFName.of("FlateDecode")))
          ) {
            try {
              streamBytes = zlib.unzipSync(Buffer.from(obj.contents));
              isFlated = true;
            } catch {
              streamBytes = Buffer.from(obj.contents);
            }
          } else {
            streamBytes = Buffer.from(obj.contents);
          }

          let contentStr = streamBytes.toString("binary");
          let modified = false;

          for (const { original, replacement } of sorted) {
            if (!original) continue;

            if (contentStr.includes(original)) {
              contentStr = contentStr.split(original).join(replacement);
              modified = true;
            }
          }

          if (modified) {
            const rawBytes = Buffer.from(contentStr, "binary");
            const finalBytes = isFlated ? zlib.deflateSync(rawBytes) : rawBytes;
            const newStream = PDFRawStream.of(dict, finalBytes);
            pdfDoc.context.assign(ref, newStream);
          }
        } catch {
          // ignore stream processing errors on non-text streams
        }
      }
    }


    const savedBytes = await pdfDoc.save();
    fs.writeFileSync(outputPath, savedBytes);
    return outputPath;
  }
}

export const pdfService = new PdfService();

