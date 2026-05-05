import { z } from "zod";

const nonEmptyString = z.string().min(1);
const nonEmptyStringArray = z.array(nonEmptyString).min(1);

export const productProfileSchema = z.object({
  productName: nonEmptyString,
  audience: nonEmptyString,
  oneLinePromise: nonEmptyString,
  positioning: nonEmptyString,
  tone: nonEmptyStringArray,
  proofPoints: nonEmptyStringArray,
  ctas: nonEmptyStringArray,
  bannedClaims: nonEmptyStringArray,
});

export const angleSchema = z.object({
  id: nonEmptyString,
  name: nonEmptyString,
  pain: nonEmptyString,
  audience: nonEmptyString,
  promise: nonEmptyString,
  proofFeatures: nonEmptyStringArray,
  emotionalArc: nonEmptyStringArray,
  objection: nonEmptyString,
  cta: nonEmptyString,
});

export const assetSchema = z.object({
  id: nonEmptyString,
  type: z.enum([
    "creatorClip",
    "screenRecording",
    "screenshot",
    "audio",
    "logo",
    "broll",
  ]),
  file: nonEmptyString,
  features: nonEmptyStringArray,
  angles: nonEmptyStringArray,
  durationMs: z.number().int().positive(),
  firstMeaningfulFrameMs: z.number().int().min(0),
  quality: z.enum(["fixture", "candidate", "usable", "good", "winner"]),
  notes: z.string().default(""),
});

export const avatarSchema = z.object({
  id: nonEmptyString,
  provider: nonEmptyString,
  displayName: nonEmptyString,
  style: nonEmptyString,
  defaultClipAssetId: nonEmptyString,
  allowedUsage: nonEmptyString,
  status: z.enum(["active", "paused", "retired"]),
});

export const budgetSchema = z.object({
  dailyUsd: z.number().min(0),
  monthlyUsd: z.number().min(0),
  maxCostPerPreviewUsd: z.number().min(0),
  maxCostPerFinalUsd: z.number().min(0),
  requireApprovalAboveUsd: z.number().min(0),
  providers: z.record(
    nonEmptyString,
    z.object({
      enabled: z.boolean(),
      dailyUsd: z.number().min(0),
    }),
  ),
});

export const campaignSchema = z.object({
  id: nonEmptyString,
  angleId: nonEmptyString,
  name: nonEmptyString,
  date: nonEmptyString,
  variantCount: z.number().int().positive(),
  mode: z.enum([
    "plan-only",
    "preview-only",
    "final-with-approval",
    "publish-with-approval",
  ]),
  budgetUsd: z.number().min(0),
  proofFeatures: nonEmptyStringArray,
  cta: nonEmptyString,
});

export const variantStatusSchema = z.enum([
  "draft",
  "media-ready",
  "preview-rendered",
  "qc-passed",
  "qc-failed",
  "approved",
  "final-rendered",
  "posted",
  "winner",
  "retired",
]);

export const variantSchema = z.object({
  creativeId: nonEmptyString,
  campaignId: nonEmptyString,
  angleId: nonEmptyString,
  hookId: nonEmptyString,
  personaId: nonEmptyString,
  templateId: nonEmptyString,
  status: variantStatusSchema,
  script: z.object({
    hook: nonEmptyString,
    reaction: nonEmptyString,
    verdict: nonEmptyString,
    cta: nonEmptyString,
  }),
  media: z.object({
    avatarAssetId: nonEmptyString,
    appProofAssetIds: nonEmptyStringArray,
  }),
  captions: z.object({
    style: z.enum(["nativePlain", "roundedTextbox", "kineticHighlight"]),
  }),
  artifacts: z
    .object({
      audioPath: z.string().optional(),
      avatarVideoPath: z.string().optional(),
      previewVideoPath: z.string().optional(),
      thumbnailPath: z.string().optional(),
      captionsPath: z.string().optional(),
      qcReportPath: z.string().optional(),
    })
    .default({}),
  timestamps: z.object({
    createdAt: nonEmptyString,
    updatedAt: nonEmptyString,
  }),
});

export const variantsFileSchema = z.object({
  campaign: campaignSchema,
  variants: z.array(variantSchema),
});

export const creativeMetricsSchema = z.object({
  creativeId: nonEmptyString,
  platform: nonEmptyString,
  spendUsd: z.number().min(0),
  impressions: z.number().int().min(0),
  views2s: z.number().int().min(0),
  views6s: z.number().int().min(0),
  watch50: z.number().int().min(0),
  clicks: z.number().int().min(0),
  installs: z.number().int().min(0),
  firstSubjectCreated: z.number().int().min(0),
  firstRevisionCompleted: z.number().int().min(0),
  notes: z.string(),
});
