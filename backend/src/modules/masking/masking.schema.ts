import { z } from "zod";

export const previewSchema = z.object({
  body: z.object({
    data: z.array(z.record(z.any())),
    rules: z.array(
      z.object({
        column_name: z.string(),
        masking_strategy: z.string(),
      })
    ),
  }),
});
