import { describe, it, expect, vi } from "vitest";
import request from "supertest";
import app from "../../app";

describe("Format-Specific Masking Endpoints", () => {
  it("should return 400 for POST /masking/excel/preview without file", async () => {
    const res = await request(app).post("/masking/excel/preview");
    expect(res.status).toBe(400);
    expect(res.body.error?.message).toBe("No Excel spreadsheet uploaded");
  });

  it("should return 400 for POST /masking/doc/preview without file", async () => {
    const res = await request(app).post("/masking/doc/preview");
    expect(res.status).toBe(400);
    expect(res.body.error?.message).toBe("No Word document uploaded");
  });

  it("should return 400 for POST /masking/pdf/preview without file", async () => {
    const res = await request(app).post("/masking/pdf/preview");
    expect(res.status).toBe(400);
    expect(res.body.error?.message).toBe("No PDF document uploaded");
  });

  it("should handle valid CSV upload to /masking/excel/preview", async () => {
    const csvContent = "name,email,phone\nJohn,john@example.com,555-1234\n";
    const res = await request(app)
      .post("/masking/excel/preview")
      .attach("file", Buffer.from(csvContent), "sample.csv");

    expect(res.status).toBe(200);
    expect(res.body.is_unstructured).toBe(false);
    expect(res.body.columns).toBeDefined();
    expect(res.body.columns.length).toBe(3);
  });
});
