import { Token } from "./token.model";
import { v4 as uuidv4 } from "uuid";
import mongoose from "mongoose";

export class TokenMasker {
  public static readonly ENTITY_PREFIXES: Record<string, string> = {
    PERSON: "P",
    ORGANIZATION: "O",
    CUSTOMER: "C",
    VENDOR: "V",
    EMPLOYEE: "EM",
    GSTIN: "G",
    PAN: "PAN",
    TAN: "TAN",
    BANK_ACCOUNT: "AC",
    IFSC: "IF",
    EMAIL: "E",
    PHONE: "PH",
    ADDRESS: "A",
    DATE: "D",
    UPI: "UP",
    INVOICE_NUMBER: "INV",
    PASSPORT: "PS",
    IP_ADDRESS: "IP",
    HEADER: "H",
    DRIVER_LICENSE: "DL",
    SSN: "SSN",
    INSURANCE: "INS",
    HEALTH_CONDITION: "HC",
    MEDICAL_RECORD: "MR",
    DEMOGRAPHIC: "DEMO",
    CREDIT_CARD: "CC",
    INTELLECTUAL_PROPERTY: "IPR",
  };

  private static readonly SECRET_OFFSET_DAYS = 47;

  // In-memory fallback counters for testing/isolated environments
  private localCounters: Record<string, number> = {};
  private localMapping: Record<string, string> = {};

  public async maskEntities(
    entities: any[],
    organizationId = ""
  ): Promise<any[]> {
    const results = [];
    for (const entity of entities) {
      const originalValue = entity.value;
      const entityType = entity.entity_type;

      const token = await this.getOrCreateToken(entityType, originalValue, organizationId);
      results.push({
        ...entity,
        masked_value: token,
      });
    }
    return results;
  }

  public async getOrCreateToken(
    entityType: string,
    originalValue: string,
    organizationId = ""
  ): Promise<string> {
    const valTrimmed = String(originalValue).trim();
    const typeUpper = entityType.toUpperCase();

    // 0. Fall back to local map immediately if database is not connected
    if (mongoose.connection.readyState !== 1) {
      const key = `${organizationId}||${typeUpper}||${valTrimmed}`;
      if (typeUpper === "DATE") {
        const shifted = this.shiftDateString(valTrimmed);
        this.localMapping[key] = shifted;
        return shifted;
      }
      if (this.localMapping[key]) {
        return this.localMapping[key];
      }
      const prefix = TokenMasker.ENTITY_PREFIXES[typeUpper] || "M";
      this.localCounters[prefix] = (this.localCounters[prefix] || 0) + 1;
      const sequence = this.localCounters[prefix];
      const maskedValue = `${prefix}${String(sequence).padStart(4, "0")}`;
      this.localMapping[key] = maskedValue;
      return maskedValue;
    }

    // 1. Query DB if possible
    try {
      const existingToken = await Token.findOne({
        organization_id: organizationId,
        token_type: typeUpper,
        original_value: valTrimmed,
      }).lean();

      if (existingToken) {
        return existingToken.masked_value;
      }
    } catch (err) {
      // If DB is disconnected or not available, fall back to in-memory matching
      const key = `${organizationId}||${typeUpper}||${valTrimmed}`;
      if (this.localMapping[key]) {
        return this.localMapping[key];
      }
    }

    // 2. Handle Date Shifting
    if (typeUpper === "DATE") {
      const shifted = this.shiftDateString(valTrimmed);
      await this.saveTokenToDb(typeUpper, valTrimmed, shifted, organizationId);
      return shifted;
    }

    // 3. Generate sequential token
    const prefix = TokenMasker.ENTITY_PREFIXES[typeUpper] || "M";
    let sequence = 1;

    try {
      // Find count of tokens for this prefix
      const count = await Token.countDocuments({
        organization_id: organizationId,
        token_type: typeUpper,
      });
      sequence = count + 1;
    } catch (err) {
      // Fallback count in-memory
      this.localCounters[prefix] = (this.localCounters[prefix] || 0) + 1;
      sequence = this.localCounters[prefix];
    }

    const maskedValue = `${prefix}${String(sequence).padStart(4, "0")}`;

    await this.saveTokenToDb(typeUpper, valTrimmed, maskedValue, organizationId);
    return maskedValue;
  }

  private async saveTokenToDb(
    tokenType: string,
    originalValue: string,
    maskedValue: string,
    organizationId: string
  ): Promise<void> {
    try {
      await Token.create({
        id: uuidv4(),
        organization_id: organizationId,
        token_type: tokenType,
        original_value: originalValue,
        masked_value: maskedValue,
      });
    } catch (err) {
      // Log error or save in local fallback map
      const key = `${organizationId}||${tokenType}||${originalValue}`;
      this.localMapping[key] = maskedValue;
    }
  }

  public shiftDateString(value: string): string {
    let val = value.trim();
    if (val.includes(" ") && val.includes(":")) {
      val = val.split(" ")[0];
    }

    const formats = [
      { regex: /^\d{2}\/\d{2}\/\d{4}$/, format: "DD/MM/YYYY" },
      { regex: /^\d{2}-\d{2}-\d{4}$/, format: "DD-MM-YYYY" },
      { regex: /^\d{4}-\d{2}-\d{2}$/, format: "YYYY-MM-DD" },
      { regex: /^\d{4}\/\d{2}\/\d{2}$/, format: "YYYY/MM/DD" },
    ];

    for (const fmt of formats) {
      if (fmt.regex.test(val)) {
        try {
          let day, month, year;
          if (fmt.format.startsWith("DD")) {
            const parts = val.split(/[-/]/);
            day = parseInt(parts[0], 10);
            month = parseInt(parts[1], 10) - 1; // 0-based
            year = parseInt(parts[2], 10);
          } else {
            const parts = val.split(/[-/]/);
            year = parseInt(parts[0], 10);
            month = parseInt(parts[1], 10) - 1; // 0-based
            day = parseInt(parts[2], 10);
          }

          const date = new Date(year, month, day);
          date.setDate(date.getDate() + TokenMasker.SECRET_OFFSET_DAYS);

          const newDay = String(date.getDate()).padStart(2, "0");
          const newMonth = String(date.getMonth() + 1).padStart(2, "0");
          const newYear = date.getFullYear();

          if (fmt.format === "DD/MM/YYYY") return `${newDay}/${newMonth}/${newYear}`;
          if (fmt.format === "DD-MM-YYYY") return `${newDay}-${newMonth}-${newYear}`;
          if (fmt.format === "YYYY-MM-DD") return `${newYear}-${newMonth}-${newDay}`;
          if (fmt.format === "YYYY/MM/DD") return `${newYear}/${newMonth}/${newDay}`;
        } catch (e) {
          // Ignore and continue
        }
      }
    }
    return value;
  }

  public isDateString(value: string): boolean {
    let val = value.trim();
    if (val.includes(" ") && val.includes(":")) {
      val = val.split(" ")[0];
    }
    const formats = [
      /^\d{2}\/\d{2}\/\d{4}$/,
      /^\d{2}-\d{2}-\d{4}$/,
      /^\d{4}-\d{2}-\d{2}$/,
      /^\d{4}\/\d{2}\/\d{2}$/,
    ];
    return formats.some(regex => regex.test(val));
  }

  /** Reverse-lookup original value for a masked token (DB or local map). */
  public async resolveToken(
    maskedValue: string,
    organizationId = ""
  ): Promise<string | null> {
    const token = String(maskedValue).trim();
    if (!token) return null;

    if (mongoose.connection.readyState === 1) {
      try {
        const query: Record<string, any> = { masked_value: token };
        if (organizationId) query.organization_id = organizationId;
        const found = await Token.findOne(query).lean();
        if (found?.original_value) return found.original_value;
      } catch {
        // fall through to local map
      }
    }

    for (const [key, val] of Object.entries(this.localMapping)) {
      if (val === token) {
        const parts = key.split("||");
        return parts[parts.length - 1] || null;
      }
    }
    return null;
  }

  /** Build token → original map from DB (and optional external mapping file). */
  public async buildUnmaskMap(
    organizationId = "",
    extraMapping: Record<string, string> = {}
  ): Promise<Record<string, string>> {
    const map: Record<string, string> = { ...extraMapping };

    if (mongoose.connection.readyState === 1) {
      try {
        const query: Record<string, any> = {};
        if (organizationId) {
          query.$or = [{ organization_id: organizationId }, { organization_id: "" }];
        }
        const tokens = await Token.find(query).lean();
        for (const t of tokens) {
          if (t.masked_value && t.original_value) {
            map[t.masked_value] = t.original_value;
          }
        }
      } catch {
        // ignore — extraMapping + local still apply
      }
    }

    for (const [key, val] of Object.entries(this.localMapping)) {
      const parts = key.split("||");
      const original = parts[parts.length - 1];
      if (val && original) map[val] = original;
    }

    return map;
  }
}
