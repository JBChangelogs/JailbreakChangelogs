import { MessageImages } from "@/components/Users/Messages/MessageImages";
import { getCommentImages } from "@/utils/comments/images";

export function CommentImages({ images }: { images?: string[] }) {
  return (
    <MessageImages
      images={getCommentImages(images)}
      failedText="Image unavailable"
    />
  );
}
