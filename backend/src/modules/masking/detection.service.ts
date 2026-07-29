import nlp from "compromise";

export interface DetectedEntity {
  entity_type: string;
  value: string;
  location?: string;
  source_type?: string;
  column?: string;
  confidence: number;
  start?: number;
  end?: number;
  source?: "regex" | "nlp" | "keyword";
}

/**
 * Pure Node.js PII detection — regex + compromise NLP.
 * No spaCy / Presidio / Python dependency.
 */
export class DetectionService {
  private static readonly GSTIN_REGEX = /\b\d{2}[A-Z]{5}\d{4}[A-Z]{1}[A-Z\d]{1}[Z]{1}[A-Z\d]{1}\b/g;
  private static readonly PAN_REGEX = /\b[A-Z]{5}[0-9]{4}[A-Z]{1}\b/g;
  private static readonly TAN_REGEX = /\b[A-Z]{4}[0-9]{5}[A-Z]{1}\b/g;
  private static readonly IFSC_REGEX = /\b[A-Z]{4}0[A-Z0-9]{6}\b/g;
  private static readonly EMAIL_REGEX = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
  // ponytail: tightened phone regex — reject bare number ranges like "4000 - 10000"
  // which are lab reference intervals. Require either +/country-code prefix or
  // Indian-mobile pattern. The second branch requires the match to NOT be
  // preceded/followed by " - " range patterns.
  private static readonly PHONE_REGEX = /\b(?:\+91[- ]?)?[6-9]\d{9}\b|(?<!\d\s*-\s*)\+\d[\d\s-]{7,14}\d(?!\s*-\s*\d)\b/g;
  private static readonly ACCOUNT_REGEX =
    /\b(?:account|a\/c|acc|iban|bank|checking|savings|acc\.?\s*no\.?)[^\n0-9:]*[:\s#]*(\d{9,18})\b/gi;
  private static readonly UPI_REGEX = /\b[a-zA-Z0-9.\-_]{2,}@[a-zA-Z]{2,}\b(?!\.[a-zA-Z])/g;
  private static readonly DATE_REGEX =
    /\b(?:\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}|\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/\s]+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[-/\s,]+\d{2,4})\b/gi;
  private static readonly PASSPORT_REGEX = /\b[A-Z][0-9]{7,8}\b/gi;
  private static readonly DRIVER_LICENSE_REGEX = /\b[A-Z]{2}[0-9]{2}[ -]?[0-9]{11}\b/gi;
  private static readonly SSN_REGEX = /\b\d{3}-\d{2}-\d{4}\b/g;
  private static readonly AADHAAR_REGEX = /\b[2-9]\d{3}[ -]?\d{4}[ -]?\d{4}\b/g;
  private static readonly IP_ADDRESS_REGEX =
    /\b(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\b/g;

  private static readonly INSURANCE_REGEX =
    /\b(?:POLICY|INSURANCE)[-\s]?#?\s?[A-Z0-9-]{6,15}\b|\b(policy number|member id|claim number|policy no)\b/gi;
  private static readonly HEALTH_CONDITION_REGEX =
    /\b(diabetes|hypertension|cancer|asthma|depression|anxiety|arthritis|tuberculosis|covid-19|dementia|obesity|flu|heart disease|hepatitis|anemia|pneumonia|stroke|epilepsy|hiv|aids|malaria|cholesterol|thyroid|migraine)\b/gi;
  private static readonly MEDICAL_RECORD_REGEX =
    /\bMRN[-\s]?#?\s?[A-Z0-9-]{4,12}\b|\b(medical history|test result|laboratory result|blood test|mri scan|x-ray|ct scan|prescription|diagnosed with|treatment plan|lab report|pathology report|biopsy report|specimen|sample id|accession|hemoglobin|platelet|wbc count|rbc count|creatinine|bilirubin|glucose|urine analysis|serum|blood group|hba1c)\b/gi;
  private static readonly DEMOGRAPHIC_REGEX =
    /\b(?:Age|Gender|Ethnicity|Nationality|Race|Religion|Occupation|Sex|DOB|Date of Birth|Marital Status)\s*[:/]\s*[a-zA-Z0-9\s\/.-]+/gi;
  private static readonly IP_KEYWORD_REGEX =
    /\b(patent pending|proprietary info|trade secret|business plan|confidential design|invention disclosure|copyright registration|source code|patent application)\b/gi;
  private static readonly CONFIDENTIAL_REGEX =
    /\b(confidential|strictly confidential|private and confidential|for internal use only|do not distribute|privileged|classified|restricted|not for public|sensitive information|trade secret)\b/gi;

  /**
   * Label-based name extraction: catches "Patient Name: Ravi Kumar",
   * "Referred By: Dr. Sharma", "Employee: John Doe", etc.
   * The capture group grabs the name value after the label.
   */
  private static readonly LABELED_NAME_REGEX =
    /\b(?:patient(?:'?s)?\s*name|referred\s*by|referring\s*doctor|doctor(?:'?s)?\s*name|physician|consultant|clinician|surgeon|pathologist|reporting\s*doctor|collected\s*by|tested\s*by|verified\s*by|authorized\s*by|approved\s*by|prepared\s*by|signed\s*by|employee(?:'?s)?\s*name|candidate(?:'?s)?\s*name|applicant(?:'?s)?\s*name|client(?:'?s)?\s*name|customer(?:'?s)?\s*name|vendor(?:'?s)?\s*name|contact\s*person|guardian(?:'?s)?\s*name|father(?:'?s)?\s*name|mother(?:'?s)?\s*name|spouse(?:'?s)?\s*name|next\s*of\s*kin|emergency\s*contact|beneficiary|nominee|name\s*of\s*(?:patient|person|insured|employee|applicant))\s*[:/]\s*(?:(?:Dr|Mr|Mrs|Ms|Prof|Shri|Smt)\.?\s+)?([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,3})/gi;

  /**
   * Capitalized multi-word heuristic: sequences of 2-3 capitalized words
   * that aren't common English words — likely person/org names in unstructured text.
   */
  private static readonly COMMON_WORDS = new Set([
    // English common words
    "the", "and", "for", "are", "but", "not", "you", "all", "can", "had", "her",
    "was", "one", "our", "out", "day", "get", "has", "him", "his", "how", "its",
    "may", "new", "now", "old", "see", "way", "who", "did", "let", "say", "she",
    "too", "use", "with", "this", "that", "have", "from", "they", "been", "said",
    "each", "which", "their", "will", "other", "about", "many", "then", "them",
    "these", "some", "would", "make", "like", "time", "just", "know", "take",
    "people", "into", "year", "your", "good", "could", "give", "most", "only",
    "over", "such", "also", "back", "after", "work", "first", "well", "even",
    "want", "because", "these", "very", "when", "what", "still", "long",
    // Document/report terms
    "report", "test", "result", "date", "page", "total", "value", "normal",
    "range", "unit", "method", "sample", "type", "status", "reference",
    "department", "section", "laboratory", "hospital", "clinic",
    "information", "details", "interval", "biological", "approved",
    "printed", "collected", "registration", "location", "final",
    // Calendar
    "january", "february", "march", "april", "june", "july", "august",
    "september", "october", "november", "december", "monday", "tuesday",
    "wednesday", "thursday", "friday", "saturday", "sunday",
    // Professional/resume terms
    "present", "partner", "senior", "junior", "manager", "director",
    "summary", "profile", "experience", "education", "skills",
    "project", "company", "organization", "position", "title",
    "india", "limited", "private", "public", "services", "solutions",
    "technologies", "pvt", "ltd",
    // ── Medical / Lab report terms (prevent false PERSON detection) ──
    // Hematology
    "hemoglobin", "hematocrit", "erythrocyte", "sedimentation", "rate",
    "platelet", "count", "morphology", "normochromic", "normocytic",
    "microcytic", "macrocytic", "hypochromic", "hyperchromic",
    "neutrophils", "lymphocytes", "eosinophils", "monocytes", "basophils",
    "reticulocyte", "leukocyte", "thrombocyte",
    // Blood chemistry
    "creatinine", "bilirubin", "glucose", "cholesterol", "triglycerides",
    "albumin", "globulin", "protein", "alkaline", "phosphatase",
    "transaminase", "amylase", "lipase", "urea", "nitrogen",
    "calcium", "potassium", "sodium", "chloride", "phosphorus",
    "magnesium", "iron", "ferritin", "transferrin",
    // Lab/test terms
    "colorimetric", "impedance", "electrical", "calculated", "derived",
    "microscopic", "photometry", "capillary", "analysis", "examination",
    "smear", "peripheral", "differential", "absolute", "complete",
    "blood", "serum", "plasma", "urine", "specimen", "reagent",
    // Report structure
    "pathology", "authenticated", "electronically", "referred",
    "positive", "negative", "detected", "adequate", "shows",
    "parasites", "malarial", "parasite",
    // Measurement units / abbreviations as words
    "interval", "cube", "cell",
  ]);

  private static readonly KEYWORDS_TO_IGNORE = new Set([
    "pan", "tan", "gstin", "ifsc", "ssn", "email", "phone", "upi", "ip",
    "address", "date", "customer", "vendor", "employee", "invoice", "bill",
    "passport", "driver", "license", "insurance", "medical", "record",
    "demographic", "credit", "card", "account", "a/c", "ac", "subject",
    "from", "to", "confidential", "server", "cc", "call", "name", "company",
    // Medical abbreviations that compromise NLP misclassifies as ORG/PERSON
    "rbc", "wbc", "esr", "mcv", "mch", "mchc", "rdw", "mpv", "plt",
    "hba1c", "hb", "pcv", "tlc", "dlc", "abo", "rh",
    "sgpt", "sgot", "ast", "alt", "ldh", "ggt", "bun", "tsh", "fbs", "ppbs",
    "hdl", "ldl", "vldl", "inr", "pt", "aptt", "crp", "hiv", "hcv", "hbsag",
    "edta", "blood", "serum", "urine", "plasma",
    "test", "count", "total", "report", "result", "final", "type",
    "positive", "negative", "normal", "path", "lab",
  ]);

  private static readonly COLUMN_PII_KEYWORDS: Array<{ keyword: string; entity: string }> = [
    { keyword: "customer", entity: "CUSTOMER" },
    { keyword: "vendor", entity: "VENDOR" },
    { keyword: "employee", entity: "EMPLOYEE" },
    { keyword: "email", entity: "EMAIL" },
    { keyword: "phone", entity: "PHONE" },
    { keyword: "mobile", entity: "PHONE" },
    { keyword: "contact", entity: "PHONE" },
    { keyword: "gstin", entity: "GSTIN" },
    { keyword: "gst", entity: "GSTIN" },
    { keyword: "pan", entity: "PAN" },
    { keyword: "tan", entity: "TAN" },
    { keyword: "ifsc", entity: "IFSC" },
    { keyword: "upi", entity: "UPI" },
    { keyword: "ssn", entity: "SSN" },
    { keyword: "passport", entity: "PASSPORT" },
    { keyword: "license", entity: "DRIVER_LICENSE" },
    { keyword: "insurance", entity: "INSURANCE" },
    { keyword: "policy", entity: "INSURANCE" },
    { keyword: "medical", entity: "MEDICAL_RECORD" },
    { keyword: "credit", entity: "CREDIT_CARD" },
    { keyword: "card", entity: "CREDIT_CARD" },
    { keyword: "account", entity: "BANK_ACCOUNT" },
    { keyword: "address", entity: "ADDRESS" },
    { keyword: "location", entity: "ADDRESS" },
    { keyword: "company", entity: "ORGANIZATION" },
    { keyword: "org", entity: "ORGANIZATION" },
    { keyword: "name", entity: "PERSON" },
  ];

  /** Detect PII entities across parsed records (Excel cells / doc lines / PDF lines). */
  public detect(parsedRecords: any[]): DetectedEntity[] {
    const entities: DetectedEntity[] = [];

    for (const record of parsedRecords) {
      const value = String(record.value || "");
      if (!value.trim()) continue;

      // Layer 1: high-precision regex (structured IDs, contact, financial)
      this.matchRegex(value, record, DetectionService.GSTIN_REGEX, "GSTIN", 0.99, entities);
      this.matchRegex(value, record, DetectionService.PAN_REGEX, "PAN", 0.99, entities);
      this.matchRegex(value, record, DetectionService.TAN_REGEX, "TAN", 0.99, entities);
      this.matchRegex(value, record, DetectionService.IFSC_REGEX, "IFSC", 0.98, entities);
      this.matchRegex(value, record, DetectionService.EMAIL_REGEX, "EMAIL", 0.99, entities);
      this.matchRegex(value, record, DetectionService.PHONE_REGEX, "PHONE", 0.95, entities);
      this.matchRegex(value, record, DetectionService.ACCOUNT_REGEX, "BANK_ACCOUNT", 0.85, entities);
      this.matchRegex(value, record, DetectionService.UPI_REGEX, "UPI", 0.9, entities);
      this.matchRegex(value, record, DetectionService.DATE_REGEX, "DATE", 0.9, entities);
      this.matchRegex(value, record, DetectionService.PASSPORT_REGEX, "PASSPORT", 0.95, entities);
      this.matchRegex(value, record, DetectionService.DRIVER_LICENSE_REGEX, "DRIVER_LICENSE", 0.95, entities);
      this.matchRegex(value, record, DetectionService.SSN_REGEX, "SSN", 0.95, entities);
      this.matchRegex(value, record, DetectionService.AADHAAR_REGEX, "GOVT_ID", 0.95, entities);
      this.matchRegex(value, record, DetectionService.IP_ADDRESS_REGEX, "IP_ADDRESS", 0.95, entities);
      this.matchCreditCard(value, record, entities);

      this.matchRegex(value, record, DetectionService.INSURANCE_REGEX, "INSURANCE", 0.8, entities);
      this.matchRegex(value, record, DetectionService.HEALTH_CONDITION_REGEX, "HEALTH_CONDITION", 0.8, entities);
      this.matchRegex(value, record, DetectionService.MEDICAL_RECORD_REGEX, "MEDICAL_RECORD", 0.8, entities);
      this.matchRegex(value, record, DetectionService.DEMOGRAPHIC_REGEX, "DEMOGRAPHIC", 0.8, entities);
      this.matchRegex(value, record, DetectionService.IP_KEYWORD_REGEX, "INTELLECTUAL_PROPERTY", 0.8, entities);
      this.matchRegex(value, record, DetectionService.CONFIDENTIAL_REGEX, "HEADER", 0.9, entities);

      // Layer 1.5: Label-based name extraction & Doctor names
      this.matchLabeledNames(value, record, entities);
      this.matchDoctorNames(value, record, entities);

      // Layer 2: Node.js NLP via compromise
      this.matchNlp(value, record, entities);

      // Layer 2.5: Capitalized multi-word name heuristic (fallback for names compromise misses)
      this.matchCapitalizedNames(value, record, entities);
    }

    return this.deduplicate(this.resolveOverlaps(entities));
  }

  /**
   * Detect entities in free text with offsets (for doc/pdf in-place replacement).
   */
  public detectInText(text: string): DetectedEntity[] {
    if (!text) return [];
    return this.detect([{ value: text, location: "text", source_type: "text" }]);
  }

  /** Suggest column masking strategies for structured Excel/CSV. */
  public suggestColumnStrategies(
    columns: string[],
    sampleRows: Record<string, any>[]
  ): Array<{ name: string; suggested_strategy: string; entity_type?: string }> {
    return columns.map((col) => {
      const colLower = col.toLowerCase();
      let entityType: string | undefined;

      for (const { keyword, entity } of DetectionService.COLUMN_PII_KEYWORDS) {
        if (colLower.includes(keyword)) {
          entityType = entity;
          break;
        }
      }

      if (!entityType && sampleRows.length > 0) {
        const samples = sampleRows
          .map((r) => String(r[col] ?? "").trim())
          .filter(Boolean)
          .slice(0, 10);

        if (samples.length > 0) {
          const hits: Record<string, number> = {};
          for (const sample of samples) {
            const found = this.detectInText(sample);
            for (const ent of found) {
              hits[ent.entity_type] = (hits[ent.entity_type] || 0) + 1;
            }
          }
          let bestType = "";
          let bestCount = 0;
          for (const [type, count] of Object.entries(hits)) {
            if (count > bestCount) {
              bestCount = count;
              bestType = type;
            }
          }
          if (bestCount / samples.length >= 0.2) {
            entityType = bestType;
          }
        }
      }

      const isDateCol =
        colLower.includes("date") ||
        colLower.includes("dob") ||
        colLower.includes("birth");

      return {
        name: col,
        suggested_strategy: entityType ? (isDateCol ? "SHIFT" : "MASK") : "IGNORE",
        entity_type: entityType,
      };
    });
  }

  // ─── NLP layer (compromise) ───────────────────────────────────────────────

  private matchNlp(text: string, record: any, entities: DetectedEntity[]): void {
    try {
      const doc = nlp(text);

      const people = doc.people().out("array") as string[];
      for (const person of people) {
        const cleaned = person.replace(/[.,;:!?]+$/g, "").trim();
        if (!cleaned || this.shouldIgnore(cleaned)) continue;
        // Require at least 2 chars to avoid single-letter false positives
        if (cleaned.length < 2) continue;
        const idx = text.indexOf(cleaned);
        const entityType = this.refinePersonEntity(text, cleaned);
        entities.push(
          this.buildEntity(entityType, cleaned, record, 0.85, "nlp", idx >= 0 ? idx : undefined)
        );
      }

      const orgs = doc.organizations().out("array") as string[];
      for (const org of orgs) {
        const cleaned = org.replace(/[.,;:!?]+$/g, "").trim();
        if (!cleaned || this.shouldIgnore(cleaned)) continue;
        // Reject medical abbreviations and single short words that compromise misclassifies
        if (cleaned.length <= 4 && /^[A-Z]+$/.test(cleaned)) continue;
        const idx = text.indexOf(cleaned);
        entities.push(
          this.buildEntity("ORGANIZATION", cleaned, record, 0.8, "nlp", idx >= 0 ? idx : undefined)
        );
      }

      const places = doc.places().out("array") as string[];
      for (const place of places) {
        const cleaned = place.replace(/[.,;:!?]+$/g, "").trim();
        if (!cleaned || this.shouldIgnore(cleaned) || cleaned.length < 3) continue;
        const idx = text.indexOf(cleaned);
        entities.push(
          this.buildEntity("ADDRESS", cleaned, record, 0.75, "nlp", idx >= 0 ? idx : undefined)
        );
      }
    } catch {
      // NLP is best-effort; regex layer still covers structured PII
    }
  }

  // ─── Label-based name extraction ──────────────────────────────────────────

  /**
   * Catches names in labeled patterns like:
   *   "Patient Name: Ravi Kumar"
   *   "Referred By: Dr. Sharma"
   *   "Collected By: Priya Singh"
   */
  private matchLabeledNames(text: string, record: any, entities: DetectedEntity[]): void {
    const regex = new RegExp(DetectionService.LABELED_NAME_REGEX.source, "gi");
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      // Capture group 1 is the name value after the label
      const nameVal = (match[1] || "").trim();
      if (!nameVal || nameVal.length < 2 || this.shouldIgnore(nameVal)) continue;
      // Make sure it's not just a single common word
      const words = nameVal.split(/\s+/);
      if (words.length === 1 && DetectionService.COMMON_WORDS.has(words[0].toLowerCase())) continue;

      const idx = text.indexOf(nameVal, match.index);
      const entityType = this.refinePersonEntity(text, nameVal);
      entities.push(
        this.buildEntity(entityType, nameVal, record, 0.92, "regex", idx >= 0 ? idx : undefined)
      );
    }
  }

  // ─── Capitalized multi-word name heuristic ─────────────────────────────────

  /**
   * Detects sequences of 2-3 capitalized words that aren't common English words.
   * Catches names that compromise NLP misses (Indian names, medical staff, etc.)
   * Only triggers for PDF/DOCX unstructured text, not structured columns.
   */
  private matchCapitalizedNames(text: string, record: any, entities: DetectedEntity[]): void {
    // Only apply to unstructured text (PDF lines, doc paragraphs)
    const sourceType = record.source_type || "";
    if (sourceType === "excel" || sourceType === "csv") return;

    // Match 2-4 consecutive capitalized words (with optional Dr./Mr./Mrs. prefix)
    const capNameRegex = /(?:(?:Dr|Mr|Mrs|Ms|Prof|Shri|Smt)\.?\s+)?([A-Z][a-z]{1,15}(?:\s+[A-Z][a-z]{1,15}){1,3})/g;
    let match: RegExpExecArray | null;
    while ((match = capNameRegex.exec(text)) !== null) {
      const candidate = (match[1] || match[0]).trim();
      const words = candidate.split(/\s+/);

      // All words must be non-common and capitalized
      const isLikelyName = words.every(
        (w) => !DetectionService.COMMON_WORDS.has(w.toLowerCase()) && /^[A-Z]/.test(w)
      );
      if (!isLikelyName) continue;
      if (candidate.length < 4 || this.shouldIgnore(candidate)) continue;

      // Check it's not already detected by another layer
      const alreadyFound = entities.some(
        (e) => e.value === candidate && (e.location || "") === (record.location || "")
      );
      if (alreadyFound) continue;

      const entityType = this.refinePersonEntity(text, candidate);
      entities.push(
        this.buildEntity(entityType, candidate, record, 0.78, "nlp", match.index)
      );
    }
  }

  // ─── Doctor name detection (ALL-CAPS and concatenated) ────────────────────

  /**
   * Catches doctor names in formats common in lab reports:
   *   "DR.TEJASWINI DHOTE" (all caps with DR. prefix)
   *   "Dr.  Sanjeev Shah" (with extra spaces)
   *   "Dr. Sanjeev ShahDr.Yash Shah" (concatenated by PDF extraction)
   */
  private matchDoctorNames(text: string, record: any, entities: DetectedEntity[]): void {
    // Pattern 1: "DR." or "Dr." followed by name (handles all-caps and title-case)
    const drRegex = /\bDR\.?\s*([A-Z][A-Za-z]+(?:\s+[A-Z][A-Za-z]+){0,3})/g;
    let match: RegExpExecArray | null;
    while ((match = drRegex.exec(text)) !== null) {
      const nameVal = (match[1] || "").trim();
      if (!nameVal || nameVal.length < 2 || this.shouldIgnore(nameVal)) continue;
      // Filter out medical terms
      const words = nameVal.split(/\s+/);
      if (words.every((w) => DetectionService.COMMON_WORDS.has(w.toLowerCase()))) continue;
      // Skip if all words are medical abbreviations
      if (words.length === 1 && /^[A-Z]{2,5}$/.test(words[0])) continue;

      const fullMatch = match[0].trim();
      const alreadyFound = entities.some(
        (e) => e.value === nameVal && (e.location || "") === (record.location || "")
      );
      if (alreadyFound) continue;

      entities.push(
        this.buildEntity("PERSON", fullMatch, record, 0.92, "regex", match.index)
      );
    }

    // Pattern 2: Concatenated names from PDF extraction ("ShahDr.Yash" → split)
    const concatRegex = /([A-Z][a-z]+)(?:Dr\.?\s*)([A-Z][A-Za-z]+(?:\s+[A-Z][A-Za-z]+){0,2})/g;
    while ((match = concatRegex.exec(text)) !== null) {
      const secondName = (match[2] || "").trim();
      if (!secondName || secondName.length < 2 || this.shouldIgnore(secondName)) continue;
      const words = secondName.split(/\s+/);
      if (words.every((w) => DetectionService.COMMON_WORDS.has(w.toLowerCase()))) continue;

      const alreadyFound = entities.some(
        (e) => e.value.includes(secondName) && (e.location || "") === (record.location || "")
      );
      if (alreadyFound) continue;

      const fullVal = "Dr." + secondName;
      entities.push(
        this.buildEntity("PERSON", fullVal, record, 0.88, "regex", match.index + (match[1]?.length || 0))
      );
    }
  }

  private refinePersonEntity(text: string, value: string): string {
    const idx = text.toLowerCase().indexOf(value.toLowerCase());
    if (idx < 0) return "PERSON";
    const left = text.slice(Math.max(0, idx - 40), idx).toLowerCase();
    const words = left.match(/\b\w+\b/g) || [];
    const last = words.slice(-3);

    if (last.some((w) => ["customer", "client", "buyer", "shopper"].includes(w))) return "CUSTOMER";
    if (last.some((w) => ["vendor", "supplier", "seller", "merchant"].includes(w))) return "VENDOR";
    if (last.some((w) => ["employee", "staff", "worker", "intern", "associate"].includes(w)))
      return "EMPLOYEE";
    return "PERSON";
  }

  private shouldIgnore(value: string): boolean {
    const lower = value.trim().toLowerCase();
    return DetectionService.KEYWORDS_TO_IGNORE.has(lower) || DetectionService.COMMON_WORDS.has(lower);
  }

  // ─── Regex helpers ────────────────────────────────────────────────────────

  private matchRegex(
    text: string,
    record: any,
    regex: RegExp,
    entityType: string,
    confidence: number,
    entities: DetectedEntity[]
  ): void {
    regex.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      const val = match[1] ? match[1] : match[0];
      if (!val || this.shouldIgnore(val)) continue;
      entities.push(
        this.buildEntity(entityType, val, record, confidence, "regex", match.index)
      );
    }
  }

  private matchCreditCard(text: string, record: any, entities: DetectedEntity[]): void {
    const regex = /\b\d(?:[ -]?\d){12,18}\b/g;
    regex.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      if (this.checkLuhn(match[0])) {
        entities.push(this.buildEntity("CREDIT_CARD", match[0], record, 0.99, "regex", match.index));
      }
    }
  }

  private checkLuhn(value: string): boolean {
    const digits = value.replace(/[\s-]/g, "");
    if (!/^\d{13,19}$/.test(digits)) return false;
    let sum = 0;
    let shouldDouble = false;
    for (let i = digits.length - 1; i >= 0; i--) {
      let digit = parseInt(digits.charAt(i), 10);
      if (shouldDouble) {
        digit *= 2;
        if (digit > 9) digit -= 9;
      }
      sum += digit;
      shouldDouble = !shouldDouble;
    }
    return sum % 10 === 0;
  }

  private buildEntity(
    entityType: string,
    value: string,
    record: any,
    confidence = 1.0,
    source: "regex" | "nlp" | "keyword" = "regex",
    start?: number
  ): DetectedEntity {
    return {
      entity_type: entityType,
      value,
      location: record.location,
      source_type: record.source_type,
      column: record.column,
      confidence,
      source,
      start,
      end: start !== undefined ? start + value.length : undefined,
    };
  }

  /** Prefer longer / higher-confidence spans when values overlap. */
  private resolveOverlaps(entities: DetectedEntity[]): DetectedEntity[] {
    const sorted = [...entities].sort((a, b) => {
      const aStart = a.start ?? 0;
      const bStart = b.start ?? 0;
      if (aStart !== bStart) return aStart - bStart;
      return b.value.length - a.value.length;
    });

    const accepted: DetectedEntity[] = [];
    for (const ent of sorted) {
      if (ent.start === undefined || ent.end === undefined) {
        accepted.push(ent);
        continue;
      }
      // Prefer regex over NLP on the same span
      const overlaps = accepted.some((a) => {
        if (a.start === undefined || a.end === undefined) return false;
        if (!(ent.start! < a.end && ent.end! > a.start)) return false;
        // same location context
        return (a.location || "") === (ent.location || "") && (a.column || "") === (ent.column || "");
      });
      if (!overlaps) {
        accepted.push(ent);
      } else {
        // Allow if higher priority source (regex wins over nlp) and fully covers
        const conflict = accepted.find((a) => {
          if (a.start === undefined || a.end === undefined) return false;
          return (
            ent.start! < a.end &&
            ent.end! > a.start &&
            (a.location || "") === (ent.location || "") &&
            (a.column || "") === (ent.column || "")
          );
        });
        if (
          conflict &&
          ent.source === "regex" &&
          conflict.source === "nlp" &&
          ent.value.length >= conflict.value.length
        ) {
          const idx = accepted.indexOf(conflict);
          accepted[idx] = ent;
        }
      }
    }
    return accepted;
  }

  private deduplicate(entities: DetectedEntity[]): DetectedEntity[] {
    const seen = new Set<string>();
    const unique: DetectedEntity[] = [];

    for (const ent of entities) {
      // Drop low-confidence NLP guesses
      if (ent.source === "nlp" && ent.confidence < 0.7) continue;

      const key = `${ent.entity_type}||${ent.value}||${ent.column || ""}||${ent.location || ""}`;
      if (seen.has(key)) continue;
      seen.add(key);
      unique.push(ent);
    }

    return unique;
  }
}
