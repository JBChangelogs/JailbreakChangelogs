import { isUploadUrl, uploadImage } from "@/utils/messages/images";

const COMMENT_IMAGE_LIMITS: Record<number, number> = { 1: 1, 2: 2, 3: 4 };

export const getCommentImageLimit = (premiumType?: number): number =>
  COMMENT_IMAGE_LIMITS[premiumType ?? 0] ?? 0;

export const getTierForImageCount = (count: number): number =>
  [1, 2].find((tier) => COMMENT_IMAGE_LIMITS[tier] >= count) ?? 3;

export function getCommentImages(images: unknown): string[] {
  if (!Array.isArray(images)) return [];
  return [
    ...new Set(images.filter((url) => isUploadUrl(url, "comment-images"))),
  ];
}

export const uploadCommentImage = (file: File, signal: AbortSignal) =>
  uploadImage(file, signal, "/v2/comments/images", "comment-images");
