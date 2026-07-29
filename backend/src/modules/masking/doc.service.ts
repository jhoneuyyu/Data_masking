import path from "path";
import { ParserService } from "./parser.service";
import { DetectionService } from "./detection.service";
import { TokenMasker } from "./tokenMasker";
import { ExportService } from "./export.service";
import { AppError } from "../../utils/appError";
import logger from "../../utils/logger";

export interface DocPreviewResult {
  is_unstructured: true;
  file_type: "doc";
  preview_text: string;
  detected_entities: Array<{
    entity_type: string;
    value: string;
    confidence: number;
    location: string;
    source: string;
  }>;
}

export class DocService {
  private parser = new ParserService();
  private detector = new DetectionService();
  private exportService = new ExportService();

  public isSupported(ext: string): boolean {
    return [".docx", ".doc"].includes(ext.toLowerCase());
  }

  public async preview(filePath: string, originalName?: string): Promise<DocPreviewResult> {
    const ext = path.extname(originalName || filePath).toLowerCase();
    if (!this.isSupported(ext)) {
      throw new AppError(`Unsupported Word Document file type: ${ext}`, 400);
    }

    const records = await this.parser.parse(filePath, originalName);
    const fullText = records.map((r) => r.value).join("\n");
    const previewText =
      fullText.length > 2000 ? fullText.slice(0, 2000) + "..." : fullText;

    const sampleRecords = records.slice(0, 80);
    const detected = this.detector.detect(sampleRecords);

    return {
      is_unstructured: true,
      file_type: "doc",
      preview_text: previewText,
      detected_entities: detected.map((e) => ({
        entity_type: e.entity_type,
        value: e.value,
        confidence: e.confidence,
        location: e.location || "",
        source: e.source || "nlp",
      })),
    };
  }

  public async mask(
    filePath: string,
    outputPath: string,
    options: {
      originalName?: string;
      organizationId?: string;
    } = {}
  ): Promise<string> {
    const tm = new TokenMasker();
    const orgId = options.organizationId || "";

    const records = await this.parser.parse(filePath, options.originalName);
    const entities = this.detector.detect(records);
    const maskedEntities = await tm.maskEntities(entities, orgId);

    await this.exportService.export(filePath, maskedEntities, outputPath, {}, tm, false);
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
    const tm = new TokenMasker();
    const unmaskMap = await tm.buildUnmaskMap(
      options.organizationId || "",
      options.mapping || {}
    );

    const maskedEntities = Object.entries(unmaskMap).map(([token, original]) => ({
      value: token,
      masked_value: original,
    }));

    if (maskedEntities.length === 0) {
      logger.warn("Doc Unmask: no token mappings found in DB or mapping file");
    }

    await this.exportService.export(
      filePath,
      maskedEntities,
      outputPath,
      {},
      tm,
      true
    );

    return outputPath;
  }
}

export const docService = new DocService();
